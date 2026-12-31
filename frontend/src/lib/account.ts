// 회원 탈퇴: 서버와 이 브라우저에 있는 것을 모두 지우고 구글과의 연결을 끊는다. 서버에서 지우지 못하면 아무것도 지우지 않는다
import { resetChats } from './chat';
import { clientId, loadGoogle } from './google';
import { leaveServer } from './member';
import { currentAccount, setAccount } from './profile';

export async function deleteAccount() {
  const { sub } = currentAccount()!;
  await leaveServer();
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
