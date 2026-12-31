// 실력 테스트 문제 만들기와 채점
import type { Building, Facility } from '../lib/data';
import { updateQuest } from '../lib/quest';
import type { Quest, Question, Test } from '../lib/quest';

// 자주 가는 기본 건물 20곳. 여기에서만 문제를 낸다.
export const BASE = ['e3', 'e5', 'e6', 'e7', 'e8', 'e12', 'e13', 'e14', 'e16', 'e17', 'e18', 'w3', 'w5', 'w6', 'w7', 'w10', 'w11', 'w16', 'w19', 'w20'];
const MAP_QUESTIONS = 3;
const FACILITY_QUESTIONS = 2;
const EXPLORER = 4; // 이만큼 맞히면 탐험가로 시작한다

export const placesOf = (building: Building) => building.floors.flatMap(({ level, facilities }) => facilities.map((facility) => ({ level, facility })));

function shuffle<T>(list: readonly T[]) {
  const next = [...list];
  for (let i = next.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [next[i], next[j]] = [next[j], next[i]];
  }
  return next;
}

// 표시(quiz)가 있어도 확인이 필요하거나 다른 건물에도 있는 시설은 내지 않는다
function askable(facility: Facility, home: Building, buildings: Building[]) {
  return facility.quiz && !facility.caution && !buildings.some((building) => building !== home && mentions(building, facility.name));
}
const mentions = (building: Building, name: string) => [...placesOf(building).map(({ facility }) => facility), ...(building.unknownFloor ?? [])].some((facility) => facility.name === name);

// 고를 건물 4곳: 정답 1곳과, 비슷한 이름의 시설도 없는 다른 건물 3곳
function optionsFor(answer: string, buildings: Building[], facility?: Facility) {
  const others = BASE.filter((id) => {
    if (id === answer) return false;
    const building = buildings.find((item) => item.id === id);
    if (!building || !facility) return !!building;
    const words = [...placesOf(building).map((place) => place.facility.name), ...building.floors.flatMap(({ guide }) => guide)];
    return !words.some((word) => word.includes(facility.name));
  });
  return shuffle([answer, ...shuffle(others).slice(0, 3)]);
}

export function makeTest(buildings: Building[]): Test {
  const base = buildings.filter(({ id }) => BASE.includes(id));
  // 시설이 많은 건물만 자꾸 나오지 않게, 건물을 먼저 고르고 그 안의 시설을 고른다
  const facilities = shuffle(base).flatMap((building): Question[] => {
    const [place] = shuffle(placesOf(building).map(({ facility }, index) => ({ facility, index })).filter(({ facility }) => askable(facility, building, buildings)));
    return place ? [{ kind: 'facility', building: building.id, options: optionsFor(building.id, buildings, place.facility), facility: place.index }] : [];
  }).slice(0, FACILITY_QUESTIONS);
  const used = facilities.map(({ building }) => building);
  const maps = shuffle(base.filter(({ id }) => !used.includes(id))).slice(0, MAP_QUESTIONS)
    .map(({ id }): Question => ({ kind: 'map', building: id, options: optionsFor(id, buildings) }));
  return { questions: shuffle([...facilities, ...maps]), answers: [], step: 0 };
}

// 저장해 둔 문제의 건물이나 시설이 자료에서 바뀌었는지 본다
export const canAsk = ({ questions }: Test, buildings: Building[]) => questions.every(({ kind, building, options, facility }) => {
  const home = buildings.find(({ id }) => id === building);
  return home && options.every((id) => buildings.some((item) => item.id === id)) && (kind === 'map' || placesOf(home)[facility ?? -1]?.facility.quiz);
});

export function finishTest({ questions, answers }: Test): Quest {
  const found = questions.filter(({ building }, index) => answers[index] === building).map(({ building }) => building);
  const explorer = found.length >= EXPLORER;
  return updateQuest({ testFinishedAt: new Date().toISOString(), correct: found.length, level: explorer ? 'explorer' : 'freshman', found: explorer ? BASE : found });
}
