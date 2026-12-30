// 사과마을 화면: /village.html. 규칙은 lib/village.ts, 3D 그림은 village/ 에 있다.
import { t } from '../lib/i18n';
import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { PageBar } from '../components/PageBar';
import { LineIcon } from '../components/icons';
import { usePage } from '../lib/page';
import { toast } from '../lib/toast';
import { COLS, ITEMS, ROWS, TREES, findPath, itemIds, land, pickApple, placeItem, readVillage, removeItem, saveVillage, seasonOf } from '../lib/village';
import type { ItemId, Village as VillageData } from '../lib/village';
import { createScene } from '../village/scene';
import type { Pictures, VillageScene } from '../village/scene';

const PLACES = { H: '집', T: '사과나무', W: '연못', '#': '길', '.': '빈 땅' } as const;
const STEPS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

export function Village() {
  usePage('village', t('사과마을 · KNUTIPS'));
  const stage = useRef<HTMLDivElement>(null);
  const scene = useRef<VillageScene>(null);
  const [village, setVillage] = useState(() => readVillage());
  const [pictures, setPictures] = useState<Pictures | null>(null);
  const [failed, setFailed] = useState(false);
  // 꾸미는 중이면 고른 물건이나 '치우기', 아니면 null
  const [tool, setTool] = useState<ItemId | 'remove' | null>(null);
  const [cursor, setCursor] = useState<number | null>(null); // 키보드로 고른 칸

  useEffect(() => {
    let made: VillageScene;
    try {
      made = createScene(stage.current!, { season: seasonOf(new Date()), calm: matchMedia('(prefers-reduced-motion: reduce)').matches });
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

  useEffect(() => scene.current?.sync(village), [village]);
  useEffect(() => scene.current?.showSpots(tool !== null && tool !== 'remove'), [tool]);
  useEffect(() => scene.current?.setCursor(cursor), [cursor]);

  function update(next: VillageData) {
    try {
      saveVillage(next);
    } catch (error) {
      console.error(error);
      toast(t('마을을 저장하지 못했어요'));
      return false;
    }
    setVillage(next);
    return true;
  }

  function decorate(now: VillageData, tile: number, picked: ItemId | 'remove') {
    const here = now.items[tile];
    if (picked === 'remove') {
      if (here) update(removeItem(now, tile));
      else toast(t('치울 물건을 눌러 주세요'));
      return;
    }
    const short = ITEMS[picked].price - now.apples;
    if (here) toast(t('이미 물건이 있어요'));
    else if (land[tile] !== '.') toast(t('여기에는 놓을 수 없어요'));
    else if (short > 0) toast(t('사과가 {}개 더 필요해요', short));
    else update(placeItem(now, tile, picked));
  }

  function visit(now: VillageData, tile: number) {
    const path = findPath(now.items, scene.current!.nutiTile(), tile);
    if (path) scene.current!.walk(path);
    const tree = TREES.indexOf(tile);
    if (tree < 0) {
      if (!path) toast(t('그쪽으로 가는 길이 막혀 있어요'));
    } else if (!now.left[tree]) toast(t('이 나무의 사과는 다 땄어요. 내일 다시 열려요'));
    else if (update(pickApple(now, tree))) scene.current!.dropApple(tree);
  }

  function act(tile: number) {
    if (!scene.current) return;
    const now = readVillage(); // 다른 탭에서 바꿨거나 날이 바뀌었을 수 있다
    if (tool) decorate(now, tile, tool);
    else visit(now, tile);
  }

  function onKeyDown(event: KeyboardEvent) {
    const step = STEPS[event.key];
    const at = cursor ?? scene.current?.nutiTile();
    if (at === undefined || (!step && event.key !== 'Enter' && event.key !== ' ')) return;
    event.preventDefault();
    if (!step) return act(at);
    const col = Math.min(COLS - 1, Math.max(0, (at % COLS) + step[0]));
    const row = Math.min(ROWS - 1, Math.max(0, Math.floor(at / COLS) + step[1]));
    setCursor(row * COLS + col);
  }

  function describe(tile: number) {
    const item = village.items[tile];
    const name = t(item ? ITEMS[item].name : PLACES[land[tile] as keyof typeof PLACES]);
    const tree = TREES.indexOf(tile);
    return `${name}${tree < 0 ? '' : `, ${t('사과 {}개', village.left[tree])}`} (${(tile % COLS) + 1}, ${Math.floor(tile / COLS) + 1})`;
  }

  const left = village.left.reduce((sum, count) => sum + count, 0);

  return (
    <>
      <PageBar back="/" current="마을" />
      <main className="village">
        <h1 className="sr-only">{t('사과마을')}</h1>
        {failed && <p className="caution"><LineIcon name="circle-alert" /><span>{t('이 기기에서는 3D 마을을 열 수 없어요. 다른 브라우저로 열어 주세요.')}</span></p>}
        <div className="village-view" hidden={failed}>
          <div
            className="village-stage" ref={stage} tabIndex={0} role="application" aria-label={t('사과마을')} aria-describedby="village-keys"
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
            <p className="village-hint">{left ? t('오늘 딸 사과가 {}개 남았어요', left) : t('사과는 내일 다시 열려요')}</p>
          </div>
        </div>

        {!failed && (tool ? (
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
        ) : <button type="button" className="button primary decorate" onClick={() => setTool('flowers')}>{t('꾸미기')}</button>)}
      </main>
    </>
  );
}
