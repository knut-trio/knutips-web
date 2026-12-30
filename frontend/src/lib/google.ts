import { t } from './i18n';
import type { Account } from './profile';

export const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim();
type GoogleId = {
  initialize(options: { client_id: string; nonce: string; callback: (result: { credential: string }) => void }): void;
  renderButton(element: HTMLElement, options: { type: 'standard'; size: 'large'; shape: 'pill'; locale: 'ko' | 'en' | 'zh_CN'; width: number }): void;
  disableAutoSelect(): void;
  revoke(sub: string, done: () => void): void;
};

declare global {
  interface Window {
    google?: { accounts: { id: GoogleId } };
  }
}

let loading: Promise<GoogleId> | undefined;

export function loadGoogle() {
  if (window.google?.accounts?.id) return Promise.resolve(window.google.accounts.id);
  if (!loading) {
    loading = new Promise<GoogleId>((resolve, reject) => {
      const script = document.createElement('script');
      function fail() {
        script.remove();
        loading = undefined;
        reject(new Error('Google Identity Services'));
      }
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.onload = () => window.google?.accounts?.id ? resolve(window.google.accounts.id) : fail();
      script.onerror = fail;
      document.head.append(script);
    });
  }
  return loading;
}

const decode = (text: string) => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (ch) => ch.charCodeAt(0));
const parse = (text: string) => JSON.parse(new TextDecoder().decode(decode(text)));

// 이 브라우저에 표시할 계정만 확인한다. 백엔드 연결 시에는 서버에서도 별도로 검증해야 한다.
export async function verifyAccount(credential: string, nonce: string): Promise<Account> {
  const parts = credential.split('.');
  if (parts.length !== 3) throw new Error('JWT');
  const [header, payload, signature] = parts;
  const { alg, kid } = parse(header);
  if (alg !== 'RS256' || typeof kid !== 'string') throw new Error('alg');

  const response = await fetch('https://www.googleapis.com/oauth2/v3/certs', { signal: AbortSignal.timeout(10000) });
  if (!response.ok) throw new Error('JWKS');
  const { keys }: { keys: (JsonWebKey & { kid: string })[] } = await response.json();
  const jwk = keys.find((key) => key.kid === kid);
  if (!jwk) throw new Error('kid');
  const algorithm = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' };
  const key = await crypto.subtle.importKey('jwk', jwk, algorithm, false, ['verify']);
  const data = new TextEncoder().encode(`${header}.${payload}`);
  if (!await crypto.subtle.verify(algorithm, key, decode(signature), data)) throw new Error('signature');

  const { iss, aud, exp, sub, name, picture, nonce: received } = parse(payload);
  if (!['https://accounts.google.com', 'accounts.google.com'].includes(iss)
    || !clientId || aud !== clientId || received !== nonce || typeof exp !== 'number' || exp <= Date.now() / 1000
    || typeof sub !== 'string' || !sub) throw new Error('claims');
  return {
    sub,
    name: typeof name === 'string' && name ? name : t('Google 사용자'),
    picture: typeof picture === 'string' && /^https:\/\/[\w.-]+\.googleusercontent\.com\//.test(picture) ? picture : undefined,
  };
}
