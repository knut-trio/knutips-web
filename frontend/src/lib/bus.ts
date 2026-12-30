// 버스 시간 계산과 실시간 도착 읽기. 시각은 "08:42", 여러 번호를 묶은 줄은 "07:27 151"(시각 번호)로 적혀 있다.
import type { Bus, BusLine } from './data';

// 서버(/api/bus/arrivals)가 알려 준, 정류장으로 오고 있는 버스. time 은 도착할 한국 시각이다
export type Arrival = { stopId: string; routeId: string; number: string; stops: number; time: string };

// 기기의 시간대와 상관없이 한국 시각을 쓴다: 2026-12-30T16:07
export const koreaNow = (after = 0) => new Date(Date.now() + after * 1000 + 9 * 60 * 60 * 1000).toISOString().slice(0, 16);

const TIMEOUT = 20_000;

export async function readArrivals(): Promise<Arrival[]> {
  const response = await fetch('/api/bus/arrivals', { signal: AbortSignal.timeout(TIMEOUT) });
  if (!response.ok) throw new Error(`bus ${response.status}`);
  const arrivals: (Omit<Arrival, 'time'> & { seconds: number })[] = await response.json();
  return arrivals.map(({ seconds, ...arrival }) => ({ ...arrival, time: koreaNow(seconds).slice(11) }));
}

export function dayOf(bus: Bus, date: string) {
  const day = new Date(date).getUTCDay();
  const kind = day === 0 || day === 6 || bus.holidays.includes(date) ? 'weekend' as const : 'weekday' as const;
  return { kind, rest: bus.breaks.find(({ from, to }) => from <= date && date <= to) };
}

const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

// 실시간 버스와 시간표의 버스를 같은 것으로 볼 시각 차이(분)
const SAME_BUS = 25;

// 지금(now)부터 탈 수 있는 버스 2대. 오고 있는 버스는 실시간 시각(stops 가 있다)으로, 나머지는 시간표로 보여 준다.
// item 은 시간표에 적힌 그 버스다. 시간표에 없는 버스가 오면 비어 있다
export function nextBuses(bus: Bus, line: BusLine, now: string, arrivals: Arrival[] = []) {
  const { kind, rest } = dayOf(bus, now.slice(0, 10));
  if (line.termOnly && rest || line[kind].length === 0) return [];
  const time = now.slice(11);
  const live = arrivals.filter(({ stopId, routeId }) => stopId === line.stopId && line.routes.includes(routeId))
    .toSorted((a, b) => a.time.localeCompare(b.time));
  // 오고 있는 버스가 시간표에 한 번 더 나오지 않게, 번호가 같고 시각이 가장 가까운 것을 하나씩 뺀다
  const planned = [...line[kind]];
  const coming = live.map((arrival) => {
    const gap = (item: string) => Math.abs(minutes(item) - minutes(arrival.time));
    const [same] = planned.filter((item) => (item.length === 5 || item.slice(6) === arrival.number) && gap(item) <= SAME_BUS)
      .toSorted((a, b) => gap(a) - gap(b));
    if (same) planned.splice(planned.indexOf(same), 1);
    return { time: arrival.time, number: line.estimate ? arrival.number : '', stops: arrival.stops, item: same };
  });
  return [
    ...coming,
    ...planned.map((item) => ({ time: item.slice(0, 5), number: item.slice(6), stops: undefined, item })),
  ].filter((next) => next.time >= time).toSorted((a, b) => a.time.localeCompare(b.time)).slice(0, 2)
    .map((next) => ({ ...next, left: minutes(next.time) - minutes(time) }));
}
