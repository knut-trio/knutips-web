// 우체통의 친구 탭: 친구 목록과 내 QR
import { t } from '../lib/i18n';
import { useEffect, useState } from 'react';
import { encode } from 'uqr';
import { Nuti } from '../components/Nuti';
import { LineIcon, Svg } from '../components/icons';
import { loadFriends, myInvite, removeFriend, statusOf } from '../lib/friends';
import type { Friend, Invite, MyFriends } from '../lib/friends';
import { asset } from '../lib/links';
import { toast } from '../lib/toast';
import { readVillage } from '../lib/village';

type ListProps = { mine: MyFriends | null; failed: boolean; onReload: () => void; onQr: () => void; onName: () => void; onLoggedOut: () => void };

// 친구 목록을 읽는다. 내 QR 을 보고 돌아오면 다시 읽어서 새 친구가 보인다
export function useFriends(active: boolean, onLoggedOut: () => void) {
  const [mine, setMine] = useState<MyFriends | null>(null);
  const [failed, setFailed] = useState(false);
  const [round, setRound] = useState(0);
  useEffect(() => {
    if (!active) return;
    let current = true;
    setFailed(false);
    loadFriends().then((next) => { if (current) setMine(next); }, (error: unknown) => {
      if (!current) return;
      if (statusOf(error) === 401) onLoggedOut();
      else setFailed(true);
    });
    return () => { current = false; };
  }, [active, round]);
  return { mine, failed, setMine, reload: () => setRound(round + 1) };
}

export function FriendList({ mine, failed, onReload, onQr, onName, onLoggedOut }: ListProps) {
  async function remove({ id, nickname }: Friend) {
    if (!confirm(t('{}님과 친구를 끊을까요? 서로의 목록에서 사라져요.', nickname))) return;
    try {
      await removeFriend(id);
      toast(t('친구를 끊었어요'));
      onReload();
    } catch (error) {
      if (statusOf(error) === 401) onLoggedOut();
      else toast(t('친구를 끊지 못했어요. 다시 시도해 주세요'));
    }
  }

  if (!mine) return failed
    ? <div className="friend-empty"><p>{t('친구 목록을 불러오지 못했어요.')}</p><button type="button" className="button" onClick={onReload}>{t('다시 시도')}</button></div>
    : <p className="friend-wait" role="status">{t('친구 목록을 불러오고 있어요…')}</p>;

  return (
    <>
      <button type="button" className="invite-card" onClick={onQr}>
        <span className="invite-icon"><Svg><path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2.500v2.500H14zM17.500 17.500H20V20h-2.500z" /></Svg></span>
        <span><small>{t('사과마을 초대장')}</small><strong>{t('내 QR 보여 주기')}</strong><span>{t('친구가 카메라로 찍으면 바로 이어져요.')}</span></span>
      </button>
      {mine.nickname && <p className="my-nickname"><span>{t('내 별명')} <strong>{mine.nickname}</strong></span><button type="button" onClick={onName}>{t('바꾸기')}</button></p>}
      {mine.friends.length ? (
        <section aria-labelledby="friends-title">
          <h3 id="friends-title">{t('내 친구')} <span>{mine.friends.length}</span></h3>
          <ul className="friends">
            {mine.friends.map((friend) => (
              <li key={friend.id}>
                <Nuti wear={friend.wear} pose="face" />
                <span><strong>{friend.nickname}</strong>{friend.department && <small>{friend.department}</small>}</span>
                <button type="button" className="icon-button" aria-label={t('{} 친구 끊기', friend.nickname)} onClick={() => remove(friend)}><LineIcon name="x" /></button>
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <div className="friend-empty">
          <img src={asset('nuti-wave.webp')} alt="" width={120} height={120} />
          <strong>{t('아직 친구가 없어요')}</strong>
          <p>{t('옆자리 친구에게 내 QR을 보여 주세요. 친구 QR은 휴대폰 카메라로 찍으면 돼요.')}</p>
        </div>
      )}
    </>
  );
}

const QUIET = 4; // QR 둘레에 꼭 있어야 하는 흰 여백

function Qr({ link }: { link: string }) {
  // 가운데를 누티가 가려도 읽히도록 많이 고칠 수 있는 단계(H)로 만든다
  const { data, size } = encode(link, { ecc: 'H', border: QUIET });
  const path = data.flatMap((row, y) => row.flatMap((dark, x) => dark ? [`M${x} ${y}h1v1h-1z`] : [])).join('');
  return (
    <div className="qr">
      <svg viewBox={`0 0 ${size} ${size}`} role="img" aria-label={t('친구가 찍을 내 QR')} shapeRendering="crispEdges"><path d={path} /></svg>
      <Nuti wear={readVillage().wear} pose="face" />
    </div>
  );
}

export function MyQr({ nickname, onLoggedOut }: { nickname: string; onLoggedOut: () => void }) {
  const [invite, setInvite] = useState<Invite | null>(null);
  const [failed, setFailed] = useState(false);
  const [now, setNow] = useState(Date.now);
  const [busy, setBusy] = useState(false);

  async function make(renew: boolean) {
    setBusy(true);
    setFailed(false);
    try {
      setInvite(await myInvite(renew));
      setNow(Date.now());
    } catch (error) {
      if (statusOf(error) === 401) return onLoggedOut();
      setFailed(true);
    }
    setBusy(false);
  }

  useEffect(() => {
    void make(false);
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  async function share(link: string) {
    try {
      if (navigator.share) await navigator.share({ title: 'KNUTIPS', text: t('{}님이 사과마을에 초대했어요', nickname), url: link });
      else {
        await navigator.clipboard.writeText(link);
        toast(t('링크를 복사했어요'));
      }
    } catch (error) {
      // 보내기 창을 그냥 닫은 것은 실패가 아니다
      if (!(error instanceof DOMException && error.name === 'AbortError')) toast(t('링크를 보내지 못했어요'));
    }
  }

  const left = invite ? Math.max(0, Math.ceil((invite.until - now) / 1000)) : 0;
  const over = invite !== null && left === 0;
  return (
    <>
      <div className="invite">
        <small>{t('사과마을 초대장')}</small>
        <strong>{nickname}</strong>
        {invite && !failed && !over && <><Qr link={invite.link} /><p className="invite-left"><LineIcon name="timer" />{t('{} 남았어요', `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`)}</p></>}
        {!invite && !failed && <p className="qr-wait" role="status">{t('QR을 만들고 있어요…')}</p>}
        {failed && <p className="qr-wait" role="alert">{t('QR을 만들지 못했어요. 인터넷을 확인하고 다시 만들어 주세요.')}</p>}
        {over && !failed && <p className="qr-wait" role="status">{t('10분이 지나서 이 QR은 쓸 수 없어요. 새로 만들어 주세요.')}</p>}
      </div>
      <p className="invite-note">{t('친구가 휴대폰 카메라로 찍으면 돼요. 여러 명이 찍어도 돼요.')}</p>
      <div className="invite-actions">
        <button type="button" className={over || failed ? 'button primary' : 'button'} disabled={busy} onClick={() => make(true)}><LineIcon name="rotate-cw" />{t('새로 만들기')}</button>
        {invite && !over && !failed && <button type="button" className="button primary" onClick={() => share(invite.link)}><LineIcon name="external-link" />{t('링크 보내기')}</button>}
      </div>
    </>
  );
}
