import { encode } from 'uqr';
import { test, expect, serveMembers } from './fixtures.js';
import { serveGoogle } from './google.js';

const button = (page, name) => page.getByRole('button', { name, exact: true });
const link = (page, name) => page.getByRole('link', { name, exact: true });
const CODE = 'abcdefghijklmnopqrstuv';

// 가짜 친구 서버. 규칙은 backend 의 FriendApiTest 가 시험한다
async function serveFriends(page, state = {}) {
  const server = { nickname: null, showDepartment: false, friends: [], inviter: { nickname: '사과도둑', relation: 'STRANGER' }, made: 0, seconds: 600, calls: [], status: {}, ...state };
  await page.route(/\/api\/friends(\/|$)/, async (route) => {
    const request = route.request();
    const key = `${request.method()} ${new URL(request.url()).pathname.slice('/api/friends'.length)}`;
    server.calls.push(key);
    if (server.status[key]) return server.status[key] === 'down' ? route.abort() : route.fulfill({ status: server.status[key] });
    const { nickname, showDepartment, friends } = server;
    if (key === 'GET ') return route.fulfill({ json: { nickname, showDepartment, friends } });
    if (key === 'PUT /me') Object.assign(server, request.postDataJSON());
    if (key === 'POST /invite') return route.fulfill({ json: { code: `${CODE}${++server.made}`, seconds: server.seconds } });
    if (key === 'POST /invite/look') return request.postDataJSON().code === CODE ? route.fulfill({ json: server.inviter }) : route.fulfill({ status: 404 });
    if (key === 'POST ') server.friends = [{ id: 7, nickname: server.inviter.nickname, department: null }, ...friends];
    if (key.startsWith('DELETE /')) server.friends = friends.filter(({ id }) => id !== Number(key.split('/')[1]));
    return route.fulfill({ status: 204 });
  });
  return server;
}

async function signedIn(page) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => {
    if (sessionStorage.getItem('ready')) return;
    sessionStorage.setItem('ready', '1');
    localStorage.setItem('knutips.profile', JSON.stringify({ sub: 'me', name: '구글이름' }));
    localStorage.setItem('knutips.google.me.interests', '[]');
  });
}

async function openTab(page) {
  await page.goto('/profile.html');
  await page.locator('.dock').getByRole('button', { name: '우체통' }).click();
  await page.getByRole('tab', { name: '친구' }).click();
}

const people = [{ id: 1, nickname: '도서관요정', department: '컴퓨터공학과' }, { id: 2, nickname: '새벽버스', department: null }];

test('우체통의 친구 탭에서 친구를 보고 끊는다', async ({ page }) => {
  await signedIn(page);
  const server = await serveFriends(page, { nickname: '누티', friends: people });
  await openTab(page);
  await expect(page.locator('.friends li')).toHaveText(['도서관요정컴퓨터공학과', '새벽버스']);
  await expect(page.locator('.my-nickname')).toContainText('누티');

  page.once('dialog', (dialog) => dialog.dismiss());
  await button(page, '새벽버스 친구 끊기').click();
  expect(server.friends).toHaveLength(2);
  page.once('dialog', (dialog) => dialog.accept());
  await button(page, '새벽버스 친구 끊기').click();
  await expect(page.locator('.friends li')).toHaveCount(1);
  await page.getByRole('tab', { name: '공지' }).click();
  await expect(page.getByRole('heading', { name: '학교 공지' })).toBeVisible();
});

test('처음이면 별명을 정하고 바로 내 QR을 보여 준다', async ({ page }) => {
  await signedIn(page);
  const server = await serveFriends(page);
  await openTab(page);
  await expect(page.getByText('아직 친구가 없어요')).toBeVisible();
  await page.getByRole('button', { name: /내 QR 보여 주기/ }).click();

  const field = page.getByLabel('별명', { exact: true });
  for (const wrong of ['', '가', '가나다라마바사아자차카', '누티!']) {
    await field.fill(wrong);
    await button(page, '이 별명으로 할게요').click();
    await expect(page.getByRole('alert')).toContainText('2~10자');
  }
  expect(server.calls).not.toContain('PUT /me');
  await expect(page.getByRole('switch')).not.toBeChecked();
  await field.fill(' 사과 도둑 ');
  await button(page, '이 별명으로 할게요').click();
  await expect(page.getByRole('img', { name: '친구가 찍을 내 QR' })).toBeVisible();
  expect(server).toMatchObject({ nickname: '사과 도둑', showDepartment: false });
  await expect(page.locator('.invite')).not.toContainText('구글이름');
});

test('QR에는 친구 추가 주소가 들어 있고, 닫았다 열어도 그대로이고, 새로 만들면 바뀐다', async ({ page }) => {
  await signedIn(page);
  await page.addInitScript(() => {
    delete Navigator.prototype.share;
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (text) => { window.copied = text; } } });
  });
  const server = await serveFriends(page, { nickname: '누티' });
  await openTab(page);
  const card = page.getByRole('button', { name: /내 QR 보여 주기/ });
  const drawn = page.locator('.qr path');
  const expected = (n) => encode(`http://localhost:5180/friend.html#${CODE}${n}`, { ecc: 'H', border: 4 }).data
    .flatMap((row, y) => row.flatMap((dark, x) => dark ? [`M${x} ${y}h1v1h-1z`] : [])).join('');
  await card.click();
  await expect(drawn).toHaveAttribute('d', expected(1));
  await expect(page.locator('.invite-left')).toHaveText(/^(10:00|9:5\d) 남았어요$/);

  // 돌아가면 그사이 생긴 친구가 보인다
  server.friends = people;
  await button(page, '뒤로').click();
  await expect(page.locator('.friends li')).toHaveCount(2);
  await card.click();
  await expect(drawn).toHaveAttribute('d', expected(1));
  await button(page, '새로 만들기').click();
  await expect(drawn).toHaveAttribute('d', expected(2));
  await button(page, '링크 보내기').click();
  await expect(page.locator('.toast')).toHaveText('링크를 복사했어요');
  expect(await page.evaluate(() => window.copied)).toBe(`http://localhost:5180/friend.html#${CODE}2`);
});

test('시간이 지난 내 QR은 숨기고 새로 만들게 한다', async ({ page }) => {
  await signedIn(page);
  const server = await serveFriends(page, { nickname: '누티', seconds: 2 });
  await openTab(page);
  await page.getByRole('button', { name: /내 QR 보여 주기/ }).click();
  await expect(page.locator('.qr')).toBeVisible();
  await expect(page.getByText('10분이 지나서')).toBeVisible();
  await expect(page.locator('.qr')).toHaveCount(0);
  server.seconds = 600;
  await button(page, '새로 만들기').click();
  await expect(page.locator('.qr')).toBeVisible();
});

test('QR을 찍고 누르면 친구가 되고 친구 목록으로 간다', async ({ page }) => {
  await signedIn(page);
  const server = await serveFriends(page, { nickname: '누티' });
  await page.goto(`/friend.html#${CODE}`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('사과도둑님과 친구가 될까요?');
  expect(server.calls).not.toContain('POST ');
  await button(page, '친구 하기').click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('사과도둑님과 친구가 됐어요!');
  await link(page, '친구 목록 보기').click();
  await expect(page.locator('.friends li')).toHaveText(['사과도둑']);
});

test('별명이 없으면 정한 다음 친구가 된다', async ({ page }) => {
  await signedIn(page);
  const server = await serveFriends(page);
  await page.goto(`/friend.html#${CODE}`);
  await button(page, '친구 하기').click();
  await page.getByLabel('별명', { exact: true }).fill('달래강');
  await page.getByText('학과도 보여 주기').click();
  await button(page, '이 별명으로 할게요').click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('사과도둑님과 친구가 됐어요!');
  expect(server).toMatchObject({ nickname: '달래강', showDepartment: true });
});

test('내 QR, 이미 친구, 쓸 수 없는 QR, 끊긴 인터넷을 구분해 알려 준다', async ({ page }) => {
  await signedIn(page);
  const server = await serveFriends(page, { nickname: '누티', inviter: { nickname: '누티', relation: 'ME' } });
  const title = page.getByRole('heading', { level: 1 });
  await page.goto(`/friend.html#${CODE}`);
  await expect(title).toHaveText('내 QR이에요');
  await expect(button(page, '친구 하기')).toHaveCount(0);

  server.inviter = { nickname: '사과도둑', relation: 'FRIEND' };
  await page.reload();
  await expect(title).toHaveText('사과도둑님과 이미 친구예요');

  server.status['POST /invite/look'] = 'down';
  await page.reload();
  await expect(title).toHaveText('초대장을 열지 못했어요');
  server.status = {};
  await button(page, '다시 시도').click();
  await expect(title).toHaveText('사과도둑님과 이미 친구예요');

  // 같은 탭에서 다른 QR 을 열어도 새로 읽는다
  await page.goto('/friend.html#old');
  await expect(title).toHaveText('쓸 수 없는 QR이에요');
  await page.goto('/friend.html');
  await expect(page.getByRole('tab', { name: '친구' })).toHaveAttribute('aria-selected', 'true');
});

test('친구 목록을 못 읽으면 다시 시도할 수 있다', async ({ page }) => {
  await signedIn(page);
  const server = await serveFriends(page, { nickname: '누티', friends: people, status: { 'GET ': 'down' } });
  await openTab(page);
  await expect(page.getByText('친구 목록을 불러오지 못했어요.')).toBeVisible();
  server.status = {};
  await button(page, '다시 시도').click();
  await expect(page.locator('.friends li')).toHaveCount(2);
});

test('둘러보는 사람에게는 로그인을 권한다', async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem('knutips.guest', '1'));
  const server = await serveFriends(page);
  await openTab(page);
  await expect(page.getByText('로그인하면 친구를 만들 수 있어요')).toBeVisible();
  expect(server.calls).toEqual([]);
  await page.goto(`/friend.html#${CODE}`);
  await expect(page.getByText('로그인하면 친구의 초대장을 열 수 있어요.')).toBeVisible();
  await button(page, '로그인 없이 둘러보기').click();
  await expect(page.locator('#categories')).toBeVisible();
});

test('로그인하지 않고 QR을 찍으면 로그인한 뒤 그 초대장으로 돌아온다', async ({ page }) => {
  test.skip(!process.env.VITE_GOOGLE_CLIENT_ID, '구글 클라이언트 ID를 지정한 테스트 빌드에서 실행');
  await serveMembers(page);
  await serveGoogle(page);
  await serveFriends(page, { nickname: '누티' });
  await page.addInitScript(() => sessionStorage.setItem('knutips.introSeen', '1'));
  await page.goto(`/friend.html#${CODE}`);
  await button(page, '테스트 로그인 A').click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('사과도둑님과 친구가 될까요?');
});

test('로그인이 끝났으면 다시 로그인하게 한다', async ({ page }) => {
  await signedIn(page);
  await serveFriends(page, { status: { 'POST /invite/look': 401, 'GET ': 401 } });
  await page.goto(`/friend.html#${CODE}`);
  await expect(page.getByText('로그인하면 친구의 초대장을 열 수 있어요.')).toBeVisible();
  expect(new URL(page.url()).hash).toBe(`#${CODE}`);
});

test('좁은 화면과 영어에서도 넘치지 않고 누르는 곳이 충분히 크다', async ({ page }) => {
  await signedIn(page);
  await page.setViewportSize({ width: 360, height: 640 });
  await page.addInitScript(() => localStorage.setItem('knutips.locale', 'en'));
  await serveFriends(page, { nickname: 'WWWWWWWWWW', friends: people, inviter: { nickname: 'WWWWWWWWWW', relation: 'STRANGER' } });
  const check = async () => {
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    expect(await page.evaluate(() => [...document.querySelectorAll('.sheet button, .friend .button, .friend .later')].filter((node) => node.getBoundingClientRect().height < 44).map((node) => node.textContent))).toEqual([]);
  };
  await page.goto(`/friend.html#${CODE}`);
  await expect(button(page, 'Add friend')).toBeVisible();
  await check();
  await page.goto('/friend.html');
  await expect(page.locator('.friends li')).toHaveCount(2);
  await check();
  await page.getByRole('button', { name: /Show my QR code/ }).click();
  await expect(page.locator('.qr')).toBeVisible();
  await check();
});

const photo = (locator) => expect(locator).toHaveAttribute('src', /^data:image\/png/).then(() => locator.getAttribute('src'));

test('친구마다 입은 옷이 다른 누티로 보이고, 모르는 옷은 기본 누티로 보인다', async ({ page }) => {
  await signedIn(page);
  const wears = [{ hat: 'beret', top: 'varsity' }, { extra: 'glasses' }, { hat: 'beret', top: 'varsity' }, { hat: 'crown', top: 'beret' }, undefined];
  await serveFriends(page, { nickname: '누티', friends: wears.map((wear, id) => ({ id, nickname: `친구${id}`, department: null, wear })) });
  await openTab(page);
  const [beret, glasses, same, unknown, none] = await Promise.all(wears.map((_, i) => photo(page.locator('.friends img').nth(i))));
  expect(same).toBe(beret);
  expect(none).toBe(unknown);
  expect(new Set([beret, glasses, none]).size).toBe(3);
});

test('초대장에는 상대의 누티가, 친구가 되면 두 누티와 별명이 나온다', async ({ page }) => {
  await signedIn(page);
  await page.addInitScript(() => localStorage.setItem('knutips.google.me.village', JSON.stringify({ closet: ['glasses'], wear: { extra: 'glasses' } })));
  await serveFriends(page, { inviter: { nickname: '사과도둑', relation: 'STRANGER', wear: { hat: 'beret' } } });
  await page.goto(`/friend.html#${CODE}`);
  const theirs = await photo(page.locator('.stage img'));
  await button(page, '친구 하기').click();
  await expect.poll(() => page.locator('.stage img').getAttribute('src')).not.toBe(theirs); // 별명을 정할 때는 내 누티
  await page.getByLabel('별명', { exact: true }).fill('달래강');
  await button(page, '이 별명으로 할게요').click();
  await expect(page.locator('figcaption')).toHaveText(['사과도둑', '달래강']);
  expect(await photo(page.locator('.stage img').first())).toBe(theirs);
  await photo(page.locator('.stage img').last());
});

test('3D를 그리지 못하는 기기에서는 기본 누티로 친구가 된다', async ({ page }) => {
  await signedIn(page);
  await page.addInitScript(() => { HTMLCanvasElement.prototype.getContext = () => null; });
  await serveFriends(page, { nickname: '누티', inviter: { nickname: '사과도둑', relation: 'STRANGER', wear: { hat: 'beret' } } });
  const failed = page.waitForEvent('console', (message) => message.type() === 'error' && message.text().includes('WebGL'));
  await page.goto(`/friend.html#${CODE}`);
  await failed;
  await expect(page.locator('.stage img')).toHaveAttribute('src', /nuti-wave\.webp$/);
  await button(page, '친구 하기').click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('사과도둑님과 친구가 됐어요!');
});
