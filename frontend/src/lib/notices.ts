// 홈의 학교 공지: 앱에 든 공지(notices.json)에 서버가 모은 새 공지를 합친다
import { chatReady } from './chat';
import { load } from './data';
import type { Notices } from './data';

type ServerNotice = { title: string; postedOn: string; url: string };

// 서버가 모으는 게시판. 채용은 모으지 않아서 앱에 든 것만 보여 준다
const BOARDS: Record<string, string> = { 학사: 'ACADEMIC', 장학: 'SCHOLARSHIP', 일반: 'GENERAL' };
const MAX_ITEMS = 5;
// 홈은 다른 내용이 더 많다. 서버가 느리면 기다리지 않고 앱에 든 공지로 연다
const TIMEOUT = 1500;

async function readServer(board: string): Promise<ServerNotice[]> {
  const response = await fetch(`/api/notices?board=${board}`, { signal: AbortSignal.timeout(TIMEOUT) });
  if (!response.ok) throw new Error(`notices ${response.status}`);
  return response.json();
}

export async function loadNotices(): Promise<Notices> {
  const notices = await load('notices');
  if (!chatReady) return notices;
  const boards = await Promise.all(notices.boards.map(async (board) => {
    const code = BOARDS[board.name];
    const found = code ? await readServer(code).catch(() => []) : [];
    if (!found.length) return board;
    // 같은 공지는 번역이 있는 앱의 것을 쓴다
    const known = new Set(board.items.map(({ url }) => url));
    const added = found.filter(({ url }) => !known.has(url)).map(({ title, postedOn, url }) => ({ title, date: postedOn, url }));
    const items = [...board.items, ...added].sort((a, b) => b.date.localeCompare(a.date)).slice(0, MAX_ITEMS);
    return { ...board, items, live: true };
  }));
  return { ...notices, boards };
}
