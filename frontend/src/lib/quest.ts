// 신입생 퀘스트의 진행 상황. 이 브라우저에만 남고, 계정마다 따로 저장한다. 비회원 기록은 계정으로 옮기지 않는다.
import { t } from './i18n';
import { currentAccount } from './profile';
import { toast } from './toast';

export type Reason = 'time' | 'place' | 'price' | 'gone';
export type TipAnswer = { stamp: string; tip: string; answer: 'right' | 'changed'; reason?: Reason; at: string };
// building: 정답 건물, options: 고를 수 있는 건물 4곳, facility: 시설 문제일 때 그 건물 시설 목록에서의 차례
export type Question = { kind: 'map' | 'facility'; building: string; options: string[]; facility?: number };
// step: 보고 있는 문제의 차례, answers: 문제마다 고른 건물
export type Test = { questions: Question[]; answers: string[]; step: number };
export type Quest = {
  version: 1;
  path: 'tutorial' | 'test' | null;
  stamps: string[];
  picks: string[]; // '꿀팁 확인'에서 고르라고 보여 준 꿀팁
  answers: TipAnswer[];
  games: string[]; // 끝낸 미니 게임
  tutorialFinishedAt: string | null;
  test: Test | null;
  testFinishedAt: string | null;
  correct: number | null;
  level: 'freshman' | 'explorer' | null;
  found: string[]; // 찾은 건물
};

const blank: Quest = {
  version: 1, path: null, stamps: [], picks: [], answers: [], games: [], tutorialFinishedAt: null,
  test: null, testFinishedAt: null, correct: null, level: null, found: [],
};

const storageKey = () => `knutips.quest.${currentAccount()?.sub ?? 'guest'}`;
const isIds = (value: unknown) => Array.isArray(value) && value.every((item) => typeof item === 'string');
const isDate = (value: unknown) => value === null || typeof value === 'string';

function isTest(test: Test) {
  return Array.isArray(test.questions) && test.questions.length > 0
    && test.questions.every((item) => (item?.kind === 'map' || item?.kind === 'facility') && typeof item.building === 'string' && isIds(item.options))
    && isIds(test.answers) && Number.isInteger(test.step) && test.step >= 0 && test.step < test.questions.length
    && (test.answers.length === test.step || test.answers.length === test.step + 1);
}

function isQuest(value: Quest) {
  return value?.version === 1 && [null, 'tutorial', 'test'].includes(value.path) && [null, 'freshman', 'explorer'].includes(value.level)
    && [value.stamps, value.picks, value.games, value.found].every(isIds) && Array.isArray(value.answers)
    && isDate(value.tutorialFinishedAt) && isDate(value.testFinishedAt)
    && (value.correct === null || Number.isInteger(value.correct)) && (value.testFinishedAt === null) === (value.correct === null)
    && (value.test === null || isTest(value.test));
}

// 저장된 값이 없거나 깨졌으면 처음부터 연다
export function readQuest(): Quest {
  try {
    const value = JSON.parse(localStorage.getItem(storageKey()) ?? 'null');
    if (isQuest(value)) return value;
  } catch { /* 깨진 값은 쓰지 않는다 */ }
  return blank;
}

export function updateQuest(patch: Partial<Quest>): Quest {
  const next = { ...readQuest(), ...patch };
  try {
    localStorage.setItem(storageKey(), JSON.stringify(next));
  } catch {
    toast(t('진행 상황을 저장하지 못했어요'));
  }
  return next;
}

const add = (list: string[], id: string) => [...new Set([...list, id])];

// 방금 찍은 스탬프. 스탬프판으로 돌아왔을 때 도장 효과를 한 번만 보여 준다.
let fresh: string | null = null;
export const freshStamp = () => fresh;
export const clearFreshStamp = () => { fresh = null; };

// all: 스탬프 전체. 다 찍으면 바로 끝난 것으로 본다.
export function stamp(id: string, all: string[], answer?: Omit<TipAnswer, 'stamp' | 'at'>) {
  const quest = readQuest();
  const at = new Date().toISOString();
  const stamps = add(quest.stamps, id);
  fresh = id;
  updateQuest({
    stamps,
    answers: answer ? [...quest.answers, { stamp: id, ...answer, at }] : quest.answers,
    tutorialFinishedAt: quest.tutorialFinishedAt ?? (all.every((item) => stamps.includes(item)) ? at : null),
  });
}

export const startTutorial = () => updateQuest({ path: 'tutorial', level: readQuest().level ?? 'freshman' });
export const finishTutorial = () => updateQuest({ tutorialFinishedAt: new Date().toISOString() });
export const finishGame = (id: string) => updateQuest({ games: add(readQuest().games, id) });

// 홈과 프로필의 입구에 보여 줄 상태
export function questStatus(all: string[]) {
  const { path, stamps, tutorialFinishedAt, test, testFinishedAt } = readQuest();
  if (path === 'test') {
    const [value, max] = [testFinishedAt ? 1 : test?.answers.length ?? 0, testFinishedAt ? 1 : test?.questions.length ?? 5];
    return { value, max, label: testFinishedAt ? t('실력 테스트 완료') : t('{} 이어서 하기', `${value} / ${max}`) };
  }
  const value = all.filter((id) => stamps.includes(id)).length;
  if (tutorialFinishedAt) return { value, max: all.length, label: t('튜토리얼 완료') };
  return { value, max: all.length, label: path ? t('{} 이어서 하기', `${value} / ${all.length}`) : t('시작하기') };
}
