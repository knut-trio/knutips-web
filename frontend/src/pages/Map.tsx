// 지도 화면: /map.html?b=건물&f=층&g=시설 종류, 길찾기는 ?way=고르는 칸&from=출발(내 위치는 me)&to=도착&r=다른 길의 차례. 건물 모양은 campus.json, 층과 시설은 buildings.json 에서 읽는다.
import { t } from '../lib/i18n';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, useLoaderData, useSearchParams } from 'react-router';
import { Outside } from '../components/Outside';
import { PageBar } from '../components/PageBar';
import { LineIcon } from '../components/icons';
import { load } from '../lib/data';
import type { Building, BuildingShape, Facility, FacilityKind, Point } from '../lib/data';
import { usePage } from '../lib/page';
import { CampusMap } from '../map/CampusMap';
import { Directions } from '../map/Directions';
import type { End } from '../map/Directions';
import { FloorStack } from '../map/FloorStack';
import { useLocation } from '../map/location';
import { closestRoute, createRouteFinder, roundMetres, walkMinutes } from '../map/route';

export async function loadMap() {
  const [campus, { guide, buildings }] = await Promise.all([load('campus'), load('buildings')]);
  return { campus, guide, buildings };
}

const KINDS = { amenity: '편의시설', study: '공부 공간', rest: '휴게공간', food: '식당·카페', admin: '행정·상담', etc: '기타' } as const;

const facilitiesOf = (building: Building) => [...building.floors.flatMap((floor) => floor.facilities), ...(building.unknownFloor ?? [])];
const plain = (text: string) => text.toLowerCase().replace(/\s+/g, '');
const dotted = (date: string) => date.replaceAll('-', '.');

// 고른 건물·층·시설 종류를 주소에 남긴다. 화면을 새로 그리면 지도가 처음 자리로 돌아가므로 주소만 조용히 바꾼다.
function useAddress() {
  const [params, setParams] = useState(useSearchParams()[0]);
  function change(patch: Record<string, string | null>) {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(patch)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    window.history.replaceState(window.history.state, '', next.size ? `?${next}` : window.location.pathname);
    setParams(next);
  }
  return [params, change] as const;
}

function FacilityItem({ facility }: { facility: Facility }) {
  const { name, kind, place, time, use, caution, source, url, checked } = facility;
  return (
    <li className="facility">
      <p className="facility-name">{name}<small>{t(KINDS[kind])}</small></p>
      {(place || time || use || caution) && (
        <dl>
          {place && <div><dt>{t('위치')}</dt><dd>{place}</dd></div>}
          {time && <div><dt>{t('이용 시간')}</dt><dd>{time}</dd></div>}
          {use && <div><dt>{t('이용 방법')}</dt><dd>{use}</dd></div>}
          {caution && <div><dt>{t('주의할 점')}</dt><dd>{caution}</dd></div>}
        </dl>
      )}
      <p className="source">{url ? <Outside href={url}>{source}</Outside> : source} · {t('{} 확인', dotted(checked))}</p>
    </li>
  );
}

function BuildingInfo({ building, shape, level, onLevel }: { building: Building; shape?: BuildingShape; level: number; onLevel: (level: number) => void }) {
  const { code, name, floors, unknownFloor } = building;
  const floor = floors.find((item) => item.level === level) ?? floors.find((item) => item.facilities.length + item.guide.length) ?? floors[0];
  return (
    <>
      {code && <span className="code">{code}</span>}
      <h2>{name}{building.localName && ` (${building.localName})`}</h2>
      {floor && <p className="sub">{shape?.levels ? t('지상 {}층', shape.levels) : t('전체 층수는 확인하고 있어요')}</p>}
      {!shape && <p className="caution"><LineIcon name="circle-alert" /><span>{t('지도에서의 위치를 아직 확인하지 못했어요.')}</span></p>}
      {floor && (
        <>
          <FloorStack outline={shape?.outline} floors={floors.map((item) => ({ level: item.level, count: item.facilities.length + item.guide.length }))} selected={floor.level} onSelect={onLevel} />
          <div className="chips" role="group" aria-label={t('층 선택')}>
            {floors.toReversed().map((item) => <button key={item.level} type="button" className="chip" aria-pressed={item === floor} onClick={() => onLevel(item.level)}>{t('{}층', item.level)}</button>)}
          </div>
          <h3>{t('{}층 안내', floor.level)}</h3>
          {floor.facilities.length > 0 && <ul>{floor.facilities.map((item) => <FacilityItem key={item.name} facility={item} />)}</ul>}
          {floor.guide.length > 0 && <p className="guide"><b>{t('학교 층별 안내')}</b>{floor.guide.join(' · ')}</p>}
          {floor.facilities.length + floor.guide.length === 0 && <p className="sub">{t('이 층의 정보는 아직 없어요.')}</p>}
        </>
      )}
      {unknownFloor && <><h3>{floor ? t('층을 확인하고 있는 시설') : t('시설')}</h3><ul>{unknownFloor.map((item) => <FacilityItem key={item.name} facility={item} />)}</ul></>}
      {!floor && !unknownFloor && <p className="sub">{t('이 건물의 층별 정보는 아직 없어요.')}</p>}
    </>
  );
}

export function MapPage() {
  const { campus, guide, buildings } = useLoaderData<typeof loadMap>();
  const [params, change] = useAddress();
  const [word, setWord] = useState('');
  const mapCard = useRef<HTMLElement>(null);
  const infoCard = useRef<HTMLElement>(null);
  usePage('map', t('캠퍼스 지도 · KNUTIPS'));

  const kind = params.get('g');
  const way = params.get('way');
  const picking: End | null = way === 'from' || way === 'to' ? way : null;
  const selected = picking ? undefined : buildings.find(({ id }) => id === params.get('b'));
  // 위치를 모르는 건물은 출발이나 도착이 될 수 없다
  const placed = (key: End) => (picking ? buildings.find(({ id }) => id === params.get(key) && campus.buildings[id]) : undefined);
  const from = placed('from');
  const to = placed('to') === from ? undefined : placed('to');
  // 내 위치에서 출발. 위치는 주소에 남기지 않는다.
  const fromMe = picking !== null && params.get('from') === 'me';
  const location = useLocation(campus);
  // 가만히 있어도 위치가 조금씩 흔들려서, 8m 넘게 움직였을 때만 길을 다시 찾는다
  const [startAt, setStartAt] = useState<Point | null>(null);
  useEffect(() => {
    const { point } = location;
    setStartAt((now) => {
      if (!fromMe || !point) return null;
      return now && Math.hypot((now[0] - point[0]) * campus.width, (now[1] - point[1]) * campus.height) < 8 ? now : point;
    });
  }, [campus, fromMe, location.point]);
  const findRoutes = useMemo(() => createRouteFinder(campus), [campus]);
  const routes = useMemo(() => {
    const start = fromMe ? startAt && [[startAt]] : from && campus.buildings[from.id]!.outline;
    return start && to ? findRoutes(start, campus.buildings[to.id]!.outline) : [];
  }, [findRoutes, campus, fromMe, startAt, from, to]);
  const chosen = routes[Number(params.get('r'))] ? Number(params.get('r')) : 0;
  const route = routes[chosen];
  // 걷는 동안 길을 다시 찾아 차례가 바뀌어도, 골라 둔 다른 길을 이어서 보여 준다
  const before = useRef<{ to?: string; routes: typeof routes; path?: Point[] }>(null);
  useLayoutEffect(() => {
    const last = before.current;
    if (fromMe && params.get('r') && routes.length && last?.path && last.to === to?.id && last.routes !== routes) {
      const index = closestRoute(campus, routes, last.path);
      if (index !== Number(params.get('r'))) pickRoute(index);
      before.current = { to: to?.id, routes, path: routes[index].points };
    } else if (routes.length || !fromMe) before.current = { to: to?.id, routes, path: route?.points };
  }, [routes, chosen]);
  const trip = useMemo(() => (picking ? { from: fromMe ? 'me' : from?.id, to: to?.id, routes: routes.map(({ points }) => points) } : null), [picking, fromMe, from, to, routes]);
  const hint = route ? `${t('걸어서 약 {}분', walkMinutes(route.metres))} · ${roundMetres(route.metres)}m` : picking && !(fromMe && to) && (picking === 'from' ? t('출발할 건물을 눌러요') : t('도착할 건물을 눌러요'));
  const drawn = useMemo(() => buildings.map(({ id, code, name, floors }) => ({ id, code, name, floors: floors.length })), [buildings]);
  const highlighted = useMemo(
    () => (kind ? new Set(buildings.filter((building) => facilitiesOf(building).some((item) => item.kind === kind)).map(({ id }) => id)) : null),
    [buildings, kind],
  );
  const kinds = (Object.keys(KINDS) as FacilityKind[]).filter((key) => buildings.some((building) => facilitiesOf(building).some((item) => item.kind === key)));
  const listed = buildings.filter((building) => (!highlighted || highlighted.has(building.id))
    && plain([building.code, building.name, building.localName, ...facilitiesOf(building).map((item) => item.name), ...building.floors.flatMap((floor) => floor.guide)].join(' ')).includes(plain(word)));

  function openDirections() {
    const start = selected && campus.buildings[selected.id] ? selected.id : null;
    change({ way: start ? 'to' : 'from', from: start, to: null, b: null, f: null });
  }
  const closeDirections = () => change({ way: null, from: null, to: null, r: null });
  const pickRoute = (index: number) => change({ r: index ? String(index) : null });

  // 건물만 골라 둔 채로 누르면 그 건물로 가는 길을 찾는다
  function startHere() {
    if (location.state !== 'on' && location.state !== 'finding') location.start();
    if (!fromMe) change({ way: 'to', from: 'me', to: to?.id ?? from?.id ?? null, r: null });
  }

  // 길찾기에서 고른 칸을 채우고, 아직 빈 칸으로 넘어간다
  function pickEnd(id: string) {
    if (id === from?.id || id === to?.id) return;
    const next = { from: fromMe ? 'me' : from?.id ?? null, to: to?.id ?? null, [picking!]: id };
    change({ ...next, way: next.from ? 'to' : 'from', r: null });
  }

  function select(id: string, source: 'map' | 'list') {
    if (picking) pickEnd(id);
    else change({ b: id, f: null });
    // 휴대폰에서는 지도와 건물 정보가 한 화면에 다 들어가지 않는다
    if (window.innerWidth >= 900) return;
    const behavior = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
    if (source === 'list') mapCard.current!.scrollIntoView({ behavior });
    else if (!picking) window.scrollBy({ top: Math.max(0, infoCard.current!.getBoundingClientRect().top - window.innerHeight / 2), behavior });
  }

  return (
    <>
      <PageBar back="/" current="지도" />
      <main className="campus">
        <div className="campus-head">
          <div>
            <h1>{t('캠퍼스 지도')}</h1>
            <p>{t('건물을 누르면 가까이 가서 층별 정보를 보여 줘요.')}</p>
          </div>
          <Link className="button" to="/bus.html"><LineIcon name="bus-front" />{t('버스')}</Link>
        </div>
        <section className="panel map-card" aria-label={t('지도')} ref={mapCard}>
          <CampusMap campus={campus} buildings={drawn} selected={selected?.id ?? null} highlighted={highlighted} trip={trip} chosen={chosen} location={location} hint={hint || null} onSelect={(id) => select(id, 'map')} onRoute={pickRoute} onReset={() => change({ b: null, f: null })}>
            <button type="button" className="chip" aria-pressed={picking !== null} onClick={picking ? closeDirections : openDirections}><LineIcon name="footprints" />{t('길찾기')}</button>
          </CampusMap>
        </section>
        <div className="side">
          <section className="panel info" aria-label={t('건물 정보')} ref={infoCard}>
            {picking
              ? <Directions ends={{ from, to }} fromMe={fromMe} location={location} onHere={startHere} picking={picking} routes={routes} chosen={chosen} onPick={(end) => change({ way: end })} onRoute={pickRoute} onSwap={() => change({ from: to?.id ?? null, to: from?.id ?? null, way: to ? 'to' : 'from', r: null })} onClose={closeDirections} />
              : selected
              ? <BuildingInfo building={selected} shape={campus.buildings[selected.id]} level={Number(params.get('f'))} onLevel={(level) => change({ f: String(level) })} />
              : <><h2>{t('건물을 골라 주세요')}</h2><p className="sub">{t('지도에서 건물을 누르거나 아래 목록에서 찾아요.')}</p></>}
          </section>
          <section className="panel" aria-labelledby="buildings-title">
            <h2 id="buildings-title">{t('건물 목록')}</h2>
            <p className="sub" role="status">{listed.length === 1 ? t('건물 1곳') : t('건물 {}곳', listed.length)}</p>
            <input type="search" value={word} onChange={(event) => setWord(event.target.value)} aria-label={t('건물 검색')} placeholder={t('건물 이름, 번호, 시설')} autoComplete="off" />
            <div className="chips" role="group" aria-label={t('시설 종류')}>
              {kinds.map((key) => <button key={key} type="button" className="chip" aria-pressed={kind === key} onClick={() => change({ g: kind === key ? null : key })}>{t(KINDS[key])}</button>)}
            </div>
            {listed.length === 0 && <p className="sub">{t('찾는 건물이 없어요.')}</p>}
            <ul className="buildings">
              {listed.map(({ id, code, name, localName }) => {
                const shape = campus.buildings[id];
                return (
                  <li key={id}>
                    <button type="button" disabled={picking !== null && !shape} aria-pressed={[selected?.id, from?.id, to?.id].includes(id)} onClick={() => select(id, 'list')}>
                      <span className="code">{code ?? '-'}</span><b>{name}{localName && ` (${localName})`}</b><small>{shape?.levels ? t('{}층', shape.levels) : shape ? t('층수 확인 중') : t('위치 확인 중')}</small>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>
        <p className="credit">
          {t('건물 높이는 층수에 맞춰 단순하게 그렸고 나무는 장식이에요. 실제 높이와는 달라요.')}{' '}
          {t('건물 모양, 층수, 길, 주차장은 OpenStreetMap 자료예요. 내 위치는 이 화면에서만 쓰고 저장하지 않아요. 층별 안내는')} <Outside href={guide.url}>{t('한국교통대학교 캠퍼스 지도')}</Outside>{t('에서 {}에 확인했어요.', dotted(guide.checked))}
        </p>
      </main>
    </>
  );
}
