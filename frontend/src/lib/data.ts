// 화면에 나오는 내용을 읽는다. 백엔드가 생기면 load() 의 주소만 바꾼다.
export type Card = { title: string; image: string };
export type Topic = { name: string | null; line?: string; cards: Card[] };
export type Category = { id: string; name: string; icon: string; topics: Topic[] };
export type Interest = { id: string; name: string; line: string };

export type TipLink = { name: string; url: string };
export type TipDetail = {
  place?: string;
  map?: string;
  time?: string;
  contact?: { name: string; tel: string };
  checked?: string;
  content: { title?: string; items: string[] }[];
  places?: { name: string; map: string }[];
  related?: { name: string; id: string }[];
  links?: TipLink[];
  caution?: string;
};

export type Banner = { tag: string; title: string; url: string; until?: string };
export type Shortcut = { name: string; icon: string; url: string | null };
export type Shortcuts = { school: Shortcut[]; ask: Shortcut[] };
export type ScheduleEvent = { name: string; date: string; source: string };
export type Notices = {
  collectedOn: string;
  boards: { name: string; url: string; items: { title: string; date: string; url: string }[] }[];
};

// 지도의 좌표는 왼쪽 위가 (0, 0), 오른쪽 아래가 (1, 1)이다. width 와 height 는 실제 길이(m).
export type Point = [number, number];
export type BuildingShape = { x: number; y: number; levels?: number; outline: Point[][] };
export type Campus = {
  attribution: string;
  width: number;
  height: number;
  bounds: { north: number; south: number; west: number; east: number };
  land: Point[][];
  greens: Point[][];
  water: Point[][];
  parking: Point[][];
  // major: 학교 밖 큰길, street: 학교 큰길(대학로), minor: 그 밖의 찻길, lane: 주차장 안길. round 는 회전교차로다.
  roads: { kind: 'major' | 'street' | 'minor' | 'lane' | 'path' | 'steps'; round?: true; points: Point[] }[];
  buildings: Record<string, BuildingShape | undefined>;
};
export type FacilityKind = 'amenity' | 'study' | 'rest' | 'food' | 'admin' | 'etc';
export type Facility = { name: string; kind: FacilityKind; place?: string; time?: string; use?: string; caution?: string; source: string; url?: string; checked: string };
export type Building = {
  id: string;
  code?: string;
  name: string;
  floors: { level: number; facilities: Facility[]; guide: string[] }[];
  unknownFloor?: Facility[];
};
export type Buildings = { guide: { url: string; checked: string }; buildings: Building[] };

type Data = {
  banners: Banner[];
  buildings: Buildings;
  campus: Campus;
  categories: Category[];
  interests: Interest[];
  notices: Notices;
  schedule: ScheduleEvent[];
  shortcuts: Shortcuts;
  tips: Record<string, TipDetail>;
};

const loaded = new Map<string, Promise<unknown>>();

// 한 번 읽은 내용은 다시 받지 않는다. 실패하면 다음에 다시 받는다.
export function load<Name extends keyof Data>(name: Name): Promise<Data[Name]> {
  if (!loaded.has(name)) {
    const request = fetch(`${import.meta.env.BASE_URL}data/${name}.json`).then((response) => {
      if (!response.ok) throw new Error(`${name}.json ${response.status}`);
      return response.json();
    });
    request.catch(() => loaded.delete(name));
    loaded.set(name, request);
  }
  return loaded.get(name) as Promise<Data[Name]>;
}
