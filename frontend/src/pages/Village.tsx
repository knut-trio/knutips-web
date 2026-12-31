// 프로필 화면: 집 안에서 시작해 마을로 나간다. 규칙은 lib/village.ts, 3D 그림은 village/, 열리는 상자는 Sheets.tsx 에 있다.
import { t } from '../lib/i18n';
import { useEffect, useRef, useState } from 'react';
import type { AnimationEvent, CSSProperties, KeyboardEvent } from 'react';
import { useLocation } from 'react-router';
import { PageBar } from '../components/PageBar';
import { LineIcon, Svg } from '../components/icons';
import type { Card, Interest } from '../lib/data';
import { useKept } from '../lib/kept';
import { readMail } from '../lib/mail';
import type { Letter } from '../lib/mail';
import { currentAccount } from '../lib/profile';
import { savedTips } from '../lib/saved';
import { sendData } from '../lib/server';
import { toast } from '../lib/toast';
import { ITEMS, OUTFITS, ROOM, RUG, SPOTS, TREES, YARD, buyOutfit, findPath, itemIds, pickApple, placeItem, readVillage, removeItem, saveVillage, seasonOf, spotIds, toggleOutfit } from '../lib/village';
import type { ItemId, OutfitId, Place, Spot, Village as VillageData } from '../lib/village';
import { createScene } from '../village/scene';
import type { Labels, Pictures, VillageScene } from '../village/scene';
import { Chest, Desk, Mail, Settings, Wardrobe } from './Sheets';

const KINDS = {
  yard: { H: '집', M: '우체통', T: '사과나무', W: '연못', '#': '길', '.': '빈 땅' },
  room: { C: '보물상자', S: '책장', A: '옷장', D: '책상', B: '침대', P: '화분', '#': '문', '.': '바닥' },
} as const;
const GROUNDS = { yard: YARD, room: ROOM };
const STEPS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
// 아래 단추. icon 은 3D 그림이 없을 때 쓴다
const DOCK = [
  { sheet: 'chest', name: '찜', icon: 'bookmark' }, { sheet: 'mail', name: '우체통', icon: 'clipboard-list' }, { sheet: 'wardrobe', name: '옷장', icon: 'backpack' },
] as const;

type SheetId = 'chest' | 'desk' | 'mail' | 'wardrobe' | 'settings';
type Props = { cards: Card[]; topics: Interest[]; important: Letter[]; onLogin: () => void; onLeave: () => void };

export function Village({ cards, topics, important, onLogin, onLeave }: Props) {
  const account = currentAccount();
  const stage = useRef<HTMLDivElement>(null);
  const scene = useRef<VillageScene>(null);
  const [village, setVillage] = useState(() => readVillage());
  const [pictures, setPictures] = useState<Pictures | null>(null);
  const [labels, setLabels] = useState<Labels | null>(null);
  const [failed, setFailed] = useState(false);
  // 꿀팁이나 공지를 보고 뒤로 오면 있던 자리로 돌아온다
  const [place, setPlace] = useKept<Place>('마을 자리', 'room');
  const [sheet, setSheet] = useKept<SheetId | null>('마을 상자', useLocation().state?.friends ? 'mail' : null);
  const [read, setRead] = useState(readMail);
  const [tips, setTips] = useState(savedTips);
  const [picked, setPicked] = useState<OutfitId | null>(null); // 사기 전에 입어 보는 옷
  // 꾸미는 중이면 고른 물건이나 '치우기', 아니면 null
  const [tool, setTool] = useState<ItemId | 'remove' | null>(null);
  const [cursor, setCursor] = useState<number | null>(null); // 키보드로 고른 칸
  // 문을 드나드는 중. 원이 누티에게 모이며 까매졌다가(closing) 다시 커지며 다음 곳이 보인다(opening)
  const [door, setDoor] = useState<{ step: 'closing' | 'opening'; to: Place; style: CSSProperties } | null>(null);

  const spot = sheet === 'settings' ? null : sheet;
  const shown = spot ? SPOTS[spot].place : place; // 우체통을 열면 마을, 상자나 옷장을 열면 집이 보인다
  const ground = GROUNDS[shown];
  const unread = important.filter(({ url }) => !read.includes(url)).length;

  useEffect(() => {
    let made: VillageScene;
    try {
      made = createScene(stage.current!, { season: seasonOf(new Date()), calm: matchMedia('(prefers-reduced-motion: reduce)').matches, onLabels: setLabels });
    } catch (error) {
      console.error(error);
      setFailed(true);
      return;
    }
    scene.current = made;
    setPictures(made.pictures);
    // 어두운 화면이면 마을도 밤이 된다
    const root = document.documentElement;
    const syncNight = () => made.setNight(root.dataset.theme === 'dark');
    syncNight();
    const themeChanged = new MutationObserver(syncNight);
    themeChanged.observe(root, { attributeFilter: ['data-theme'] });
    return () => {
      themeChanged.disconnect();
      made.dispose();
      scene.current = null;
    };
  }, []);

  useEffect(() => scene.current?.goTo(shown, door?.to === 'room' ? SPOTS.exit.stand : undefined), [shown]);
  useEffect(() => { if (door?.step === 'opening') scene.current?.focusNuti(true); }, [door?.step]);
  useEffect(() => scene.current?.sync(village), [village, shown]);
  useEffect(() => {
    if (!scene.current) return;
    scene.current.focus(spot);
    if (spot) walkTo(spot);
  }, [spot]);
  useEffect(() => scene.current?.ring(unread > 0), [unread]);
  useEffect(() => scene.current?.dress(picked ? { ...village.wear, [OUTFITS[picked].slot]: picked } : village.wear), [village.wear, picked]);
  useEffect(() => scene.current?.showSpots(tool !== null && tool !== 'remove'), [tool]);
  useEffect(() => scene.current?.setCursor(cursor), [cursor, shown]);

  function update(next: VillageData) {
    try {
      saveVillage(next);
    } catch (error) {
      console.error(error);
      toast(t('마을을 저장하지 못했어요'));
      return false;
    }
    sendData('village', next);
    setVillage(next);
    return true;
  }

  // 길이 막혀 있어도 할 일은 한다. 물건으로 막아서 우체통을 못 여는 일이 없게 한다
  function walkTo(target: Spot, done?: () => void) {
    const path = findPath(village.items, scene.current!.nutiTile(), SPOTS[target].stand, GROUNDS[SPOTS[target].place]);
    if (path) scene.current!.walk(path, done);
    else done?.();
  }

  function open(next: SheetId | null) {
    if (door) return;
    setTool(null);
    setPicked(null);
    setCursor(null);
    setSheet(next);
  }

  function move(next: Place) {
    setCursor(null);
    setPlace(next);
  }

  function passDoor(to: Place) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return move(to);
    const { left, top, width, height } = stage.current!.getBoundingClientRect();
    const [x, y] = [left + width / 2, top + height / 2];
    const reach = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)); // 화면 구석까지 덮는 원
    setCursor(null);
    setDoor({ step: 'closing', to, style: { '--x': `${x}px`, '--y': `${y}px`, '--reach': `${reach}px`, '--face': `${Math.min(width, height) * 0.21}px` } as CSSProperties });
  }

  // 까만 화면 뒤에서 자리를 옮기고, 원이 커지기 시작할 때 카메라가 물러난다
  function onIris({ type }: AnimationEvent) {
    if (!door) return;
    if (type === 'animationstart') return door.step === 'closing' ? scene.current?.focusNuti() : scene.current?.pullBack();
    if (door.step === 'closing') {
      move(door.to);
      setDoor({ ...door, step: 'opening' });
      return;
    }
    setDoor(null);
    if (door.to === 'room') scene.current?.walk(findPath({}, SPOTS.exit.stand, RUG, ROOM) ?? []);
  }

  function go(target: Spot) {
    walkTo(target, () => {
      if (target === 'exit') passDoor('yard');
      else if (target === 'home') passDoor('room');
      else open(target);
    });
  }

  function decorate(now: VillageData, tile: number, choice: ItemId | 'remove') {
    const here = now.items[tile];
    if (choice === 'remove') {
      if (here) update(removeItem(now, tile));
      else toast(t('치울 물건을 눌러 주세요'));
      return;
    }
    const short = ITEMS[choice].price - now.apples;
    if (here) toast(t('이미 물건이 있어요'));
    else if (YARD.land[tile] !== '.') toast(t('여기에는 놓을 수 없어요'));
    else if (short > 0) toast(t('사과가 {}개 더 필요해요', short));
    else update(placeItem(now, tile, choice));
  }

  function visit(now: VillageData, tile: number) {
    const target = spotIds.find((id) => SPOTS[id].place === shown && SPOTS[id].kind === ground.land[tile]);
    // 마을의 길은 그냥 걷는 곳이고, 집 안의 # 만 문이다
    if (target) return go(target);
    const path = findPath(now.items, scene.current!.nutiTile(), tile, ground);
    if (path) scene.current!.walk(path);
    const tree = shown === 'yard' ? TREES.indexOf(tile) : -1;
    if (tree < 0) {
      if (!path) toast(t('그쪽으로 가는 길이 막혀 있어요'));
    } else if (!now.left[tree]) toast(t('이 나무의 사과는 다 땄어요. 내일 다시 열려요'));
    else if (update(pickApple(now, tree))) scene.current!.dropApple(tree);
  }

  function act(tile: number) {
    if (!scene.current || sheet || door) return;
    const now = readVillage(); // 다른 탭에서 바꿨거나 날이 바뀌었을 수 있다
    if (tool) decorate(now, tile, tool);
    else visit(now, tile);
  }

  function chooseOutfit(id: OutfitId) {
    const now = readVillage();
    if (now.closet.includes(id)) {
      setPicked(null);
      update(toggleOutfit(now, id));
    } else setPicked(id === picked ? null : id);
  }

  function buy(id: OutfitId) {
    const now = readVillage();
    const short = OUTFITS[id].price - now.apples;
    if (short > 0) toast(t('사과가 {}개 더 필요해요', short));
    else if (update(now.closet.includes(id) ? now : buyOutfit(now, id))) setPicked(null);
  }

  function onKeyDown(event: KeyboardEvent) {
    const step = STEPS[event.key];
    const at = cursor ?? scene.current?.nutiTile();
    if (at === undefined || (!step && event.key !== 'Enter' && event.key !== ' ')) return;
    event.preventDefault();
    if (!step) return act(at);
    const { cols, rows } = ground;
    const col = Math.min(cols - 1, Math.max(0, (at % cols) + step[0]));
    const row = Math.min(rows - 1, Math.max(0, Math.floor(at / cols) + step[1]));
    setCursor(row * cols + col);
  }

  function describe(tile: number) {
    const item = shown === 'yard' ? village.items[tile] : undefined;
    const kinds = KINDS[shown] as Record<string, Parameters<typeof t>[0]>;
    const name = t(item ? ITEMS[item].name : kinds[ground.land[tile]]);
    const tree = shown === 'yard' ? TREES.indexOf(tile) : -1;
    return `${name}${tree < 0 ? '' : `, ${t('사과 {}개', village.left[tree])}`} (${(tile % ground.cols) + 1}, ${Math.floor(tile / ground.cols) + 1})`;
  }

  const left = village.left.reduce((sum, count) => sum + count, 0);
  const title = shown === 'room' ? (account ? t('{}님의 집', account.name) : t('내 집')) : (account ? t('{}님의 마을', account.name) : t('내 마을'));
  const names: Record<Spot, string | false> = {
    chest: `${t('찜한 꿀팁')} ${tips.length}`, desk: t('내 정보'), wardrobe: t('옷장'), exit: t('밖으로'),
    home: t('집으로'), mail: unread > 0 && t('중요한 편지 {}통', unread),
  };

  return (
    <>
      <PageBar back="/" current="프로필" />
      <main className={`village in-${shown}`}>
        {failed && <p className="caution"><LineIcon name="circle-alert" /><span>{t('이 기기에서는 3D 마을을 열 수 없어요. 아래 단추로 찜과 편지를 볼 수 있어요.')}</span></p>}
        <div className="village-view">
          <div
            className="village-stage" ref={stage} hidden={failed} tabIndex={0} role="application" aria-label={t('사과마을')} aria-describedby="village-keys"
            onKeyDown={onKeyDown} onBlur={() => setCursor(null)}
            onClick={(event) => {
              setCursor(null);
              const tile = scene.current?.tileAt(event.clientX, event.clientY) ?? null;
              if (tile !== null) act(tile);
            }}
          />
          <p className="sr-only" id="village-keys">{t('화살표 키로 칸을 옮기고 엔터 키로 눌러요.')}</p>
          <p className="sr-only" id="village-spot" aria-live="polite">{cursor !== null && describe(cursor)}</p>
          <div className="village-top">
            <p className="apples" aria-label={t('사과 {}개', village.apples)}>{pictures && <img src={pictures.apple} alt="" width={28} height={28} />}{village.apples}</p>
            <h1>{title}</h1>
            <button type="button" className="gear" aria-label={t('설정')} onClick={() => open('settings')}><Svg><circle cx="12" cy="12" r="3" /><circle cx="12" cy="12" r="6.5" /><path d="M12 2.800v2.700M12 18.500v2.700M2.800 12h2.700M18.500 12h2.700M5.500 5.500l1.900 1.900M16.600 16.600l1.900 1.900M18.500 5.500l-1.900 1.900M7.400 16.600l-1.900 1.900" /></Svg></button>
          </div>
          {!sheet && !tool && !door && (unread > 0
            ? <button type="button" className="village-note alert" onClick={() => open('mail')}>{t('중요한 편지가 {}통 왔어요. 꼭 읽어 주세요', unread)}</button>
            : shown === 'yard' && <p className="village-note">{left ? t('오늘 딸 사과가 {}개 남았어요', left) : t('사과는 내일 다시 열려요')}</p>)}
          {!sheet && !tool && !door && labels && spotIds.filter((id) => SPOTS[id].place === shown && names[id]).map((id) => (
            <button key={id} type="button" className={id === 'mail' ? 'bubble alert' : 'bubble'} style={{ '--x': `${labels[id].x}px`, '--y': `${labels[id].y}px` } as CSSProperties} onClick={() => go(id)}>{names[id]}</button>
          ))}
        </div>

        {door && <div className={`iris ${door.step}`} style={door.style} onAnimationStart={onIris} onAnimationEnd={onIris} />}
        {sheet === 'chest' && <Chest cards={cards} ids={tips} onChange={setTips} onClose={() => open(null)} />}
        {sheet === 'desk' && <Desk topics={topics} onLogin={onLogin} onClose={() => open(null)} />}
        {sheet === 'mail' && <Mail important={important} read={read} onRead={setRead} onLogin={onLogin} onClose={() => open(null)} />}
        {sheet === 'wardrobe' && <Wardrobe village={village} picked={picked} apple={pictures?.apple} pictures={() => scene.current?.outfitPictures()} onChoose={chooseOutfit} onBuy={buy} onClose={() => open(null)} />}
        {sheet === 'settings' && <Settings onLogin={onLogin} onLeave={onLeave} onClose={() => open(null)} />}

        {tool && (
          <section className="tray" aria-labelledby="tray-title">
            <div className="tray-head">
              <h2 id="tray-title">{t('꾸미기')}</h2>
              <button type="button" className="tray-done" onClick={() => setTool(null)}>{t('완료')}</button>
            </div>
            <ul className="tray-items">
              <li>
                <button type="button" className="tray-item" aria-pressed={tool === 'remove'} onClick={() => setTool('remove')}>
                  <span className="tray-remove"><LineIcon name="x" /></span><span>{t('치우기')}</span>
                </button>
              </li>
              {itemIds.map((id) => (
                <li key={id}>
                  <button type="button" className="tray-item" aria-pressed={tool === id} onClick={() => setTool(id)}>
                    {pictures && <img src={pictures[id]} alt="" width={64} height={64} />}
                    <span>{t(ITEMS[id].name)}</span>
                    <span className="price" aria-label={t('사과 {}개', ITEMS[id].price)}>{pictures && <img src={pictures.apple} alt="" width={18} height={18} />}{ITEMS[id].price}</span>
                  </button>
                </li>
              ))}
            </ul>
            <p className="tray-note">{t('물건을 고르고 빈 땅을 눌러요. 치우면 사과를 모두 돌려받아요.')} {t('마을은 이 브라우저에만 저장돼요.')}</p>
          </section>
        )}

        {!sheet && !tool && (
          <ul className="dock">
            {DOCK.filter(({ sheet }) => !failed || sheet !== 'wardrobe').map(({ sheet: id, name, icon }) => (
              <li key={id}>
                <button type="button" className={id === 'mail' && unread ? 'ringing' : undefined} onClick={() => open(id)}>
                  {pictures ? <img src={pictures[id]} alt="" width={52} height={52} /> : <LineIcon name={icon} />}
                  <span>{t(name)}</span>
                  {id === 'mail' && unread > 0 && <b><span className="sr-only">{t('안 읽은 중요한 편지')} </span>{unread}</b>}
                </button>
              </li>
            ))}
            {failed
              ? <li><button type="button" onClick={() => open('desk')}><LineIcon name="lamp-desk" /><span>{t('내 정보')}</span></button></li>
              : <li><button type="button" onClick={() => { if (door) return; move('yard'); setTool('flowers'); }}>{pictures && <img src={pictures.flowers} alt="" width={52} height={52} />}<span>{t('꾸미기')}</span></button></li>}
          </ul>
        )}
      </main>
    </>
  );
}
