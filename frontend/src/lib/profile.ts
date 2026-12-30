// 이 탭에 표시할 프로필만 유지한다. 서버 인증용 자격 증명은 저장하지 않는다.
export type Account = { sub: string; name: string; picture?: string };
const sessionKey = 'knutips.profile';
const guestKey = 'knutips.guest';

export function needsLogin() {
  return !currentAccount() && !sessionStorage.getItem(guestKey);
}

export function browseAsGuest() {
  sessionStorage.setItem(guestKey, '1');
}

export function currentAccount(): Account | null {
  const raw = sessionStorage.getItem(sessionKey);
  if (!raw) return null;
  try {
    const account = JSON.parse(raw);
    if (typeof account?.sub === 'string' && account.sub && typeof account.name === 'string') return account;
  } catch { /* 이전에 저장한 값이 깨졌으면 비회원으로 연다. */ }
  return null;
}

export function setAccount(account: Account | null) {
  sessionStorage.removeItem(guestKey);
  if (account) sessionStorage.setItem(sessionKey, JSON.stringify(account));
  else sessionStorage.removeItem(sessionKey);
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
