// 길찾기 칸: 출발과 도착 건물, 걷는 시간. 고를 칸을 누른 뒤 지도나 목록에서 건물을 고른다.
import { t } from '../lib/i18n';
import { LineIcon } from '../components/icons';
import type { Building } from '../lib/data';
import type { Location } from './location';
import { roundMetres, walkMinutes } from './route';
import type { Route } from './route';

export type End = 'from' | 'to';


type Props = {
  ends: Record<End, Building | undefined>;
  fromMe: boolean; // 내 위치에서 출발한다
  location: Location;
  picking: End;
  routes: Route[]; // 가장 빠른 길이 맨 앞
  chosen: number;
  onPick: (end: End) => void;
  onRoute: (index: number) => void;
  onHere: () => void;
  onSwap: () => void;
  onClose: () => void;
};

// 내 위치에서 출발하는데 아직 위치를 모를 때의 안내
function waitingFor({ state, point, away }: Location) {
  if (point) return null;
  if (away) return t('지금 캠퍼스 밖이라 길을 보여 줄 수 없어요. 출발할 건물을 골라 주세요.');
  if (state === 'finding') return t('내 위치를 찾고 있어요.');
  return state === 'off' ? t('내 위치를 켜면 길을 보여 줘요.') : t('내 위치를 알 수 없어요. 출발할 건물을 골라 주세요.');
}

export function Directions({ ends, fromMe, location, picking, routes, chosen, onPick, onRoute, onHere, onSwap, onClose }: Props) {
  const route = routes[chosen];
  const waiting = fromMe ? waitingFor(location) : null;
  const running = location.state === 'on' || location.state === 'finding';
  return (
    <div className="directions">
      <div className="directions-head">
        <h2>{t('길찾기')}</h2>
        <button type="button" className="icon-button" aria-label={t('길찾기 닫기')} onClick={onClose}><LineIcon name="x" /></button>
      </div>
      <div className="ends">
        {(['from', 'to'] as const).map((end) => (
          <button key={end} type="button" className="end" aria-pressed={picking === end} onClick={() => onPick(end)}>
            <small>{end === 'from' ? t('출발') : t('도착')}</small>{end === 'from' && fromMe ? <b>{t('내 위치')}</b> : ends[end] ? <b>{ends[end].name}</b> : <span className="sub">{t('건물 고르기')}</span>}
          </button>
        ))}
        <button type="button" className="icon-button swap" aria-label={t('출발과 도착 바꾸기')} disabled={fromMe || (!ends.from && !ends.to)} onClick={onSwap}><LineIcon name="arrow-up-down" /></button>
      </div>
      {(fromMe ? !running : !route || picking === 'from') && (
        <button type="button" className="button here" onClick={onHere}><LineIcon name="locate-fixed" />{fromMe ? t('내 위치 켜기') : t('내 위치에서 출발')}</button>
      )}
      <div role="status">
        {route && (
          <p className="walk">
            <b>{t('걸어서 약 {}분', walkMinutes(route.metres))}</b>
            {roundMetres(route.metres)}m{route.steps && t(' · 계단이 있어요')}
          </p>
        )}
        {waiting && <p className="sub">{waiting}</p>}
        {(ends.from || (fromMe && !waiting)) && ends.to && !route && <p className="sub">{t('두 곳을 잇는 길을 찾지 못했어요.')}</p>}
      </div>
      {routes.length > 1 && (
        <div className="ways" role="group" aria-label={t('갈 수 있는 길')}>
          {routes.map(({ metres, steps }, index) => (
            <button key={index} type="button" className="way" aria-pressed={index === chosen} onClick={() => onRoute(index)}>
              <b>{index === 0 ? t('가장 빠른 길') : t('다른 길 {}', index)}</b>
              <span className="sub">{t('약 {}분', walkMinutes(metres))} · {roundMetres(metres)}m{steps && t(' · 계단')}</span>
            </button>
          ))}
        </div>
      )}
      {route
        ? <p className="caution"><LineIcon name="circle-alert" /><span>{t('건물 입구 위치를 아직 몰라서 점선으로 가까운 길까지 이었어요. 오르막과 공사 구간은 반영하지 못했어요.')}</span></p>
        : !waiting && <p className="sub">{fromMe ? t('지도나 건물 목록에서 도착할 건물을 눌러요.') : t('지도나 건물 목록에서 출발할 건물과 도착할 건물을 차례로 눌러요.')}</p>}
    </div>
  );
}
