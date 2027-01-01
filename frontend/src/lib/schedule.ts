// 홈의 다가오는 일정: 앱에 든 일정(schedule.json)의 학사일정을 서버가 날마다 모은 것으로 바꾼다
import { load } from './data';
import type { ScheduleEvent } from './data';
import { t } from './i18n';
import { hasServer } from './profile';

type ServerEvent = { name: string; startsOn: string; endsOn: string };

export const CALENDAR = 'https://www.ut.ac.kr/prog/schedule/kor/sub05_01/1/scheduleList.do';
// 홈은 다른 내용이 더 많다. 서버가 느리면 기다리지 않고 앱에 든 일정으로 연다
const TIMEOUT = 1500;
// 학생이 챙길 일이 아닌 것과 공휴일
const HIDDEN = /수업일수|성적입력|시무식|종무식|휴일|연휴|신정|삼일절|노동절|근로자|어린이날|부처님|현충일|제헌절|광복절|개천절|한글날|성탄절/;
// 학교가 쓰는 긴 이름을 짧게 바꾼다. 여기에 없으면 학교의 이름을 그대로 쓴다
const shortName = (name: string) => {
  if (name.includes('개강')) return t('개강');
  if (name.includes('등록기간')) return t('등록금 내기');
  if (name.includes('중간고사')) return t('중간고사');
  if (name.includes('기말고사')) return t('기말고사');
  if (name.includes('보강기간')) return t('보강 기간');
  if (name.includes('하계방학')) return t('여름방학');
  if (name.includes('동계방학')) return t('겨울방학');
  if (name.includes('학위수여식')) return t('학위수여식');
  if (name.includes('개교기념일')) return t('개교기념일');
  return name;
};

// 서버가 잠깐 답하지 않으면 전에 받은 일정을 쓴다
let received: ServerEvent[] | undefined;

async function readServer(): Promise<ServerEvent[]> {
  try {
    const response = await fetch('/api/schedule', { signal: AbortSignal.timeout(TIMEOUT) });
    if (!response.ok) throw new Error(`schedule ${response.status}`);
    received = await response.json() as ServerEvent[];
    return received;
  } catch (error) {
    if (received) return received;
    throw error;
  }
}

export async function loadSchedule(): Promise<ScheduleEvent[]> {
  const [events, found] = await Promise.all([load('schedule'), hasServer ? readServer().catch(() => []) : []]);
  if (!found.length) return events;
  const school = found.filter(({ name }) => !HIDDEN.test(name))
    .map(({ name, startsOn, endsOn }) => ({ name: shortName(name), date: startsOn, until: endsOn, source: CALENDAR }));
  return [...events.filter(({ source }) => source !== CALENDAR), ...school].sort((a, b) => a.date.localeCompare(b.date));
}
