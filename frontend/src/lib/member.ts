// 회원: 학교 정보, 관심사, 찜은 서버에 두고, 이 브라우저에는 화면이 바로 읽을 사본을 둔다
import { readStudent, writeStudent } from './chat';
import type { Student } from './chat';
import { t } from './i18n';
import { currentAccount, hasServer, profileKey, readIds, setAccount, writeIds } from './profile';
import type { Account } from './profile';
import { toast } from './toast';

type Nullable<T> = { [Key in keyof T]: T[Key] | null };
type MyInfo = { student: Nullable<Student> | null; interests: string[] | null; savedTips: string[] };

const TIMEOUT = 10_000;
// 앱을 열 때는 오래 기다리지 않고 사본으로 연다
const START_TIMEOUT = 3_000;

class ServerError extends Error {
  readonly status: number;
  constructor(status: number) {
    super(`member ${status}`);
    this.status = status;
  }
}

async function call(method: string, path: string, body?: unknown, timeout = TIMEOUT) {
  const response = await fetch(`/api${path}`, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeout),
  });
  if (!response.ok) throw new ServerError(response.status);
  return response;
}

const isLoggedOut = (error: unknown) => error instanceof ServerError && error.status === 401;

// 찜을 눌렀다가 바로 풀어도 누른 순서대로 저장되게 하나씩 보낸다
let queue: Promise<unknown> = Promise.resolve();
let changes = 0;

function inOrder<T>(job: () => Promise<T>): Promise<T> {
  const next = queue.then(job);
  queue = next.catch(() => {});
  return next;
}

// 이 브라우저에만 있던 것을 서버로 옮겼는지
const movedKey = (sub: string) => `knutips.google.${sub}.moved`;
const studentKey = (sub: string) => `knutips.student.${sub}`;
const copyKeys = (sub: string) => [studentKey(sub), profileKey('interests'), profileKey('savedTips')];

function writeCopy(sub: string, { student, interests, savedTips }: MyInfo) {
  const read = () => copyKeys(sub).map((key) => localStorage.getItem(key)).join('\n');
  const before = read();
  const known = {
    status: student?.status ?? undefined, grade: student?.grade ?? undefined,
    entryYear: student?.entryYear ?? undefined, department: student?.department ?? undefined,
  };
  if (Object.values(known).some((value) => value !== undefined)) writeStudent(known);
  else localStorage.removeItem(studentKey(sub));
  if (interests) writeIds('interests', interests);
  else localStorage.removeItem(profileKey('interests'));
  if (savedTips.length || readIds('savedTips')) writeIds('savedTips', savedTips);
  return read() !== before;
}

// 없어진 꿀팁처럼 서버가 받지 않는 것은 두고 나머지를 옮긴다
const offer = (path: string, body?: unknown) => call('PUT', path, body).catch((error: unknown) => {
  if (!(error instanceof ServerError && [400, 404].includes(error.status))) throw error;
});

// 회원 서버가 생기기 전에 이 브라우저에 저장한 것을 잃지 않게, 서버에 없는 것만 한 번 올린다
async function moveToServer(sub: string, info: MyInfo): Promise<MyInfo> {
  if (localStorage.getItem(movedKey(sub))) return info;
  const student = readStudent();
  const interests = readIds('interests');
  const missing = (readIds('savedTips') ?? []).filter((id) => !info.savedTips.includes(id));
  if (student && !Object.values(info.student ?? {}).some((value) => value !== null)) await offer('/me/student', student);
  if (interests && !info.interests) await offer('/me/interests', interests);
  // 나중에 저장한 것이 앞에 오도록 오래된 것부터 올린다
  for (const id of missing.reverse()) await offer(`/me/saved-tips/${id}`);
  const moved = await (await call('GET', '/me')).json();
  localStorage.setItem(movedKey(sub), '1');
  return moved;
}

export function signIn(account: Account, credential: string) {
  if (!hasServer) {
    setAccount(account);
    return Promise.resolve();
  }
  return inOrder(async () => {
    const info = await (await call('POST', '/login', { credential })).json();
    setAccount(account);
    try {
      writeCopy(account.sub, await moveToServer(account.sub, info));
    } catch (error) {
      console.error(error); // 로그인은 됐다. 옮기지 못한 것은 다음에 열 때 다시 옮긴다
    }
  });
}

// 다른 기기에서 바꾼 것을 받는다. 화면에 보이는 것이 달라졌으면 true
export async function refresh(): Promise<boolean> {
  if (!hasServer || !currentAccount()) return false;
  return inOrder(async () => {
    const account = currentAccount();
    if (!account) return false;
    const before = changes;
    try {
      const info = await moveToServer(account.sub, await (await call('GET', '/me', undefined, START_TIMEOUT)).json());
      // 받는 사이에 고친 것은 뒤이어 보내므로 옛 내용으로 덮어쓰지 않는다
      return changes === before && currentAccount()?.sub === account.sub && writeCopy(account.sub, info);
    } catch (error) {
      if (!isLoggedOut(error)) return false; // 서버에 닿지 못하면 사본을 보여 준다
      setAccount(null);
      return true;
    }
  });
}

function send(method: 'PUT' | 'DELETE', path: string, body?: unknown) {
  if (!hasServer || !currentAccount()) return;
  changes++;
  inOrder(() => call(method, path, body)).catch((error: unknown) => {
    if (isLoggedOut(error)) {
      setAccount(null);
      toast(t('로그인이 끝났어요. 다시 로그인해 주세요'));
    } else toast(t('계정에 저장하지 못했어요. 인터넷을 확인하고 다시 해 주세요'));
  });
}

export function saveStudent(student: Student) {
  writeStudent(student);
  send('PUT', '/me/student', student);
}

export function saveInterests(ids: string[]) {
  writeIds('interests', ids);
  send('PUT', '/me/interests', ids);
}

export const sendSavedTip = (id: string, saved: boolean) => send(saved ? 'PUT' : 'DELETE', `/me/saved-tips/${id}`);

// 서버에서 로그아웃하지 못하면 계정이 열려 있는 것이라, 화면에서도 로그아웃하지 않는다
export async function signOut() {
  const { sub } = currentAccount()!;
  if (hasServer) await inOrder(() => call('DELETE', '/login'));
  // 서버에 옮긴 것은 함께 쓰는 컴퓨터에 남기지 않는다
  if (localStorage.getItem(movedKey(sub))) [...copyKeys(sub), movedKey(sub)].forEach((key) => localStorage.removeItem(key));
  window.google?.accounts.id.disableAutoSelect();
  setAccount(null);
}

export const leaveServer = async () => { if (hasServer) await inOrder(() => call('DELETE', '/me')); };
