// 마을 우체통: 꼭 읽어야 하는 중요 공지와, 게시판에서 모은 학교 공지
import { load } from './data';
import { loadNotices } from './notices';
import { readIds, writeIds } from './profile';
import { sendData } from './server';

// board: 학교 공지의 게시판 이름. 중요 공지에는 없다
export type Letter = { url: string; title: string; board?: string; date?: string };

// 끝나는 날이 있는 홈 배너가 중요 공지다. 끝나는 날이 지나면 우체통에서도 빠진다
export async function loadImportant(): Promise<Letter[]> {
  const today = new Date().toLocaleDateString('sv'); // 2027-01-07 모양
  const banners = await load('banners');
  return banners.filter(({ until }) => until && until >= today).map(({ url, title }) => ({ url, title: title.replace('\n', ' ') }));
}

export async function loadSchoolMail(): Promise<Letter[]> {
  const { boards } = await loadNotices();
  return boards.flatMap(({ name, label = name, items }) => items.map((item) => ({ ...item, board: label })))
    .sort((a, b) => b.date.localeCompare(a.date));
}

export const readMail = () => readIds('readMail') ?? [];

export function markRead(url: string) {
  const next = [...new Set([...readMail(), url])];
  writeIds('readMail', next);
  sendData('readMail', next);
  return next;
}
