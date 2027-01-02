// 홈의 학교 공지: 앱에 든 공지(notices.json)에 서버가 모은 새 공지를 합친다
import { chatReady } from './chat';
import { load } from './data';
import type { Notices } from './data';
import { t } from './i18n';

type ServerNotice = { title: string; postedOn: string; url: string };

// 앱에 든 공지에 합칠 서버의 게시판
const BOARDS: Record<string, string> = { 학사: 'ACADEMIC', 장학: 'SCHOLARSHIP', 일반: 'GENERAL', 채용: 'RECRUIT' };
// 앱에 든 공지가 없어서 서버가 모았을 때만 탭이 생긴다
const SERVER_BOARDS = [
  { name: '행사', code: 'EVENT', url: 'https://www.ut.ac.kr/cop/bbs/BBSMSTR_000000000061/selectBoardList.do' },
  { name: '기숙사', code: 'DORMITORY', url: 'https://www.ut.ac.kr/cop/bbs/BBSMSTR_000000000141/selectBoardList.do' },
] as const;
const MAX_ITEMS = 5;
// 홈은 다른 내용이 더 많다. 서버가 느리면 기다리지 않고 앱에 든 공지로 연다
const TIMEOUT = 1500;

// 서버가 잠깐 답하지 않으면 전에 받은 공지를 쓴다
const received = new Map<string, ServerNotice[]>();

async function readServer(board: string): Promise<ServerNotice[]> {
  try {
    const response = await fetch(`/api/notices?board=${board}`, { signal: AbortSignal.timeout(TIMEOUT) });
    if (!response.ok) throw new Error(`notices ${response.status}`);
    const found: ServerNotice[] = await response.json();
    received.set(board, found);
    return found;
  } catch (error) {
    const before = received.get(board);
    if (before) return before;
    throw error;
  }
}

export async function loadNotices(): Promise<Notices> {
  if (!chatReady) return load('notices');
  // 앱에 든 공지를 기다리지 않고 서버에도 함께 묻는다
  const server = Object.fromEntries(Object.values(BOARDS).map((code) => [code, readServer(code).catch(() => [])]));
  const fromServer = Promise.all(SERVER_BOARDS.map(async ({ name, code, url }) => {
    const found = await readServer(code).catch(() => []);
    return { name, label: t(name), url, live: true, items: found.slice(0, MAX_ITEMS).map(({ title, postedOn, url }) => ({ title, date: postedOn, url })) };
  }));
  const notices = await load('notices');
  const fromApp = Promise.all(notices.boards.map(async (board) => {
    const code = BOARDS[board.name];
    const found = code ? await server[code] : [];
    if (!found.length) return board;
    // 같은 공지는 번역이 있는 앱의 것을 쓴다
    const known = new Set(board.items.map(({ url }) => url));
    const added = found.filter(({ url }) => !known.has(url)).map(({ title, postedOn, url }) => ({ title, date: postedOn, url }));
    const items = [...board.items, ...added].sort((a, b) => b.date.localeCompare(a.date)).slice(0, MAX_ITEMS);
    return { ...board, items, live: true };
  }));
  return { ...notices, boards: [...await fromApp, ...(await fromServer).filter(({ items }) => items.length)] };
}
