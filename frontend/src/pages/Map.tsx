// 지도 화면: /map.html?b=건물&f=층&g=시설 종류. 건물 모양은 campus.json, 층과 시설은 buildings.json 에서 읽는다.
import { useMemo, useRef, useState } from 'react';
import { useLoaderData, useSearchParams } from 'react-router';
import { Outside } from '../components/Outside';
import { PageBar } from '../components/PageBar';
import { LineIcon } from '../components/icons';
import { load } from '../lib/data';
import type { Building, BuildingShape, Facility, FacilityKind } from '../lib/data';
import { usePage } from '../lib/page';
import { CampusMap } from '../map/CampusMap';
import { FloorStack } from '../map/FloorStack';

export async function loadMap() {
  const [campus, { guide, buildings }] = await Promise.all([load('campus'), load('buildings')]);
  return { campus, guide, buildings };
}

const KINDS: Record<FacilityKind, string> = { amenity: '편의시설', study: '공부 공간', rest: '휴게공간', food: '식당·카페', admin: '행정·상담', etc: '기타' };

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
      <p className="facility-name">{name}<small>{KINDS[kind]}</small></p>
      {(place || time || use || caution) && (
        <dl>
          {place && <div><dt>위치</dt><dd>{place}</dd></div>}
          {time && <div><dt>이용 시간</dt><dd>{time}</dd></div>}
          {use && <div><dt>이용 방법</dt><dd>{use}</dd></div>}
          {caution && <div><dt>주의할 점</dt><dd>{caution}</dd></div>}
        </dl>
      )}
      <p className="source">{url ? <Outside href={url}>{source}</Outside> : source} · {dotted(checked)} 확인</p>
    </li>
  );
}

function BuildingInfo({ building, shape, level, onLevel }: { building: Building; shape?: BuildingShape; level: number; onLevel: (level: number) => void }) {
  const { code, name, floors, unknownFloor } = building;
  const floor = floors.find((item) => item.level === level) ?? floors.find((item) => item.facilities.length + item.guide.length) ?? floors[0];
  return (
    <>
      {code && <span className="code">{code}</span>}
      <h2>{name}</h2>
      {floor && <p className="sub">{shape?.levels ? `지상 ${shape.levels}층` : '전체 층수는 확인하고 있어요'}</p>}
      {!shape && <p className="caution"><LineIcon name="circle-alert" /><span>지도에서의 위치를 아직 확인하지 못했어요.</span></p>}
      {floor && (
        <>
          <FloorStack outline={shape?.outline} floors={floors.map((item) => ({ level: item.level, count: item.facilities.length + item.guide.length }))} selected={floor.level} onSelect={onLevel} />
          <div className="chips" role="group" aria-label="층 선택">
            {floors.toReversed().map((item) => <button key={item.level} type="button" className="chip" aria-pressed={item === floor} onClick={() => onLevel(item.level)}>{item.level}층</button>)}
          </div>
          <h3>{floor.level}층 안내</h3>
          {floor.facilities.length > 0 && <ul>{floor.facilities.map((item) => <FacilityItem key={item.name} facility={item} />)}</ul>}
          {floor.guide.length > 0 && <p className="guide"><b>학교 층별 안내</b>{floor.guide.join(' · ')}</p>}
          {floor.facilities.length + floor.guide.length === 0 && <p className="sub">이 층의 정보는 아직 없어요.</p>}
        </>
      )}
      {unknownFloor && <><h3>{floor ? '층을 확인하고 있는 시설' : '시설'}</h3><ul>{unknownFloor.map((item) => <FacilityItem key={item.name} facility={item} />)}</ul></>}
      {!floor && !unknownFloor && <p className="sub">이 건물의 층별 정보는 아직 없어요.</p>}
    </>
  );
}

export function MapPage() {
  const { campus, guide, buildings } = useLoaderData<typeof loadMap>();
  const [params, change] = useAddress();
  const [word, setWord] = useState('');
  const mapCard = useRef<HTMLElement>(null);
  const infoCard = useRef<HTMLElement>(null);
  usePage('map', '캠퍼스 지도 · KNUTIPS');

  const kind = params.get('g');
  const selected = buildings.find(({ id }) => id === params.get('b'));
  const drawn = useMemo(() => buildings.map(({ id, code, name, floors }) => ({ id, code, name, floors: floors.length })), [buildings]);
  const highlighted = useMemo(
    () => (kind ? new Set(buildings.filter((building) => facilitiesOf(building).some((item) => item.kind === kind)).map(({ id }) => id)) : null),
    [buildings, kind],
  );
  const kinds = (Object.keys(KINDS) as FacilityKind[]).filter((key) => buildings.some((building) => facilitiesOf(building).some((item) => item.kind === key)));
  const listed = buildings.filter((building) => (!highlighted || highlighted.has(building.id))
    && plain([building.code, building.name, ...facilitiesOf(building).map((item) => item.name), ...building.floors.flatMap((floor) => floor.guide)].join(' ')).includes(plain(word)));

  function select(id: string, from: 'map' | 'list') {
    change({ b: id, f: null });
    // 휴대폰에서는 지도와 건물 정보가 한 화면에 다 들어가지 않는다
    if (window.innerWidth >= 900) return;
    const behavior = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
    if (from === 'list') mapCard.current!.scrollIntoView({ behavior });
    else window.scrollBy({ top: Math.max(0, infoCard.current!.getBoundingClientRect().top - window.innerHeight / 2), behavior });
  }

  return (
    <>
      <PageBar back="/" current="지도" />
      <main className="campus">
        <div className="campus-head">
          <h1>캠퍼스 지도</h1>
          <p>건물을 누르면 가까이 가서 층별 정보를 보여 줘요.</p>
        </div>
        <section className="panel map-card" aria-label="지도" ref={mapCard}>
          <CampusMap campus={campus} buildings={drawn} selected={selected?.id ?? null} highlighted={highlighted} onSelect={(id) => select(id, 'map')} onReset={() => change({ b: null, f: null })} />
        </section>
        <div className="side">
          <section className="panel info" aria-label="건물 정보" ref={infoCard}>
            {selected
              ? <BuildingInfo building={selected} shape={campus.buildings[selected.id]} level={Number(params.get('f'))} onLevel={(level) => change({ f: String(level) })} />
              : <><h2>건물을 골라 주세요</h2><p className="sub">지도에서 건물을 누르거나 아래 목록에서 찾아요.</p></>}
          </section>
          <section className="panel" aria-labelledby="buildings-title">
            <h2 id="buildings-title">건물 목록</h2>
            <p className="sub" role="status">건물 {listed.length}곳</p>
            <input type="search" value={word} onChange={(event) => setWord(event.target.value)} aria-label="건물 검색" placeholder="건물 이름, 번호, 시설" autoComplete="off" />
            <div className="chips" role="group" aria-label="시설 종류">
              {kinds.map((key) => <button key={key} type="button" className="chip" aria-pressed={kind === key} onClick={() => change({ g: kind === key ? null : key })}>{KINDS[key]}</button>)}
            </div>
            {listed.length === 0 && <p className="sub">찾는 건물이 없어요.</p>}
            <ul className="buildings">
              {listed.map(({ id, code, name }) => {
                const shape = campus.buildings[id];
                return (
                  <li key={id}>
                    <button type="button" aria-pressed={selected?.id === id} onClick={() => select(id, 'list')}>
                      <span className="code">{code ?? '-'}</span><b>{name}</b><small>{shape?.levels ? `${shape.levels}층` : shape ? '층수 확인 중' : '위치 확인 중'}</small>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>
        <p className="credit">
          건물 높이는 층수에 맞춰 단순하게 그렸고 나무는 장식이에요. 실제 높이와는 달라요.{' '}
          건물 모양, 층수, 길은 OpenStreetMap 자료예요. 층별 안내는 <Outside href={guide.url}>한국교통대학교 캠퍼스 지도</Outside>에서 {dotted(guide.checked)}에 확인했어요.
        </p>
      </main>
    </>
  );
}
