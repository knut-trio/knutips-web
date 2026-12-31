// 회원: 내 정보, 찜, 챗봇 대화, 사과마을은 서버에 두고, 이 브라우저에는 화면이 바로 읽을 사본을 둔다
import { chatsKey, mergeTurns, readChats, readSeenPicks, readStudent, reloadChats, seenKey, writeStudent } from './chat';
import type { Chat, Student } from './chat';
import { currentAccount, hasServer, profileKey, readIds, setAccount, writeIds } from './profile';
import type { Account } from './profile';
import { ServerError, call, changeCount, inOrder, isLoggedOut, send } from './server';
import { readVillage, villageWorth } from './village';

type Nullable<T> = { [Key in keyof T]: T[Key] | null };
// data: 서버가 맡아 두기만 하는 내용. village, readMail, seenPicks, chat.대화번호
type MyInfo = { student: Nullable<Student> | null; interests: string[] | null; savedTips: string[]; data: Record<string, unknown> };

// 앱을 열 때는 오래 기다리지 않고 사본으로 연다
const START_TIMEOUT = 3_000;
const CHAT = 'chat.';

// 이 브라우저에만 있던 것을 서버로 옮겼는지. 옮길 것이 늘면 숫자를 올려 다시 옮긴다
const MOVED = '2';
const movedKey = (sub: string) => `knutips.google.${sub}.moved`;
const studentKey = (sub: string) => `knutips.student.${sub}`;
// 대화는 챗봇 화면이 스스로 새로 그린다
const copyKeys = (sub: string) => [studentKey(sub), profileKey('interests'), profileKey('savedTips'), profileKey('village'), profileKey('readMail'), seenKey()];

const writeOrRemove = (key: string, value: unknown) => {
  if (value === undefined) localStorage.removeItem(key);
  else localStorage.setItem(key, JSON.stringify(value));
};

function writeCopy(sub: string, { student, interests, savedTips, data }: MyInfo) {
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
  writeOrRemove(profileKey('village'), data.village);
  writeOrRemove(profileKey('readMail'), data.readMail);
  writeOrRemove(seenKey(), data.seenPicks);
  const chats = Object.entries(data).flatMap(([name, value]) => name.startsWith(CHAT) ? [value as Chat] : []).sort((a, b) => b.at - a.at);
  writeOrRemove(chatsKey(sub), chats.length ? chats : undefined);
  reloadChats();
  return read() !== before;
}

// 없어진 꿀팁처럼 서버가 받지 않는 것은 두고 나머지를 옮긴다
const offer = (path: string, body?: unknown) => call('PUT', path, body).catch((error: unknown) => {
  if (!(error instanceof ServerError && [400, 404].includes(error.status))) throw error;
});

// 회원 서버가 생기기 전에 이 브라우저에 저장한 것을 잃지 않게, 서버에 없는 것만 한 번 올린다
async function moveToServer(sub: string, info: MyInfo): Promise<MyInfo> {
  if (localStorage.getItem(movedKey(sub)) === MOVED) return info;
  const student = readStudent();
  const interests = readIds('interests');
  const missing = (readIds('savedTips') ?? []).filter((id) => !info.savedTips.includes(id));
  if (student && !Object.values(info.student ?? {}).some((value) => value !== null)) await offer('/me/student', student);
  if (interests && !info.interests) await offer('/me/interests', interests);
  // 나중에 저장한 것이 앞에 오도록 오래된 것부터 올린다
  for (const id of missing.reverse()) await offer(`/me/saved-tips/${id}`);
  const union = (ids: unknown, mine: string[]) => [...new Set([...ids as string[] ?? [], ...mine])];
  const read = readIds('readMail');
  if (read) await offer('/me/data/readMail', union(info.data.readMail, read));
  const seen = readSeenPicks();
  if (seen.length) await offer('/me/data/seenPicks', union(info.data.seenPicks, seen));
  // 두 기기에서 따로 가꾼 마을은 합칠 수 없어서 사과를 더 많이 모은 쪽을 남긴다
  if (localStorage.getItem(profileKey('village')) && (!info.data.village || villageWorth(readVillage()) > villageWorth(readVillage(new Date(), info.data.village)))) await offer('/me/data/village', readVillage());
  for (const chat of readChats(sub)) await offer(`/me/data/${CHAT}${chat.id}`, mergeTurns(chat, info.data[CHAT + chat.id] as Chat | undefined));
  const moved = await (await call('GET', '/me')).json();
  localStorage.setItem(movedKey(sub), MOVED);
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
    const before = changeCount();
    try {
      const info = await moveToServer(account.sub, await (await call('GET', '/me', undefined, START_TIMEOUT)).json());
      // 받는 사이에 고친 것은 뒤이어 보내므로 옛 내용으로 덮어쓰지 않는다
      return changeCount() === before && currentAccount()?.sub === account.sub && writeCopy(account.sub, info);
    } catch (error) {
      if (!isLoggedOut(error)) return false; // 서버에 닿지 못하면 사본을 보여 준다
      setAccount(null);
      return true;
    }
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

// 서버에서 로그아웃하지 못하면 계정이 열려 있는 것이라, 화면에서도 로그아웃하지 않는다
export async function signOut() {
  const { sub } = currentAccount()!;
  if (hasServer) await inOrder(() => call('DELETE', '/login'));
  // 서버에 옮긴 것은 함께 쓰는 컴퓨터에 남기지 않는다
  if (localStorage.getItem(movedKey(sub))) [...copyKeys(sub), chatsKey(sub), movedKey(sub)].forEach((key) => localStorage.removeItem(key));
  window.google?.accounts.id.disableAutoSelect();
  setAccount(null);
}

export const leaveServer = async () => { if (hasServer) await inOrder(() => call('DELETE', '/me')); };
