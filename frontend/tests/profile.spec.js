import { generateKeyPairSync, sign } from 'node:crypto';
import { test, expect } from './fixtures.js';

const openProfile = (page) => page.getByRole('link', { name: '프로필', exact: true }).click();
const choice = (page, name) => page.getByRole('checkbox', { name, exact: true });
const save = (page) => page.getByRole('button', { name: '관심사 저장' }).click();
const firstLogin = async (page) => {
  await page.addInitScript(() => sessionStorage.setItem('knutips.profile', JSON.stringify({ sub: 'student', name: '누티' })));
  await page.goto('/profile.html');
};

test('처음에는 17개 관심사를 고르고 나중에 수정·취소·전체 해제할 수 있다', async ({ page }) => {
  await firstLogin(page);
  await expect(page.getByRole('navigation')).toHaveCount(0);
  await expect(page.getByRole('checkbox')).toHaveCount(17);
  await page.getByText('장학금', { exact: true }).click();
  await page.getByText('학생 지원 프로그램', { exact: true }).click();
  await expect(choice(page, '장학금')).toBeChecked();
  await expect(page.getByText('2개 선택')).toBeVisible();
  await save(page);
  await openProfile(page);
  await expect(page.getByRole('link', { name: '프로필' })).toHaveAttribute('aria-current', 'true');
  await page.reload();
  await expect(page.locator('.chosen li')).toHaveText(['장학금', '학생 지원 프로그램']);
  await page.getByRole('button', { name: '관심사 설정' }).click();
  await page.getByText('장학금', { exact: true }).click();
  await page.getByRole('button', { name: '취소' }).click();
  await expect(page.locator('.chosen li')).toHaveCount(2);
  await page.getByRole('button', { name: '관심사 설정' }).click();
  await choice(page, '장학금').press('Space');
  await choice(page, '학생 지원 프로그램').press('Space');
  await save(page);
  await expect(page.getByText('아직 고른 관심사가 없어요.')).toBeVisible();
  await page.getByRole('link', { name: '홈', exact: true }).click();
  await expect(page.getByRole('link', { name: '관심사 고르기' })).toHaveCount(0);
});

test('기존 찜을 유지하고 프로필에서 최신순으로 보고 해제한다', async ({ page }) => {
  await page.goto('/profile.html');
  await page.getByRole('button', { name: '로그인 없이 둘러보기' }).click();
  await expect(page.getByRole('heading', { name: '내 프로필' })).toBeVisible();
  await page.evaluate(() => localStorage.setItem('savedTips', JSON.stringify(['life-02'])));
  await page.goto('/tip.html?id=facility-01');
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await openProfile(page);
  await expect(page.locator('.bookmarks a')).toHaveCount(2);
  await expect(page.locator('.bookmarks a').first()).toHaveText('종합강의관 1층 복사실');
  await page.getByRole('button', { name: '종합강의관 1층 복사실 찜 해제' }).click();
  await page.reload();
  await expect(page.locator('.bookmarks a')).toHaveCount(1);
  await page.locator('.bookmarks a').click();
  await expect(page).toHaveURL(/tip.html\?id=life-02$/);
  await page.getByRole('button', { name: '저장함' }).click();
  await openProfile(page);
  await expect(page.getByText('아직 찜한 꿀팁이 없어요')).toBeVisible();
});

test('휴대폰과 PC에서 어두운 화면도 가로로 넘치지 않는다', async ({ page, isMobile }) => {
  await page.setViewportSize(isMobile ? { width: 390, height: 844 } : { width: 1440, height: 900 });
  await firstLogin(page);
  await page.getByText('학생 지원 프로그램', { exact: true }).click();
  for (const theme of ['light', 'dark']) {
    if (theme === 'dark') {
      await page.evaluate(() => localStorage.setItem('theme', 'dark'));
      await page.reload();
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    }
    await expect(page.getByRole('heading', { name: '무엇이 궁금하세요?' })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    expect(await page.locator('.choices label').evaluateAll((items) => items.every((el) => el.clientHeight >= 44))).toBe(true);
  }
});

// 테스트용 키로 서명하고 공개 키 요청도 가로챈다. 실제 Google 계정이나 토큰을 쓰지 않는다.
test('구글 로그인 검증과 열차 여행, 로그아웃, 계정별 관심사와 찜 분리', async ({ page, isMobile }) => {
  test.setTimeout(60000);
  test.skip(!process.env.VITE_GOOGLE_CLIENT_ID, '구글 클라이언트 ID를 지정한 테스트 빌드에서 실행');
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
  const login = (sub) => page.getByRole('button', { name: '테스트 로그인 ' + sub }).click();
  const logout = () => page.getByRole('button', { name: '로그아웃' }).click();
  await page.goto('/');
  await expect(page.getByRole('heading', { name: '무엇이 궁금하세요?' })).toHaveCount(0);
  await login('오류');
  await expect(page.getByRole('status')).toContainText('구글 계정을 확인하지 못했어요');
  await expect(page.getByRole('checkbox')).toHaveCount(0);
  await expect(page.locator('video')).toHaveCount(0);
  await login('A');
  const train = page.locator('.journey video');
  await expect(train).toBeVisible();
  await expect(page.getByRole('checkbox')).toHaveCount(0);
  await expect(train).toHaveJSProperty('muted', true);
  await expect.poll(() => train.evaluate((player) => player.currentTime)).toBeGreaterThan(0);
  expect(await train.evaluate((player) => player.duration)).toBeCloseTo(10, 1);
  expect(await train.evaluate((player) => player.videoWidth / player.videoHeight)).toBeCloseTo(9 / 16);
  await page.getByRole('button', { name: '소리 켜기' }).click();
  await expect(train).toHaveJSProperty('muted', false);
  await page.getByRole('button', { name: '소리 끄기' }).click();
  if (isMobile) {
    await train.evaluate((player) => new Promise((resolve) => player.addEventListener('ended', () => resolve(), { once: true })));
  } else {
    await page.getByRole('button', { name: '건너뛰기' }).click();
  }
  await expect(page.locator('.welcome.leaving')).toHaveCSS('transition-duration', '0.5s');
  await expect(page.locator('.first-interests')).toHaveCSS('transition-duration', '0.5s');
  await expect(page.getByRole('heading', { name: '무엇이 궁금하세요?' })).toBeVisible();
  const map = page.locator('.welcome-name img');
  await expect(map).toHaveAttribute('src', /nuti-map.webp$/);
  await expect.poll(() => map.evaluate((img) => img.naturalWidth)).toBeGreaterThan(0);
  await expect(page.getByText('테스트A님, 반가워요!')).toBeVisible();
  await expect(page.getByRole('button', { name: '테스트 로그인 A' })).toHaveCount(0);
  await page.getByText('장학금', { exact: true }).click();
  await save(page);
  await expect(page.locator('#categories')).toBeVisible();
  await page.goto('/tip.html?id=facility-01');
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await openProfile(page);
  await expect(page.getByRole('heading', { name: '테스트A님의 프로필' })).toBeVisible();
  await logout();
  await expect(page.getByRole('button', { name: '테스트 로그인 B' })).toBeVisible();
  await expect(page.locator('.bookmarks a')).toHaveCount(0);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await login('B');
  await expect(page.locator('video')).toHaveCount(0);
  await expect(page.locator('.first-interests')).toHaveCSS('transition-duration', '0s');
  await expect(page.getByText('테스트B님, 반가워요!')).toBeVisible();
  await expect(page.getByRole('checkbox', { checked: true })).toHaveCount(0);
  await page.getByRole('button', { name: '나중에 할게요' }).click();
  await openProfile(page);
  await expect(page.getByRole('heading', { name: '테스트B님의 프로필' })).toBeVisible();
  await expect(page.locator('.bookmarks a')).toHaveCount(0);
  await logout();
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await login('A');
  await expect(page.locator('.chosen li')).toHaveText(['장학금']);
  await expect(page.locator('video')).toHaveCount(0);
  await expect(page.locator('.bookmarks a')).toHaveText(['종합강의관 1층 복사실']);
});
