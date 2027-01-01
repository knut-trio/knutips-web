// 친구 추가: /friend.html#코드. 친구의 QR 을 카메라로 찍으면 열린다
import { t } from '../lib/i18n';
import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router';
import { NicknameForm } from '../components/NicknameForm';
import { Nuti } from '../components/Nuti';
import { PageBar } from '../components/PageBar';
import { LineIcon } from '../components/icons';
import { addFriend, loadFriends, lookInvite, statusOf } from '../lib/friends';
import type { Inviter, MyFriends } from '../lib/friends';
import { asset } from '../lib/links';
import { usePage } from '../lib/page';
import { hasServer, setAccount } from '../lib/profile';
import { readVillage } from '../lib/village';

type Step = 'loading' | 'ask' | 'name' | 'done' | 'expired' | 'failed';

// 우체통의 친구 탭을 연 채로 마을에 간다
const FRIENDS = { friends: true };

// wear: 그 옷을 입은 누티를 보여 준다. 없으면 초대장을 열지 못한 흐린 누티다
function Scene({ small, title, wear, children }: { small?: string; title: string; wear?: unknown; children: ReactNode }) {
  return (
    <>
      {wear ? <div className="stage"><Nuti wear={wear} pose="wave" /></div> : <img className="faded" src={asset('nuti-wave.webp')} alt="" />}
      {small && <p className="small">{small}</p>}
      <h1>{title}</h1>
      {children}
    </>
  );
}

// 같은 탭에서 다른 QR 을 열면 앞사람의 초대장이 남지 않게 새로 그린다
export function FriendPage() {
  const code = useLocation().hash.slice(1);
  return <Invitation key={code} code={code} />;
}

function Invitation({ code }: { code: string }) {
  const navigate = useNavigate();
  const [step, setStep] = useState<Step>('loading');
  const [inviter, setInviter] = useState<Inviter | null>(null);
  const [mine, setMine] = useState<MyFriends | null>(null);
  const [busy, setBusy] = useState(false);
  usePage('friend', t('친구 추가 · KNUTIPS'));

  // 로그인 화면은 main.tsx 가 보여 준다. 로그인하면 이 QR 로 돌아온다
  function login() {
    setAccount(null);
    navigate({ pathname: '/friend.html', hash: code }, { replace: true });
  }

  function fail(error: unknown) {
    if (statusOf(error) === 401) login();
    else setStep(statusOf(error) === 404 ? 'expired' : 'failed');
  }

  async function look() {
    setStep('loading');
    try {
      const [who, me] = await Promise.all([lookInvite(code), loadFriends()]);
      setInviter(who);
      setMine(me);
      setStep('ask');
    } catch (error) {
      fail(error);
    }
  }

  useEffect(() => { if (hasServer && code) void look(); }, []);

  async function add() {
    setBusy(true);
    try {
      await addFriend(code);
      setStep('done');
    } catch (error) {
      fail(error);
    }
    setBusy(false);
  }

  const home = <Link className="later" to="/profile.html">{t('내 마을로 가기')}</Link>;
  const list = <Link className="button primary" to="/profile.html" state={FRIENDS}>{t('친구 목록 보기')}</Link>;

  function content() {
    if (!hasServer) return <Scene title={t('여기서는 친구를 만들 수 없어요')}><p>{t('지금 보는 주소에는 서버가 없어요. 친구에게 QR을 다시 보여 달라고 해 주세요.')}</p><Link className="button" to="/">{t('홈으로 가기')}</Link></Scene>;
    if (step === 'loading') return <p className="wait" role="status">{t('초대장을 열고 있어요…')}</p>;
    if (step === 'expired') return (
      <Scene title={t('쓸 수 없는 QR이에요')}>
        <p>{t('QR은 만든 지 10분이 지나거나 새로 만들면 쓸 수 없어요. 친구에게 QR을 새로 만들어 달라고 해 주세요.')}</p>
        <Link className="button primary" to="/profile.html" state={FRIENDS}>{t('내 QR 보여 주기')}</Link>
        {home}
      </Scene>
    );
    if (step === 'failed' || !inviter) return (
      <Scene title={t('초대장을 열지 못했어요')}>
        <p>{t('인터넷을 확인하고 다시 해 주세요.')}</p>
        <button type="button" className="button primary" onClick={look}>{t('다시 시도')}</button>
        {home}
      </Scene>
    );
    const { nickname, relation, wear = {} } = inviter;
    const myWear = readVillage().wear;
    if (step === 'done') return (
      <>
        <div className="stage pair">
          <figure><Nuti wear={wear} pose="wave" /><figcaption>{nickname}</figcaption></figure>
          <figure><Nuti wear={myWear} pose="stand" /><figcaption>{mine?.nickname}</figcaption></figure>
        </div>
        <p className="small">{t('새 친구가 생겼어요')}</p>
        <h1>{t('{}님과 친구가 됐어요!', nickname)}</h1>
        <p>{t('우체통의 친구 탭에서 언제든 볼 수 있어요.')}</p>
        {list}
        {home}
      </>
    );
    if (step === 'name') return (
      <Scene title={t('친구에게 보일 별명을 정해 주세요')} wear={myWear}>
        <p>{t('구글 이름은 친구에게 보이지 않아요.')}</p>
        <NicknameForm nickname={mine?.nickname} showDepartment={mine?.showDepartment} onSaved={(name, showDepartment) => {
          setMine({ friends: [], ...mine, nickname: name, showDepartment });
          void add();
        }} onLoggedOut={login} />
      </Scene>
    );
    if (relation === 'ME') return <Scene title={t('내 QR이에요')} wear={wear}><p>{t('친구가 이 QR을 찍으면 친구가 될 수 있어요.')}</p>{list}{home}</Scene>;
    if (relation === 'FRIEND') return <Scene title={t('{}님과 이미 친구예요', nickname)} wear={wear}><p>{t('우체통의 친구 탭에서 언제든 볼 수 있어요.')}</p>{list}{home}</Scene>;
    return (
      <Scene small={t('사과마을 초대장이 왔어요')} title={t('{}님과 친구가 될까요?', nickname)} wear={wear}>
        <p className="shown"><LineIcon name="users" /><span>{t('친구에게는 내 별명과 누티 옷차림이 보여요. 학과는 내가 켰을 때만 보여요.')}</span></p>
        <button type="button" className="button primary" disabled={busy} onClick={() => mine?.nickname ? add() : setStep('name')}>{t('친구 하기')}</button>
        <Link className="later" to="/">{t('다음에 할게요')}</Link>
      </Scene>
    );
  }

  // QR 없이 주소만 열었으면 친구 탭으로 보낸다
  if (hasServer && !code) return <Navigate to="/profile.html" state={FRIENDS} replace />;
  return (
    <>
      <PageBar back="/" current="프로필" />
      <main className="friend">{content()}</main>
    </>
  );
}
