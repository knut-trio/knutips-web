import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { load } from '../lib/data';
import { clientId, loadGoogle, verifyAccount } from '../lib/google';
import { asset } from '../lib/links';
import { usePage } from '../lib/page';
import { browseAsGuest, readIds, setAccount } from '../lib/profile';
import type { Account } from '../lib/profile';
import { toast } from '../lib/toast';
import { Journey } from './Journey';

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
type Phase = 'intro' | 'revealing' | 'login' | 'journey' | 'leaving';

export function Welcome() {
  const [phase, setPhase] = useState<Phase>(() => sessionStorage.getItem(introKey) ? 'login' : 'intro');
  const intro = phase === 'intro' || phase === 'revealing';
  const { pathname } = useLocation();
  const navigate = useNavigate();
  usePage('welcome', '로그인 · KNUTIPS');

  useEffect(() => {
    if (!intro) return;
    const mascot = window.setTimeout(() => setPhase('revealing'), 1000);
    const timer = window.setTimeout(() => {
      sessionStorage.setItem(introKey, '1');
      setPhase('login');
    }, 3150);
    return () => {
      window.clearTimeout(mascot);
      window.clearTimeout(timer);
    };
  }, [intro]);

  const login = useCallback((account: Account) => {
    setAccount(account);
    if (readIds('interests') !== null) {
      navigate(pathname, { replace: true });
      return;
    }
    void Promise.allSettled([load('categories'), load('interests')]);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      navigate('/profile.html', { replace: true });
      return;
    }
    setPhase('journey');
  }, [navigate, pathname]);

  const finish = useCallback(() => setPhase('leaving'), []);
  useEffect(() => {
    if (phase !== 'leaving') return;
    const timer = window.setTimeout(() => navigate('/profile.html', { replace: true }), 500);
    return () => window.clearTimeout(timer);
  }, [phase, navigate]);

  if (phase === 'journey' || phase === 'leaving') {
    return <Journey leaving={phase === 'leaving'} onDone={finish} />;
  }

  return (
    <main className={`welcome ${phase}`}>
      <div className="welcome-content">
        <header>
          <h1>KNUTIPS</h1>
          <p>한국교통대학교 충주캠퍼스</p>
        </header>
        <section aria-label="로그인" inert={phase !== 'login'}>
          <img className="wave" src={asset('nuti-wave.webp')} alt="" />
          <h2>누티와 함께 시작해요</h2>
          <p>관심사를 고르고, 좋아하는 꿀팁을 모아 보세요.</p>
          <GoogleLogin onLogin={login} />
          <button type="button" className="guest" onClick={() => {
            browseAsGuest();
            navigate(pathname, { replace: true });
          }}>로그인 없이 둘러보기</button>
        </section>
      </div>
      {intro && <img className="peek" src={asset('nuti-welcome.webp')} alt="" fetchPriority="high" />}
    </main>
  );
}
