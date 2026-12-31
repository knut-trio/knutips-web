// 회원 서버에 보내기. 바꾼 순서대로 하나씩 보낸다
import { t } from './i18n';
import { currentAccount, hasServer, setAccount } from './profile';
import { toast } from './toast';

const TIMEOUT = 10_000;
// 창을 닫아도 끝까지 보낼 수 있는 크기. 브라우저가 64KB 까지만 받아 준다
const MAX_KEEPALIVE = 20_000;

export class ServerError extends Error {
  readonly status: number;
  constructor(status: number) {
    super(`member ${status}`);
    this.status = status;
  }
}

export const isLoggedOut = (error: unknown) => error instanceof ServerError && error.status === 401;

export async function call(method: string, path: string, body?: unknown, timeout = TIMEOUT) {
  const text = body === undefined ? undefined : JSON.stringify(body);
  const response = await fetch(`/api${path}`, {
    method,
    headers: text === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: text,
    keepalive: (text?.length ?? 0) < MAX_KEEPALIVE,
    signal: AbortSignal.timeout(timeout),
  });
  if (!response.ok) throw new ServerError(response.status);
  return response;
}

// 찜을 눌렀다가 바로 풀어도 누른 순서대로 저장되게 하나씩 보낸다
let queue: Promise<unknown> = Promise.resolve();
let changes = 0;

export const changeCount = () => changes;

export function inOrder<T>(job: () => Promise<T>): Promise<T> {
  const next = queue.then(job);
  queue = next.catch(() => {});
  return next;
}

function push(job: () => Promise<unknown>) {
  inOrder(job).catch((error: unknown) => {
    if (isLoggedOut(error)) {
      setAccount(null);
      toast(t('로그인이 끝났어요. 다시 로그인해 주세요'));
    } else toast(t('계정에 저장하지 못했어요. 인터넷을 확인하고 다시 해 주세요'));
  });
}

export function send(method: 'PUT' | 'DELETE', path: string, body?: unknown) {
  if (!hasServer || !currentAccount()) return;
  changes++;
  push(() => call(method, path, body));
}

// 사과마을, 대화처럼 통째로 맡기는 내용. 보내기 전에 또 바뀌면 마지막 것만 보낸다. null 이면 지운다
const waiting = new Map<string, unknown>();

export function sendData(name: string, value: unknown) {
  if (!hasServer || !currentAccount()) return;
  changes++;
  const queued = waiting.has(name);
  waiting.set(name, value);
  if (queued) return;
  push(() => {
    const latest = waiting.get(name);
    waiting.delete(name);
    return latest === null ? call('DELETE', `/me/data/${name}`) : call('PUT', `/me/data/${name}`, latest);
  });
}
