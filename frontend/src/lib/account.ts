// 회원 탈퇴: 계정 정보는 서버에 없으므로, 이 브라우저에 있는 것을 모두 지우고 구글과의 연결을 끊는다
import { resetChats } from './chat';
import { clientId, loadGoogle } from './google';
import { currentAccount, setAccount } from './profile';

export function deleteAccount() {
  const { sub } = currentAccount()!;
  for (const store of [localStorage, sessionStorage]) {
    // 계정에 딸린 것은 이름에 계정 번호가 들어 있다. 예: knutips.google.123.savedTips
    for (const key of Object.keys(store)) if (key.startsWith('knutips.') && key.split('.').includes(sub)) store.removeItem(key);
  }
  setAccount(null);
  resetChats();
  if (!clientId) return;
  // 구글에 닿지 못해도 여기에 있던 정보는 이미 지웠다
  loadGoogle().then((google) => {
    google.initialize({ client_id: clientId, nonce: crypto.randomUUID(), callback: () => {} });
    google.disableAutoSelect();
    google.revoke(sub, () => {});
  }).catch(() => {});
}
