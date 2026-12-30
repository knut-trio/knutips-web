// 버스 화면: /bus.html. 시간표는 bus.json 에서 읽고, 지금 시각에 맞춰 다음 버스 2대를 보여 준다.
import { useEffect, useState } from 'react';
import { useLoaderData } from 'react-router';
import { Outside } from '../components/Outside';
import { PageBar } from '../components/PageBar';
import { LineIcon } from '../components/icons';
import { dayOf, koreaNow, nextBuses } from '../lib/bus';
import { load } from '../lib/data';
import type { Bus, BusLine } from '../lib/data';
import { t } from '../lib/i18n';
import { usePage } from '../lib/page';

export const loadBus = () => load('bus');

const DIRECTIONS = { out: '학교에서 나가기', in: '학교로 오기' } as const;
type Direction = keyof typeof DIRECTIONS;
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

function Line({ bus, line, now }: { bus: Bus; line: BusLine; now: string }) {
  const { kind, rest } = dayOf(bus, now.slice(0, 10));
  const next = nextBuses(bus, line, now);
  const closed = line.termOnly && rest ? t('방학이라 {}까지 쉬어요', dotted(rest.to))
    : line[kind].length === 0 ? t('주말과 공휴일에는 다니지 않아요')
    : t('오늘 버스는 모두 지나갔어요');
  return (
    <li className="bus-line">
      <h2>{line.name}</h2>
      <p className="bus-stop"><LineIcon name="map-pin" /><span><b>{line.stop}</b> → {line.to}</span></p>
      {line.estimate && <p className="bus-estimate">{t('지나가는 버스라 예상 시각이에요. 10분쯤 먼저 나가 있어요.')}</p>}
      {next.length === 0 ? <p className="bus-closed">{closed}</p> : (
        <ol className="bus-next">
          {next.map(({ time, number, left }, index) => (
            <li key={time + number}>
              <small>{index === 0 ? t('다음 버스') : t('그다음 버스')}</small>
              <b>{time}</b>
              <span>{[number && t('{}번', number), left === 0 ? t('곧 출발해요') : left < 60 && t('{}분 뒤', left)].filter(Boolean).join(' · ')}</span>
            </li>
          ))}
        </ol>
      )}
      <details>
        <summary>{t('전체 시간표')}</summary>
        {(['weekday', 'weekend'] as const).map((day) => (
          <section key={day}>
            <h3>{t(DAYS[day])}</h3>
            {line[day].length === 0 ? <p>{t('주말과 공휴일에는 다니지 않아요')}</p> : (
              <ul className="bus-times">
                {line[day].map((item) => <li key={item}>{item.slice(0, 5)}{item.length > 5 && <small>{t('{}번', item.slice(6))}</small>}</li>)}
              </ul>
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
  usePage('bus', t('버스 시간 · KNUTIPS'));

  // 지금 탈 수 있는 버스를 위로 올린다
  const waiting = (line: BusLine) => Number(nextBuses(bus, line, now).length > 0);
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
          <ul className="bus-lines">{lines.map((line) => <Line key={direction + line.name} bus={bus} line={line} now={now} />)}</ul>
        </div>
        <p className="caution"><LineIcon name="circle-alert" /><span>{t('시간표 기준이라 실제로는 몇 분 빠르거나 늦을 수 있어요. 설날과 추석에는 더 적게 다녀요.')}</span></p>
        <p className="credit"><Outside href={bus.source}>{t('충주시 버스정보시스템')}</Outside> · {t('{} 확인', dotted(bus.checked))}</p>
      </main>
    </>
  );
}
