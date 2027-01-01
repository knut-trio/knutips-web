// 사과마을의 규칙: 땅과 집 안의 모양, 사과 따기, 꾸미기, 누티의 옷, 걷는 길, 저장. 그림은 src/village/ 에 있다.
import { profileKey } from './profile';

export type Ground = { cols: number; rows: number; land: string };
const ground = (lines: string[]): Ground => ({ cols: lines[0].length, rows: lines.length, land: lines.join('') });

// H 집, M 우체통, T 사과나무, W 연못, # 길(걷기만), . 빈 땅(걷고 꾸미기)
export const YARD = ground([
  '.HHH..T.',
  '.HHH....',
  '..#.M.T.',
  '..#.....',
  '..####..',
  '.T...#..',
  '..WW.#..',
  '..WW.#..',
  '.....#..',
]);
// 집 안. C 보물상자, S 책장, A 옷장, D 책상, B 침대, P 화분, # 문 앞, . 바닥
export const ROOM = ground([
  'CC.S.AA',
  'CC.....',
  '.....DD',
  '.....D.',
  'BB.....',
  'BB.....',
  'BB.#..P',
]);
// 칸 번호는 왼쪽 위가 0 이고 오른쪽으로 하나씩 커진다
export const { cols: COLS, rows: ROWS, land } = YARD;
export const TREES = [...land].flatMap((kind, tile) => kind === 'T' ? [tile] : []);
export const HOME = land.indexOf('#'); // 집 문 앞
export const APPLES_PER_TREE = 5;
export const RUG = 31; // 집 안에서 누티가 처음 서 있는 깔개

// 누르면 무언가 열리거나 드나드는 곳. stand: 누티가 걸어가서 서는 칸
export const SPOTS = {
  chest: { place: 'room', kind: 'C', stand: 16 },
  desk: { place: 'room', kind: 'D', stand: 25 },
  wardrobe: { place: 'room', kind: 'A', stand: 11 },
  exit: { place: 'room', kind: '#', stand: ROOM.land.indexOf('#') },
  home: { place: 'yard', kind: 'H', stand: HOME },
  mail: { place: 'yard', kind: 'M', stand: 19 },
} as const;
export type Spot = keyof typeof SPOTS;
export type Place = 'room' | 'yard';
export const spotIds = Object.keys(SPOTS) as Spot[];

export const ITEMS = {
  flowers: { name: '꽃밭', price: 2 },
  crate: { name: '사과 상자', price: 3 },
  bush: { name: '동글 나무', price: 4 },
  bench: { name: '벤치', price: 5 },
  picnic: { name: '돗자리', price: 5 },
  lamp: { name: '가로등', price: 8 },
  desk: { name: '스터디 책상', price: 10 },
} as const;
export type ItemId = keyof typeof ITEMS;
export const itemIds = Object.keys(ITEMS) as ItemId[];

export type Items = Record<number, ItemId>;

export const OUTFITS = {
  stripe: { name: '줄무늬 티', slot: 'top', price: 6 },
  overalls: { name: '멜빵바지', slot: 'top', price: 10 },
  varsity: { name: '과잠', slot: 'top', price: 14 },
  padding: { name: '롱패딩', slot: 'top', price: 16 },
  flower: { name: '화관', slot: 'hat', price: 6 },
  beret: { name: '베레모', slot: 'hat', price: 8 },
  beanie: { name: '털모자', slot: 'hat', price: 9 },
  headphones: { name: '헤드폰', slot: 'hat', price: 12 },
  glasses: { name: '동그란 안경', slot: 'extra', price: 5 },
  ribbon: { name: '리본', slot: 'extra', price: 5 },
  scarf: { name: '목도리', slot: 'extra', price: 7 },
} as const;
export type OutfitId = keyof typeof OUTFITS;
export const outfitIds = Object.keys(OUTFITS) as OutfitId[];
// 옷, 모자, 소품을 하나씩 걸친다. 비어 있으면 처음의 빨간 후드티 차림이다
export type Wear = Partial<Record<(typeof OUTFITS)[OutfitId]['slot'], OutfitId>>;

// left: 나무마다 오늘 남은 사과. day 가 지나면 다시 가득 열린다. closet: 산 옷
export type Village = { apples: number; items: Items; day: string; left: number[]; closet: OutfitId[]; wear: Wear };

// 서버에서 받은 친구의 옷차림. 새 버전에만 있는 옷처럼 모르는 것은 뺀다
export const readWear = (saved: unknown): Wear => Object.fromEntries(Object.entries(saved ?? {}).filter(([slot, id]) => Object.hasOwn(OUTFITS, id) && OUTFITS[id as OutfitId].slot === slot));

export type Season = 'spring' | 'summer' | 'autumn' | 'winter';
export const seasonOf = (date: Date): Season => (['winter', 'spring', 'summer', 'autumn'] as const)[Math.floor(((date.getMonth() + 1) % 12) / 3)];

const isCount = (value: unknown, max = Number.MAX_SAFE_INTEGER): value is number => Number.isInteger(value) && Number(value) >= 0 && Number(value) <= max;

// shortcut: 사과와 날짜를 브라우저가 정해서 마음대로 고칠 수 있다. 친구 방문이나 대항전을 만들 때 서버로 옮긴다
// from: 이 브라우저에 저장한 것 대신 읽을 마을
export function readVillage(now = new Date(), from?: unknown): Village {
  let saved: Partial<Village> | null = null;
  try {
    saved = from ? from as Partial<Village> : JSON.parse(localStorage.getItem(profileKey('village')) ?? 'null');
  } catch { /* 저장한 값이 깨졌으면 새 마을로 연다. */ }
  const day = `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
  const left = saved?.left;
  const sameDay = saved?.day === day && Array.isArray(left) && left.length === TREES.length && left.every((count) => isCount(count, APPLES_PER_TREE));
  const closet = outfitIds.filter((id) => Array.isArray(saved?.closet) && saved.closet.includes(id));
  return {
    closet,
    wear: Object.fromEntries(Object.entries(saved?.wear ?? {}).filter(([slot, id]) => closet.includes(id) && OUTFITS[id].slot === slot)),
    apples: isCount(saved?.apples) ? saved.apples : 0,
    items: Object.fromEntries(Object.entries(saved?.items ?? {}).filter(([tile, id]) => land[Number(tile)] === '.' && Object.hasOwn(ITEMS, id))),
    day,
    left: sameDay ? left! : TREES.map(() => APPLES_PER_TREE),
  };
}

export function saveVillage(village: Village) {
  localStorage.setItem(profileKey('village'), JSON.stringify(village));
}

// 가진 사과와 산 것의 값
export const villageWorth = ({ apples, items, closet }: Village) => apples
  + Object.values(items).reduce((sum, id) => sum + ITEMS[id].price, 0) + closet.reduce((sum, id) => sum + OUTFITS[id].price, 0);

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

export const buyOutfit = (village: Village, id: OutfitId): Village => ({
  ...village, apples: village.apples - OUTFITS[id].price, closet: [...village.closet, id], wear: { ...village.wear, [OUTFITS[id].slot]: id },
});

// 입고 있으면 벗고, 아니면 입는다
export const toggleOutfit = (village: Village, id: OutfitId): Village => {
  const { slot } = OUTFITS[id];
  const { [slot]: worn, ...rest } = village.wear;
  return { ...village, wear: worn === id ? rest : { ...rest, [slot]: id } };
};

const neighbours = (tile: number, { cols: COLS, land }: Ground) => [
  tile % COLS > 0 ? tile - 1 : -1, tile % COLS < COLS - 1 ? tile + 1 : -1, tile - COLS, tile + COLS,
].filter((next) => next >= 0 && next < land.length);

export const canWalk = (items: Items, tile: number, { land } = YARD) => (land[tile] === '.' || land[tile] === '#') && !items[tile];

// 가장 짧은 길. 나무나 물건처럼 올라설 수 없는 칸이면 그 옆까지 간다. 갈 수 없으면 null
export function findPath(items: Items, from: number, to: number, ground = YARD): number[] | null {
  const goals = canWalk(items, to, ground) ? [to] : neighbours(to, ground);
  const cameFrom = new Map([[from, from]]);
  for (const tile of cameFrom.keys()) { // 도는 동안 더한 칸도 차례로 나온다
    if (goals.includes(tile)) {
      const path = [];
      for (let step = tile; step !== from; step = cameFrom.get(step)!) path.unshift(step);
      return path;
    }
    for (const next of neighbours(tile, ground)) if (canWalk(items, next, ground) && !cameFrom.has(next)) cameFrom.set(next, tile);
  }
  return null;
}
