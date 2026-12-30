// 사과마을의 규칙: 땅 모양, 사과 따기, 꾸미기, 누티가 걷는 길, 저장. 그림은 src/village/ 에 있다.
import { profileKey } from './profile';

// H 집, T 사과나무, W 연못, # 길(걷기만), . 빈 땅(걷고 꾸미기)
const LAND = [
  '.HHH..T.',
  '.HHH....',
  '..#...T.',
  '..#.....',
  '..####..',
  '.T...#..',
  '..WW.#..',
  '..WW.#..',
  '.....#..',
];
export const COLS = LAND[0].length;
export const ROWS = LAND.length;
// 칸 번호는 왼쪽 위가 0 이고 오른쪽으로 하나씩 커진다
export const land = LAND.join('');
export const TREES = [...land].flatMap((kind, tile) => kind === 'T' ? [tile] : []);
export const HOME = land.indexOf('#'); // 집 문 앞
export const APPLES_PER_TREE = 5;

export const ITEMS = {
  flowers: { name: '꽃밭', price: 2 },
  crate: { name: '사과 상자', price: 3 },
  bush: { name: '동글 나무', price: 4 },
  bench: { name: '벤치', price: 5 },
  picnic: { name: '돗자리', price: 5 },
  mailbox: { name: '우체통', price: 6 },
  lamp: { name: '가로등', price: 8 },
  desk: { name: '스터디 책상', price: 10 },
} as const;
export type ItemId = keyof typeof ITEMS;
export const itemIds = Object.keys(ITEMS) as ItemId[];

export type Items = Record<number, ItemId>;
// left: 나무마다 오늘 남은 사과. day 가 지나면 다시 가득 열린다
export type Village = { apples: number; items: Items; day: string; left: number[] };

export type Season = 'spring' | 'summer' | 'autumn' | 'winter';
export const seasonOf = (date: Date): Season => (['winter', 'spring', 'summer', 'autumn'] as const)[Math.floor(((date.getMonth() + 1) % 12) / 3)];

const isCount = (value: unknown, max = Number.MAX_SAFE_INTEGER): value is number => Number.isInteger(value) && Number(value) >= 0 && Number(value) <= max;

// shortcut: 사과와 날짜를 브라우저가 정해서 마음대로 고칠 수 있다. 친구 방문이나 대항전을 만들 때 서버로 옮긴다
export function readVillage(now = new Date()): Village {
  let saved: Partial<Village> | null = null;
  try {
    saved = JSON.parse(localStorage.getItem(profileKey('village')) ?? 'null');
  } catch { /* 저장한 값이 깨졌으면 새 마을로 연다. */ }
  const day = `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
  const left = saved?.left;
  const sameDay = saved?.day === day && Array.isArray(left) && left.length === TREES.length && left.every((count) => isCount(count, APPLES_PER_TREE));
  return {
    apples: isCount(saved?.apples) ? saved.apples : 0,
    items: Object.fromEntries(Object.entries(saved?.items ?? {}).filter(([tile, id]) => land[Number(tile)] === '.' && Object.hasOwn(ITEMS, id))),
    day,
    left: sameDay ? left! : TREES.map(() => APPLES_PER_TREE),
  };
}

export function saveVillage(village: Village) {
  localStorage.setItem(profileKey('village'), JSON.stringify(village));
}

export const pickApple = (village: Village, tree: number): Village => ({
  ...village, apples: village.apples + 1, left: village.left.map((count, index) => index === tree ? count - 1 : count),
});

export const placeItem = (village: Village, tile: number, id: ItemId): Village => ({
  ...village, apples: village.apples - ITEMS[id].price, items: { ...village.items, [tile]: id },
});

// 치우면 쓴 사과를 모두 돌려준다. 마음 편히 다시 꾸밀 수 있게 한다
export function removeItem(village: Village, tile: number): Village {
  const { [tile]: id, ...items } = village.items;
  return { ...village, apples: village.apples + ITEMS[id].price, items };
}

const neighbours = (tile: number) => [
  tile % COLS > 0 ? tile - 1 : -1, tile % COLS < COLS - 1 ? tile + 1 : -1, tile - COLS, tile + COLS,
].filter((next) => next >= 0 && next < land.length);

export const canWalk = (items: Items, tile: number) => (land[tile] === '.' || land[tile] === '#') && !items[tile];

// 가장 짧은 길. 나무나 물건처럼 올라설 수 없는 칸이면 그 옆까지 간다. 갈 수 없으면 null
export function findPath(items: Items, from: number, to: number): number[] | null {
  const goals = canWalk(items, to) ? [to] : neighbours(to);
  const cameFrom = new Map([[from, from]]);
  for (const tile of cameFrom.keys()) { // 도는 동안 더한 칸도 차례로 나온다
    if (goals.includes(tile)) {
      const path = [];
      for (let step = tile; step !== from; step = cameFrom.get(step)!) path.unshift(step);
      return path;
    }
    for (const next of neighbours(tile)) if (canWalk(items, next) && !cameFrom.has(next)) cameFrom.set(next, tile);
  }
  return null;
}
