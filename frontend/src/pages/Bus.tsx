// 버스 화면: /bus.html. 시간표는 bus.json 에서, 오고 있는 버스는 서버에서 읽어 다음 버스 2대를 보여 준다. 서버가 없으면 시간표만 쓴다.
import { useEffect, useState } from 'react';
import { useLoaderData } from 'react-router';
import { Outside } from '../components/Outside';
import { PageBar } from '../components/PageBar';
import { LineIcon } from '../components/icons';
import { dayOf, koreaNow, nextBuses, readArrivals } from '../lib/bus';
import type { Arrival } from '../lib/bus';
import { chatReady } from '../lib/chat';
import { load } from '../lib/data';
import type { Bus, BusLine } from '../lib/data';
import { t } from '../lib/i18n';
import { usePage } from '../lib/page';

export const loadBus = () => load('bus');

const DIRECTIONS = { out: '학교에서 나가기', in: '학교로 오기' } as const;
type Direction = keyof typeof DIRECTIONS;
const HALVES = [['오전', (item: string) => item < '12'], ['오후', (item: string) => item >= '12']] as const;
const DAYS = { weekday: '평일', weekend: '주말·공휴일' } as const;

const dotted = (date: string) => date.replaceAll('-', '.');

function useNow() {
  const [now, setNow] = useState(koreaNow);
  useEffect(() => {
    const timer = setInterval(() => setNow(koreaNow()), 5000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

// 서버도 30초마다 새로 읽는다
const REFRESH = 30_000;

function useArrivals() {
  const [arrivals, setArrivals] = useState<Arrival[]>([]);
  useEffect(() => {
    if (!chatReady) return; // 앱에 백엔드가 없다
    let open = true;
    const read = async () => {
      if (document.hidden) return;
      // 읽지 못하면 지난 도착 정보를 지우고 시간표로 돌아간다
      const found = await readArrivals().catch(() => []);
      if (open) setArrivals(found);
    };
    read();
    const timer = setInterval(read, REFRESH);
    document.addEventListener('visibilitychange', read);
    return () => {
      open = false;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', read);
    };
  }, []);
  return arrivals;
}

function Line({ bus, line, now, arrivals }: { bus: Bus; line: BusLine; now: string; arrivals: Arrival[] }) {
  const { kind, rest } = dayOf(bus, now.slice(0, 10));
  const next = nextBuses(bus, line, now, arrivals);
  const live = next.some(({ stops }) => stops !== undefined);
  const planned = next.length === 0 || next.some(({ stops }) => stops === undefined);
  const closed = line.termOnly && rest ? t('방학이라 {}까지 쉬어요', dotted(rest.to))
    : line[kind].length === 0 ? t('주말과 공휴일에는 다니지 않아요')
    : t('오늘 버스는 모두 지나갔어요');
  return (
    <li className="bus-line">
      <h2>{line.name}</h2>
      <p className="bus-stop"><LineIcon name="map-pin" /><span><b>{line.stop}</b> → {line.to}</span></p>
      {line.estimate && planned && <p className="bus-estimate">{live ? t('실시간이 아닌 시각은 예상이에요. 10분쯤 먼저 나가 있어요.') : t('지나가는 버스라 예상 시각이에요. 10분쯤 먼저 나가 있어요.')}</p>}
      {next.length === 0 ? <p className="bus-closed">{closed}</p> : (
        <ol className="bus-next">
          {next.map(({ time, number, left, stops }, index) => (
            <li key={index}>
              <small>{index === 0 ? t('다음 버스') : t('그다음 버스')}{stops !== undefined && <em>{t('실시간')}</em>}</small>
              <b>{time}</b>
              <span>{[number && t('{}번', number), left === 0 ? stops === undefined ? t('곧 출발해요') : t('곧 도착해요') : left < 60 && t('{}분 뒤', left)].filter(Boolean).join(' · ')}</span>
              {stops !== undefined && <span>{t('{}정류장 전', stops)}</span>}
            </li>
          ))}
        </ol>
      )}
      <details>
        <summary>{t('전체 시간표')}</summary>
        {/* 오늘 쓰는 시간표를 위에 둔다 */}
        {([kind, kind === 'weekday' ? 'weekend' : 'weekday'] as const).map((day) => (
          <section key={day}>
            <h3>{t(DAYS[day])}</h3>
            {line[day].length === 0 ? <p>{t('주말과 공휴일에는 다니지 않아요')}</p> : (
              HALVES.map(([half, within]) => [half, line[day].filter(within)] as const).filter(([, items]) => items.length > 0).map(([half, items]) => (
                <div key={half}>
                  <h4>{t(half)}</h4>
                  <ul className="bus-times">
                    {items.map((item) => {
                      // 위 카드에 나온 버스를 오늘 시간표에서 색으로 알려 준다
                      const order = day === kind ? next.findIndex((bus) => bus.item === item) : -1;
                      return (
                        <li key={item} className={['is-next', 'is-after'][order]}>
                          {item.slice(0, 5)}
                          {item.length > 5 && <small>{t('{}번', item.slice(6))}</small>}
                          {order >= 0 && <em>{order === 0 ? t('다음 버스') : t('그다음 버스')}</em>}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))
            )}
          </section>
        ))}
      </details>
    </li>
  );
}

export function BusPage() {
  const bus = useLoaderData<typeof loadBus>();
  const [direction, setDirection] = useState<Direction>('out');
  const now = useNow();
  const arrivals = useArrivals();
  usePage('bus', t('버스 시간 · KNUTIPS'));

  // 지금 탈 수 있는 버스를 위로 올린다
  const waiting = (line: BusLine) => Number(nextBuses(bus, line, now, arrivals).length > 0);
  const lines = bus[direction].toSorted((a, b) => waiting(b) - waiting(a));

  return (
    <>
      <PageBar back="/map.html" current="지도" />
      <main className="bus">
        <h1>{t('버스 시간')}</h1>
        <div className="tabs" role="tablist" aria-label={t('방향')} onKeyDown={(event) => {
          if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
          const other = direction === 'out' ? 'in' : 'out';
          setDirection(other);
          document.getElementById(`bus-${other}`)!.focus();
        }}>
          {(['out', 'in'] as const).map((key) => (
            <button key={key} type="button" className="tab" id={`bus-${key}`} role="tab" aria-controls="bus-lines"
              aria-selected={key === direction} tabIndex={key === direction ? 0 : -1} onClick={() => setDirection(key)}>{t(DIRECTIONS[key])}</button>
          ))}
        </div>
        <div id="bus-lines" role="tabpanel" aria-labelledby={`bus-${direction}`}>
          <ul className="bus-lines">{lines.map((line) => <Line key={direction + line.name} bus={bus} line={line} now={now} arrivals={arrivals} />)}</ul>
        </div>
        <p className="caution"><LineIcon name="circle-alert" /><span>{t('시간표의 시각은 실제와 몇 분 다를 수 있어요. 설날과 추석에는 더 적게 다녀요.')}</span></p>
        <p className="credit"><Outside href={bus.source}>{t('충주시 버스정보시스템')}</Outside> · {t('{} 확인', dotted(bus.checked))}{arrivals.length > 0 && <> · {t('실시간: 국토교통부')}</>}</p>
      </main>
    </>
  );
}
