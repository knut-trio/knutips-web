import { language } from './i18n';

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
// until: 여러 날 이어지는 일정이 끝나는 날
export type ScheduleEvent = { name: string; date: string; until?: string; source: string };
// live: 서버가 모은 공지를 합쳤다. collectedOn 은 앱에 든 공지를 모은 날이라 맞지 않는다
export type Notices = {
  collectedOn: string;
  boards: { name: string; label?: string; live?: boolean; url: string; items: { title: string; date: string; url: string }[] }[];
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
// quiz: 실력 테스트에 문제로 낼 수 있는 시설
export type Facility = { name: string; kind: FacilityKind; quiz?: true; place?: string; time?: string; use?: string; caution?: string; source: string; url?: string; checked: string };
export type Building = {
  id: string;
  code?: string;
  localName?: string;
  name: string;
  floors: { level: number; facilities: Facility[]; guide: string[] }[];
  unknownFloor?: Facility[];
};
export type Buildings = { guide: { url: string; checked: string }; buildings: Building[] };

// 신입생 퀘스트. id 는 진행 상황을 저장하는 이름이라 바꾸지 않는다. tips 는 꿀팁 카드의 image 와 같다.
// 스탬프마다 이야기 하나와 답 두 개가 있다. after: 고른 뒤의 이야기, ending: 그 답이 가까워지는 엔딩
export type EndingId = 'legend' | 'grade' | 'people' | 'health' | 'money';
export type QuestEnding = { id: EndingId; name: string; text: string };
export type QuestStamp = { id: string; name: string; icon: string; story: string; choices: { text: string; after: string; ending: EndingId }[]; tips: string[] };
export type QuestChoice = { kind: 'choice'; ask: string; options: { text: string; right?: true; why: string }[] };
export type QuestMatch = { kind: 'match'; ask: string; pairs: { when: string; answer: string; why: string }[] };
export type QuestGame = { id: string; name: string; icon: string; hello: string; tips: string[]; steps: (QuestChoice | QuestMatch)[] };
export type QuestData = { stamps: QuestStamp[]; endings: QuestEnding[]; games: QuestGame[] };

// out: 학교에서 나가기, in: 학교로 오기. 시각은 stop 에 서는 때다. 모양은 lib/bus.ts 에 적혀 있다.
// 시 버스정보시스템과 시청 포스터의 시각이 다르면 버스를 놓치지 않게 이른 쪽을 적는다. estimate: 다른 곳에서 출발해 지나가는 버스라 예상 시각이다.
// stopId, routes: 실시간 버스를 고를 때 쓰는 시의 정류장과 노선 번호. 이름이 같아도 이 정류장에서 반대로 가는 노선은 routes 에 없다
export type BusLine = { name: string; stop: string; stopId: string; to: string; routes: string[]; termOnly?: true; estimate?: true; weekday: string[]; weekend: string[] };
// breaks: termOnly 버스가 쉬는 방학, holidays: 주말 시간표로 다니는 평일 날짜의 공휴일
export type Bus = { checked: string; source: string; breaks: { from: string; to: string }[]; holidays: string[]; out: BusLine[]; in: BusLine[] };

type Data = {
  banners: Banner[];
  bus: Bus;
  buildings: Buildings;
  campus: Campus;
  categories: Category[];
  interests: Interest[];
  notices: Notices;
  quest: QuestData;
  schedule: ScheduleEvent[];
  shortcuts: Shortcuts;
  tips: Record<string, TipDetail>;
};

const loaded = new Map<string, Promise<unknown>>();

// 한 번 읽은 내용은 다시 받지 않는다. 실패하면 다음에 다시 받는다.
export function load<Name extends keyof Data>(name: Name): Promise<Data[Name]> {
  const locale = name === 'campus' ? 'ko' : language;
  const key = `${locale}:${name}`;
  if (!loaded.has(key)) {
    const request = fetch(`${import.meta.env.BASE_URL}data/${name}.json`).then(async (response) => {
      if (!response.ok) throw new Error(`${name}.json ${response.status}`);
      if (locale === 'ko') return response.json();

      // 선택한 언어의 번역표만 받는다. 이름, 제목, 본문 등의 원문만 바꾸고 ID와 링크는 보존한다.
      const { default: dictionary } = await (locale === 'en' ? import('../locales/en.json') : import('../locales/zh.json'));
      const labels: Record<string, string> = dictionary;
      return JSON.parse(await response.text(), function (field, value) {
        if (typeof value !== 'string' || !Object.hasOwn(labels, value)) return value;
        if (name === 'notices' && field === 'name') {
          this.label = labels[value];
          return value; // 탭 구분에 쓰는 원래 이름은 유지한다.
        }
        if (name === 'buildings' && field === 'name' && this.floors) this.localName = value;
        return labels[value];
      });
    });
    request.catch(() => loaded.delete(key));
    loaded.set(key, request);
  }
  return loaded.get(key) as Promise<Data[Name]>;
}
