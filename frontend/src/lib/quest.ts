// 신입생 퀘스트의 진행 상황. 이 브라우저에만 남고, 계정마다 따로 저장한다. 비회원 기록은 계정으로 옮기지 않는다.
import type { EndingId, QuestStamp } from './data';
import { t } from './i18n';
import { currentAccount } from './profile';
import { toast } from './toast';

// building: 정답 건물, options: 고를 수 있는 건물 4곳, facility: 시설 문제일 때 그 건물 시설 목록에서의 차례
export type Question = { kind: 'map' | 'facility'; building: string; options: string[]; facility?: number };
// step: 보고 있는 문제의 차례, answers: 문제마다 고른 건물
export type Test = { questions: Question[]; answers: string[]; step: number };
export type Quest = {
  version: 2;
  path: 'tutorial' | 'test' | null;
  choices: Record<string, number>; // 스탬프마다 고른 답(0 또는 1). 답을 고르면 스탬프가 찍힌다
  stamped?: boolean; // 완료 도장을 찍는 모습을 봤는지. 처음부터 다시 고르면 지운다
  games: string[]; // 끝낸 미니 게임
  test: Test | null;
  testFinishedAt: string | null;
  correct: number | null;
  level: 'freshman' | 'explorer' | null;
  found: string[]; // 찾은 건물
};

const blank: Quest = {
  version: 2, path: null, choices: {}, games: [],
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
  return value?.version === 2 && [null, 'tutorial', 'test'].includes(value.path) && [null, 'freshman', 'explorer'].includes(value.level)
    && [value.games, value.found].every(isIds) && isDate(value.testFinishedAt)
    && !!value.choices && !Array.isArray(value.choices) && Object.values(value.choices).every((choice) => choice === 0 || choice === 1)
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

// 이야기의 답을 고르면 스탬프를 찍는다. 이미 고른 답은 다른 창에서도 바꾸지 않는다.
export function choose(id: string, choice: number) {
  const { choices } = readQuest();
  if (id in choices) return choices[id];
  fresh = id;
  updateQuest({ choices: { ...choices, [id]: choice } });
  return choice;
}

// 많이 고른 쪽이 엔딩이 된다. 네 가지를 다 골랐으면 전설이고, 수가 같으면 앞에 있는 것. 이 순서라야 다섯 엔딩이 고르게 나온다.
const TIES: EndingId[] = ['health', 'money', 'grade', 'people'];
export function endingOf(stamps: QuestStamp[], choices: Quest['choices']): EndingId | null {
  if (stamps.some(({ id }) => !(id in choices))) return null;
  const picked = stamps.map((stamp) => stamp.choices[choices[stamp.id]].ending);
  const count = (ending: EndingId) => picked.filter((item) => item === ending).length;
  if (TIES.every(count)) return 'legend';
  return TIES.reduce((best, ending) => (count(ending) > count(best) ? ending : best));
}

export const startTutorial = () => updateQuest({ path: 'tutorial', level: readQuest().level ?? 'freshman' });
export const restartTutorial = () => updateQuest({ choices: {}, stamped: false });
export const finishGame = (id: string) => updateQuest({ games: add(readQuest().games, id) });

// 홈과 프로필의 입구에 보여 줄 상태
export function questStatus(stamps: QuestStamp[]) {
  const { path, choices, test, testFinishedAt } = readQuest();
  if (path === 'test') {
    const [value, max] = [testFinishedAt ? 1 : test?.answers.length ?? 0, testFinishedAt ? 1 : test?.questions.length ?? 5];
    return { value, max, label: testFinishedAt ? t('실력 테스트 완료') : t('{} 이어서 하기', `${value} / ${max}`) };
  }
  const [value, max] = [stamps.filter(({ id }) => id in choices).length, stamps.length];
  if (value === max) return { value, max, label: t('튜토리얼 완료'), ending: endingOf(stamps, choices) };
  return { value, max, label: path ? t('{} 이어서 하기', `${value} / ${max}`) : t('시작하기') };
}
