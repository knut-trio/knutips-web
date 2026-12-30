// 버스 시간 계산. 시각은 "08:42", 여러 번호를 묶은 줄은 "07:27 151"(시각 번호)로 적혀 있다.
import type { Bus, BusLine } from './data';

// 기기의 시간대와 상관없이 한국 시각을 쓴다: 2026-12-30T16:07
export const koreaNow = () => new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 16);

export function dayOf(bus: Bus, date: string) {
  const day = new Date(date).getUTCDay();
  const kind = day === 0 || day === 6 || bus.holidays.includes(date) ? 'weekend' as const : 'weekday' as const;
  return { kind, rest: bus.breaks.find(({ from, to }) => from <= date && date <= to) };
}

const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

// 지금(now)부터 탈 수 있는 버스 2대
export function nextBuses(bus: Bus, line: BusLine, now: string) {
  const { kind, rest } = dayOf(bus, now.slice(0, 10));
  if (line.termOnly && rest) return [];
  const time = now.slice(11);
  return line[kind].filter((item) => item.slice(0, 5) >= time).slice(0, 2).map((item) => ({
    time: item.slice(0, 5), number: item.slice(6), left: minutes(item) - minutes(time),
  }));
}
