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

type Data = {
  banners: Banner[];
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
