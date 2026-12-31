// 테스트용 키로 서명하고 공개 키 요청도 가로챈다. 실제 Google 계정이나 토큰을 쓰지 않는다.
import { generateKeyPairSync, sign } from 'node:crypto';

export async function serveGoogle(page) {
  const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
  await page.exposeFunction('testCredential', (aud, nonce, sub) => {
    const claims = { sub, name: '테스트' + sub, aud, nonce, iss: 'https://accounts.google.com', exp: Date.now() / 1000 + 60 };
    const body = encode({ alg: 'RS256', kid: 'test' }) + '.' + encode(claims);
    return body + '.' + sign('sha256', Buffer.from(body), privateKey).toString('base64url');
  });
  await page.route('https://www.googleapis.com/oauth2/v3/certs', (route) => route.fulfill({
    json: { keys: [{ ...publicKey.export({ format: 'jwk' }), kid: 'test' }] },
  }));
  await page.route('https://accounts.google.com/gsi/client', (route) => route.fulfill({
    contentType: 'application/javascript',
    body: `window.google = { accounts: { id: {
      initialize(options) { this.options = options },
      disableAutoSelect() {},
      revoke() {},
      renderButton(node) {
        const { client_id, nonce, callback } = this.options;
        for (const sub of ['A', 'B', '오류']) {
          const button = document.createElement('button');
          button.innerText = '테스트 로그인 ' + sub;
          button.onclick = async () => callback({ credential: await window.testCredential(client_id, sub === '오류' ? 'wrong' : nonce, sub) });
          node.append(button);
        }
      }
    } } };`,
  }));
}
