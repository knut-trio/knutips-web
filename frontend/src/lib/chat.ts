// 챗봇: 백엔드(/api/chat)에 묻고, 이 탭에서 나눈 대화와 학생 정보를 기억한다.
import { useSyncExternalStore } from 'react';
import { currentAccount } from './profile';

// 앱에 백엔드가 없으면 메뉴를 '준비 중'으로 둔다. 배포할 때 VITE_CHAT=off 로 정한다.
export const chatReady = import.meta.env.VITE_CHAT !== 'off';

export const MAX_QUESTION = 200;
const TIMEOUT = 180_000;

export type Student = { status?: string; grade?: number; department?: string };
export type Source = { type: 'TIP' | 'NOTICE'; id: string; title: string; url: string | null; deadline: string | null; targetUnknown: boolean };
export type Answer = { status: 'ANSWERED' | 'LINKS_ONLY' | 'NOT_FOUND'; answer: string; sources: Source[] };
// answer 가 없으면 기다리는 중이다
export type Turn = { id: number; question: string; answer?: Answer | 'failed' };

const owner = () => currentAccount()?.sub ?? 'guest';

// 학교 공용 컴퓨터에 남지 않게 탭을 닫으면 지워지는 곳에 둔다. null 이면 아직 묻지 않은 것이다.
const studentKey = () => `knutips.student.${owner()}`;

export function readStudent(): Student | null {
  try {
    return JSON.parse(sessionStorage.getItem(studentKey()) ?? 'null');
  } catch {
    return null;
  }
}

export const writeStudent = (student: Student) => sessionStorage.setItem(studentKey(), JSON.stringify(student));

// 다른 화면에 다녀와도 남도록 화면 밖에 둔다. 새로고침하면 사라진다.
let turns: Turn[] = [];
let turnsOwner = owner();
let lastId = 0;
const listeners = new Set<() => void>();

function change(next: Turn[]) {
  turns = next;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

function snapshot() {
  // 계정이 바뀌면 앞사람의 대화를 보여 주지 않는다
  if (turnsOwner !== owner()) {
    turnsOwner = owner();
    turns = [];
  }
  return turns;
}

export const useTurns = () => useSyncExternalStore(subscribe, snapshot);

// 묻지 않아도 보여 줄 공지. 마감이 남았고 이 학생에게 해당하는 것만 온다.
export async function readPicks(student: Student | null): Promise<Source[]> {
  if (!chatReady) return [];
  const response = await fetch('/api/picks', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(student ?? {}),
  });
  if (!response.ok) throw new Error(`picks ${response.status}`);
  return response.json();
}

export async function ask(question: string, retry?: number) {
  const id = retry ?? ++lastId;
  change([...snapshot().filter((turn) => turn.id !== id), { id, question }]);
  let answer: Turn['answer'];
  try {
    if (!chatReady) throw new Error('chat off');
    const response = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question, ...readStudent() }),
      signal: AbortSignal.timeout(TIMEOUT),
    });
    if (!response.ok) throw new Error(`chat ${response.status}`);
    answer = await response.json();
  } catch {
    answer = 'failed';
  }
  change(turns.map((turn) => turn.id === id ? { ...turn, answer } : turn));
}
