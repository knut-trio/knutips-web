import { t, language } from '../lib/i18n';
import type { Language } from '../lib/i18n';
import { LanguagePicker } from '../components/LanguagePicker';
import { Logo } from '../components/Logo';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { load } from '../lib/data';
import { clientId, loadGoogle, verifyAccount } from '../lib/google';
import { asset } from '../lib/links';
import { usePage } from '../lib/page';
import { signIn } from '../lib/member';
import { browseAsGuest, hasServer, readIds } from '../lib/profile';
import { toast } from '../lib/toast';

function GoogleLogin({ onLogin, locale }: { locale: Language; onLogin: () => void }) {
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
            if (!active) return;
            await signIn(account, credential);
            if (active) onLogin();
          } catch {
            if (active) toast(t('구글 계정을 확인하지 못했어요. 다시 로그인해 주세요'));
          }
        },
      });
      google.renderButton(node, { type: 'standard', size: 'large', shape: 'pill', locale: locale === 'zh-CN' ? 'zh_CN' : locale, width: Math.min(320, node.clientWidth) });
    }).catch(() => { if (active) setFailed(true); });
    return () => {
      active = false;
      node.replaceChildren();
    };
  }, [onLogin, failed, locale]);

  if (!clientId) return <p className="login-note">{t('구글 로그인은 준비 중이에요')}</p>;
  if (failed) return <button type="button" className="retry" onClick={() => setFailed(false)}>{t('구글 로그인 다시 불러오기')}</button>;
  return <div className="google-login" data-loading={t('로그인을 불러오고 있어요')} ref={button} />;
}

const introKey = 'knutips.introSeen';
type Phase = 'intro' | 'revealing' | 'login' | 'leaving';

export function Welcome() {
  const [locale, setLocale] = useState(language);
  const [phase, setPhase] = useState<Phase>(() => sessionStorage.getItem(introKey) ? 'login' : 'intro');
  const intro = phase === 'intro' || phase === 'revealing';
  const { pathname, hash } = useLocation();
  const invited = pathname === '/friend.html';
  const navigate = useNavigate();
  usePage('welcome', t('로그인 · KNUTIPS'));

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

  const login = useCallback(() => {
    // 친구의 QR 을 찍고 왔으면 관심사는 나중에 묻고 친구 추가로 돌아간다
    if (invited || readIds('interests') !== null) {
      navigate({ pathname, hash }, { replace: true });
      return;
    }
    setPhase('leaving');
  }, [navigate, pathname, hash, invited]);

  useEffect(() => {
    if (phase !== 'leaving') return;
    // 로그인 화면이 사라지는 동안 다음 화면의 데이터를 미리 받아요.
    void Promise.allSettled([load('categories'), load('interests')]);
    const delay = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 500;
    const timer = window.setTimeout(() => navigate('/profile.html', { replace: true }), delay);
    return () => window.clearTimeout(timer);
  }, [phase, navigate]);

  return (
    <main className={`welcome ${phase}`}>
      <div className="welcome-content">
        <header>
          <h1><Logo color="cream" /></h1>
          <p>{t('한국교통대학교 충주캠퍼스')}</p>
        </header>
        <section aria-label={t('로그인')} inert={phase !== 'login'}>
          <img className="wave" src={asset('nuti-wave.webp')} alt="" />
          <h2>{t('누티와 함께 시작해요')}</h2>
          <p>{invited ? t('로그인하면 친구의 초대장을 열 수 있어요.') : t('관심사를 고르고, 좋아하는 꿀팁을 모아 보세요.')}</p>
          <LanguagePicker onChange={setLocale} />
          <GoogleLogin key={locale} locale={locale} onLogin={login} />
          <button type="button" className="guest" onClick={() => {
            browseAsGuest();
            navigate(invited ? '/' : pathname, { replace: true });
          }}>{t('로그인 없이 둘러보기')}</button>
          <p className="privacy-note">{hasServer && t('로그인하면 학교 정보, 찜, 챗봇 대화를 계정에 저장해요.')} <Link to="/privacy.html">{t('개인정보 처리방침')}</Link></p>
        </section>
      </div>
      {intro && <img className="peek" src={asset('nuti-welcome.webp')} alt="" fetchPriority="high" />}
    </main>
  );
}
