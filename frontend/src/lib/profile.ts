// 화면에 표시할 프로필만 둔다. 서버 인증용 자격 증명은 화면 코드가 읽지 못하는 쿠키에 있다.
export type Account = { sub: string; name: string; picture?: string };
const sessionKey = 'knutips.profile';
const guestKey = 'knutips.guest';

// 앱에 백엔드가 없으면 회원 정보도 이 브라우저에만 둔다. 배포할 때 VITE_CHAT=off 로 정한다.
// 시험은 이 파일을 Vite 없이 읽어서 env 가 없을 수 있다
export const hasServer = import.meta.env?.VITE_CHAT !== 'off';
// 서버가 있으면 로그인이 30일 이어지고, 없으면 탭을 닫을 때 끝난다
const accountStore = () => hasServer ? localStorage : sessionStorage;

export function needsLogin() {
  return !currentAccount() && !sessionStorage.getItem(guestKey);
}

export function browseAsGuest() {
  sessionStorage.setItem(guestKey, '1');
}

export function currentAccount(): Account | null {
  const raw = accountStore().getItem(sessionKey);
  if (!raw) return null;
  try {
    const account = JSON.parse(raw);
    if (typeof account?.sub === 'string' && account.sub && typeof account.name === 'string') return account;
  } catch { /* 이전에 저장한 값이 깨졌으면 비회원으로 연다. */ }
  return null;
}

export function setAccount(account: Account | null) {
  sessionStorage.removeItem(guestKey);
  if (account) accountStore().setItem(sessionKey, JSON.stringify(account));
  else accountStore().removeItem(sessionKey);
}

// 비회원의 기존 savedTips는 그대로 둔다. 공용 기기에서 다른 계정으로 옮기지 않는다.
export function profileKey(field: 'savedTips' | 'interests' | 'village' | 'readMail') {
  const account = currentAccount();
  if (account) return `knutips.google.${account.sub}.${field}`;
  return field === 'savedTips' ? field : `knutips.guest.${field}`;
}

export function readIds(field: 'savedTips' | 'interests' | 'readMail'): string[] | null {
  const raw = localStorage.getItem(profileKey(field));
  if (!raw) return null;
  try {
    const values = JSON.parse(raw);
    if (Array.isArray(values)) return [...new Set(values.filter((id) => typeof id === 'string'))];
  } catch { /* 목록을 다시 설정할 수 있게 한다. */ }
  return null;
}

export function writeIds(field: 'savedTips' | 'interests' | 'readMail', ids: string[]) {
  localStorage.setItem(profileKey(field), JSON.stringify(ids));
}
