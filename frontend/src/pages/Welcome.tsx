import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { clientId, loadGoogle, verifyAccount } from '../lib/google';
import { asset } from '../lib/links';
import { usePage } from '../lib/page';
import { browseAsGuest, readIds, setAccount } from '../lib/profile';
import type { Account } from '../lib/profile';
import { toast } from '../lib/toast';

function GoogleLogin({ onLogin }: { onLogin: (account: Account) => void }) {
  const button = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!clientId || failed) return;
    const node = button.current!;
    let active = true;
    loadGoogle().then((google) => {
      if (!active) return;
      const nonce = crypto.randomUUID();
      google.initialize({
        client_id: clientId,
        nonce,
        callback: async ({ credential }) => {
          try {
            const account = await verifyAccount(credential, nonce);
            if (active) onLogin(account);
          } catch {
            if (active) toast('구글 계정을 확인하지 못했어요. 다시 로그인해 주세요');
          }
        },
      });
      google.renderButton(node, { type: 'standard', size: 'large', shape: 'pill', locale: 'ko', width: Math.min(320, node.clientWidth) });
    }).catch(() => { if (active) setFailed(true); });
    return () => {
      active = false;
      node.replaceChildren();
    };
  }, [onLogin, failed]);

  if (!clientId) return <p className="login-note">구글 로그인은 준비 중이에요</p>;
  if (failed) return <button type="button" className="retry" onClick={() => setFailed(false)}>구글 로그인 다시 불러오기</button>;
  return <div className="google-login" ref={button} />;
}

const introKey = 'knutips.introSeen';

export function Welcome() {
  const [intro, setIntro] = useState(() => !sessionStorage.getItem(introKey));
  const [peek, setPeek] = useState(false);
  const { pathname } = useLocation();
  const navigate = useNavigate();
  usePage('welcome', '로그인 · KNUTIPS');

  useEffect(() => {
    if (!intro) return;
    const mascot = window.setTimeout(() => setPeek(true), 500);
    const timer = window.setTimeout(() => {
      sessionStorage.setItem(introKey, '1');
      setIntro(false);
    }, 1000);
    return () => {
      window.clearTimeout(mascot);
      window.clearTimeout(timer);
    };
  }, [intro]);

  function login(account: Account) {
    setAccount(account);
    navigate(readIds('interests') === null ? '/profile.html' : pathname, { replace: true });
  }

  return (
    <main className={intro ? 'welcome intro' : 'welcome login'}>
      <header>
        <h1>KNUTIPS</h1>
        {!intro && <p>한국교통대학교 충주캠퍼스</p>}
        <img className={peek ? 'peek' : ''} src={asset('nuti-welcome.webp')} alt="" fetchPriority="high" />
      </header>
      {!intro && (
        <section aria-labelledby="login-title">
          <h2 id="login-title">누티와 함께 시작해요</h2>
          <p>관심사를 고르고, 좋아하는 꿀팁을 모아 보세요.</p>
          <GoogleLogin onLogin={login} />
          <button type="button" className="guest" onClick={() => {
            browseAsGuest();
            navigate(pathname, { replace: true });
          }}>로그인 없이 둘러보기</button>
        </section>
      )}
    </main>
  );
}
