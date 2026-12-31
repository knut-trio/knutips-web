// 챗봇: 백엔드(/api/chat)에 묻고, 나눈 대화와 학생 정보를 기억한다.
import { useSyncExternalStore } from 'react';
import { currentAccount, hasServer, readIds } from './profile';
import { sendData } from './server';

// 앱에 백엔드가 없으면 메뉴를 '준비 중'으로 둔다. 배포할 때 VITE_CHAT=off 로 정한다.
export const chatReady = hasServer;

export const MAX_QUESTION = 200;
const TIMEOUT = 180_000;

export type Student = { status?: string; grade?: number; department?: string; entryYear?: number };
export type Source = { type: 'TIP' | 'NOTICE'; id: string; title: string; url: string | null; postedOn?: string | null; deadline: string | null; targetUnknown: boolean };
// NOTICES 는 올라온 날로 고른 공지, TALK 는 인사 같은 일상 대화다
export type Answer = { status: 'ANSWERED' | 'LINKS_ONLY' | 'NOT_FOUND' | 'NOTICES' | 'TALK'; answer: string; sources: Source[] };
// 서버가 정한 질문 횟수를 넘었다. value 는 MINUTE 이면 기다릴 초, DAY 이면 하루에 물을 수 있는 횟수다
export type Blocked = { limit: 'MINUTE' | 'DAY' | 'BUSY'; value: number };
// answer 가 없으면 기다리는 중이거나, 기다리다가 화면이 닫힌 것이다
export type Turn = { id: number; question: string; answer?: Answer | Blocked | 'failed' };

// 질문 횟수를 셀 때 기기를 구분하는 이름. 아무 뜻 없는 글자라 누구인지는 알 수 없다
function deviceId() {
  const key = 'knutips.device';
  let id = localStorage.getItem(key);
  if (!id) {
    id = Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, '0')).join('');
    localStorage.setItem(key, id);
  }
  return id;
}

const owner = () => currentAccount()?.sub ?? 'guest';

// 로그인하면 다음에도 쓰게 계정별로 이 브라우저에 두고, 로그인하지 않으면 탭을 닫을 때 지워지는 곳에 둔다.
const studentStore = () => currentAccount() ? localStorage : sessionStorage;
const studentKey = () => `knutips.student.${owner()}`;

export function readStudent(): Student | null {
  try {
    return JSON.parse(studentStore().getItem(studentKey()) ?? 'null');
  } catch {
    return null;
  }
}

export const writeStudent = (student: Student) => studentStore().setItem(studentKey(), JSON.stringify(student));

// 대화 하나. at 은 마지막으로 물은 시각이다. id 가 AGENT 인 대화는 하나뿐이고 지우지 않는다.
// unread 는 다른 대화를 보는 사이에 답이 와서 아직 못 본 것이다.
export type Chat = { id: string; at: number; turns: Turn[]; unread?: boolean };
export type Step = 'SEARCH' | 'WRITE' | 'CHECK';
export const AGENT = 'agent';
const MAX_CHATS = 30;
const MAX_TURNS = 50;

// 로그인하면 대화를 계정에도 저장하고, 아니면 이 기기에만 둔다. 지금 보던 대화는 탭마다 다르다.
export const chatsKey = (of: string) => `knutips.chats.${of}`;
const currentKey = (of: string) => `knutips.chat.${of}`;

// left 는 오늘 더 물을 수 있는 횟수다. 답을 받아야 알 수 있다
type State = { owner: string; chats: Chat[]; current: string | null; pending: { turn: number; step: Step } | null; left?: number };

export function readChats(of: string): Chat[] {
  try {
    const chats = JSON.parse(localStorage.getItem(chatsKey(of)) ?? '[]');
    return Array.isArray(chats) ? chats : [];
  } catch {
    return [];
  }
}

function start(): State {
  const of = owner();
  return { owner: of, chats: readChats(of), current: sessionStorage.getItem(currentKey(of)), pending: null };
}

let state = start();
const listeners = new Set<() => void>();

function change(next: Partial<State>) {
  state = { ...state, ...next };
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

function snapshot() {
  // 계정이 바뀌면 앞사람의 대화를 보여 주지 않는다
  if (state.owner !== owner()) state = start();
  return state;
}

// 다른 탭에서 바꾼 대화도 보여 준다
window.addEventListener('storage', ({ key }) => {
  if (key === chatsKey(state.owner)) change({ chats: readChats(state.owner) });
});

// 다른 탭의 대화를 덮어쓰지 않게, 저장된 것을 다시 읽어서 고친다
function saveChats(edit: (chats: Chat[]) => Chat[]) {
  const before = readChats(state.owner);
  const chats = edit(before);
  try {
    localStorage.setItem(chatsKey(state.owner), JSON.stringify(chats));
  } catch { /* 저장할 자리가 없으면 이 화면에서만 보여 준다 */ }
  change({ chats });
  for (const chat of chats) if (JSON.stringify(chat) !== JSON.stringify(before.find(({ id }) => id === chat.id))) sendData(`chat.${chat.id}`, chat);
  for (const { id } of before) if (!chats.some((chat) => chat.id === id)) sendData(`chat.${id}`, null);
}

// 다른 기기에서 나눈 대화를 받았을 때 다시 읽는다. 답을 기다리는 중이면 계속 기다린다
export function reloadChats() {
  if (state.owner === owner()) change({ chats: readChats(state.owner) });
}

// 두 기기에 따로 있던 같은 대화를 물은 순서대로 합친다
export function mergeTurns(mine: Chat, other?: Chat): Chat {
  if (!other) return mine;
  const turns = [...mine.turns, ...other.turns.filter(({ id }) => !mine.turns.some((turn) => turn.id === id))].sort((a, b) => a.id - b.id);
  return { ...mine, at: Math.max(mine.at, other.at), turns: turns.slice(-MAX_TURNS) };
}

// 계정을 지웠을 때 화면에 남은 대화도 버린다
export const resetChats = () => change(start());

export const useChats = () => useSyncExternalStore(subscribe, snapshot);

// null 이면 새 대화다. 물어봐야 목록에 생긴다.
export function openChat(id: string | null) {
  if (id) sessionStorage.setItem(currentKey(owner()), id);
  else sessionStorage.removeItem(currentKey(owner()));
  change({ current: id });
  if (state.chats.some((chat) => chat.id === id && chat.unread)) saveChats((chats) => chats.map((chat) => chat.id === id ? { ...chat, unread: undefined } : chat));
}

export function deleteChat(id: string) {
  saveChats((chats) => chats.filter((chat) => chat.id !== id));
  if (id === state.current && id !== AGENT) openChat(null);
}

// 공지를 모으는 학과 이름
export async function readDepartments(): Promise<string[]> {
  const response = await fetch('/api/notices/departments');
  if (!response.ok) throw new Error(`departments ${response.status}`);
  return response.json();
}

// 묻지 않아도 보여 줄 공지. 마감이 남았고 이 학생에게 해당하는 것만 온다.
export async function readPicks(student: Student | null): Promise<Source[]> {
  if (!chatReady) return [];
  const response = await fetch('/api/picks', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...student, interests: readIds('interests') ?? undefined }),
  });
  if (!response.ok) throw new Error(`picks ${response.status}`);
  return response.json();
}

// 누티를 열어서 이미 본 추천 공지. 새로 생긴 것만 세어 목록에 숫자로 알려 준다
export const seenKey = () => `knutips.seenPicks.${owner()}`;

export function readSeenPicks(): string[] {
  try {
    const ids = JSON.parse(localStorage.getItem(seenKey()) ?? '[]');
    return Array.isArray(ids) ? ids : [];
  } catch {
    return [];
  }
}

export function writeSeenPicks(ids: string[]) {
  if (JSON.stringify(ids) === localStorage.getItem(seenKey())) return;
  localStorage.setItem(seenKey(), JSON.stringify(ids));
  sendData('seenPicks', ids);
}

// 서버가 한 줄에 하나씩 보내는 과정을 읽다가 답이 나오면 돌려준다
async function readAnswer(response: Response, onStep: (step: Step) => void): Promise<{ answer: Answer; left: number }> {
  const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader();
  let rest = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) throw new Error('chat ended without answer');
    const lines = (rest + value).split('\n');
    rest = lines.pop()!;
    for (const line of lines) {
      const { step, answer, left } = JSON.parse(line);
      if (answer) return { answer, left };
      onStep(step);
    }
  }
}

export async function ask(question: string, retry?: number) {
  const { owner: asker, current } = snapshot();
  const turn = retry ?? Date.now();
  const id = current ?? String(turn);
  const putTurn = (next: Turn, unread?: boolean) => saveChats((chats) => {
    const turns = chats.find((chat) => chat.id === id)?.turns.filter((item) => item.id !== turn) ?? [];
    const others = chats.filter((chat) => chat.id !== id);
    const agent = others.filter((chat) => chat.id === AGENT);
    const chat = { id, at: Date.now(), turns: [...turns, next].slice(-MAX_TURNS), unread };
    return [chat, ...agent, ...others.filter((other) => other.id !== AGENT)].slice(0, MAX_CHATS);
  });

  // "그거 언제까지야?"처럼 이어서 물으면 서버가 바로 앞 질문을 보고 뜻을 안다
  const previous = state.chats.find((chat) => chat.id === id)?.turns.filter((item) => item.id !== turn).at(-1)?.question;
  putTurn({ id: turn, question });
  openChat(id);
  change({ pending: { turn, step: 'SEARCH' } });
  const isMine = () => state.owner === asker && state.pending?.turn === turn;
  let answer: Turn['answer'];
  let left = state.left;
  try {
    if (!chatReady) throw new Error('chat off');
    const response = await fetch('/api/chat/stream', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Device-Id': deviceId() },
      body: JSON.stringify({ question, ...readStudent(), interests: readIds('interests') ?? undefined, previous }),
      signal: AbortSignal.timeout(TIMEOUT),
    });
    if (response.status === 429) {
      const blocked: Blocked = await response.json();
      if (blocked.limit === 'DAY') left = undefined;
      answer = blocked;
    } else if (!response.ok) throw new Error(`chat ${response.status}`);
    else ({ answer, left } = await readAnswer(response, (step) => { if (isMine()) change({ pending: { turn, step } }); }));
  } catch {
    answer = 'failed';
  }
  // 그사이 계정이 바뀌었거나 대화를 지웠으면 버린다
  if (!isMine()) return;
  change({ pending: null, left });
  if (state.chats.some((chat) => chat.id === id)) putTurn({ id: turn, question, answer }, state.current !== id);
}
