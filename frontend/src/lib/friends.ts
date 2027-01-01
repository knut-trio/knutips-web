// QR 친구: 별명, 내 QR, 친구 목록. 서버에만 두고 이 브라우저에는 저장하지 않는다
import { currentAccount } from './profile';
import { ServerError, call } from './server';

export type Friend = { id: number; nickname: string; department: string | null; wear?: unknown };
export type MyFriends = { nickname: string | null; showDepartment: boolean; friends: Friend[] };
export type Inviter = { nickname: string; relation: 'STRANGER' | 'FRIEND' | 'ME'; wear?: unknown };
export type Invite = { link: string; until: number };

export const NICKNAME_MAX = 10;
// 서버와 같은 규칙: 글자, 숫자, 빈칸으로 2~10자. 글자 수는 이모지나 드문 한자도 하나로 센다
export const cleanNickname = (text: string) => text.normalize('NFC').trim();
export const nicknameLength = (text: string) => [...cleanNickname(text)].length;
export const isNickname = (text: string) => /^[\p{L}\p{N} ]+$/u.test(cleanNickname(text)) && nicknameLength(text) >= 2 && nicknameLength(text) <= NICKNAME_MAX;

export const statusOf = (error: unknown) => error instanceof ServerError ? error.status : 0;

export const loadFriends = async (): Promise<MyFriends> => (await call('GET', '/friends')).json();
export const saveMyNickname = (nickname: string, showDepartment: boolean) => call('PUT', '/friends/me', { nickname: cleanNickname(nickname), showDepartment });
export const lookInvite = async (code: string): Promise<Inviter> => (await call('POST', '/friends/invite/look', { code })).json();
export const addFriend = (code: string) => call('POST', '/friends', { code });
export const removeFriend = (id: number) => call('DELETE', `/friends/${id}`);

// 상자를 닫았다 열어도 같은 QR 을 보여 준다. 새로 만들면 친구가 찍고 있던 QR 을 쓸 수 없게 된다
let kept: (Invite & { sub: string }) | null = null;

export async function myInvite(renew = false): Promise<Invite> {
  const { sub } = currentAccount()!;
  if (!renew && kept?.sub === sub && kept.until > Date.now()) return kept;
  const { code, seconds } = await (await call('POST', '/friends/invite')).json();
  // # 뒤의 값은 서버로 가지 않아서 접속 기록에 남지 않는다
  kept = { sub, link: `${location.origin}${import.meta.env.BASE_URL}friend.html#${code}`, until: Date.now() + seconds * 1000 };
  return kept;
}
