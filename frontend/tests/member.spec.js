import { test, expect, serveMembers } from './fixtures.js';
import { serveGoogle } from './google.js';

test.skip(!process.env.VITE_GOOGLE_CLIENT_ID, '구글 클라이언트 ID를 지정한 테스트 빌드에서 실행');

const TIP = '/tip.html?id=facility-01';
const button = (page, name) => page.getByRole('button', { name, exact: true });
const login = (page) => button(page, '테스트 로그인 A').click();
const comeBack = (page) => page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
const copies = (page) => page.evaluate(() => Object.keys(localStorage).filter((key) => /savedTips|interests|student|chats|village|readMail|seenPicks/.test(key)));

// 이미 관심사까지 고른 회원
const member = (savedTips = []) => new Map([['A', { student: { status: 'ENROLLED', grade: 3, department: '컴퓨터공학과', entryYear: 2021 }, interests: ['scholar'], savedTips, data: {} }]]);

async function open(page, members) {
  const device = await serveMembers(page, members);
  await serveGoogle(page);
  await page.addInitScript(() => sessionStorage.setItem('knutips.introSeen', '1'));
  await page.goto('/');
  return device;
}

test('휴대폰에서 찜하고 바꾼 정보가 PC에서도 보인다', async ({ page, browser }) => {
  const members = member();
  await open(page, members);
  await login(page);
  await expect(page.locator('#categories')).toBeVisible();

  const other = await (await browser.newContext()).newPage();
  await other.route(/jsdelivr/, (route) => route.abort());
  await open(other, members);
  await login(other);
  await expect(other.locator('#categories')).toBeVisible();
  await other.goto(TIP);
  await expect(button(other, '저장')).toBeVisible();

  await page.goto(TIP);
  await button(page, '저장').click();
  await expect.poll(() => members.get('A').savedTips).toEqual(['facility-01']);
  await comeBack(other);
  await expect(button(other, '저장함')).toBeVisible();

  await button(other, '저장함').click();
  await expect.poll(() => members.get('A').savedTips).toEqual([]);
  await page.reload();
  await expect(button(page, '저장')).toBeVisible();

  await page.goto('/profile.html');
  await button(page, '내 정보').click();
  await expect(page.locator('.student-summary')).toContainText('재학생 · 3학년 · 21학번 · 컴퓨터공학과');
  await expect(page.locator('.chosen li')).toHaveText(['장학금']);
  await other.context().close();
});

test('서버가 생기기 전에 이 브라우저에 저장한 것은 처음 로그인할 때 옮긴다', async ({ page }) => {
  await page.addInitScript(() => {
    if (localStorage.getItem('knutips.google.A.moved')) return;
    localStorage.setItem('knutips.google.A.savedTips', '["life-02","facility-01"]');
    localStorage.setItem('knutips.google.A.interests', '["dorm"]');
    localStorage.setItem('knutips.student.A', '{"grade":2}');
  });
  const members = new Map();
  await open(page, members);
  await login(page);
  await expect(page.locator('#categories')).toBeVisible();
  expect(members.get('A')).toEqual({ student: { status: null, grade: 2, department: null, entryYear: null }, interests: ['dorm'], savedTips: ['life-02', 'facility-01'], data: {} });
});

test('이미 서버에 있는 정보는 두고 이 브라우저에만 있던 찜을 더한다', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('knutips.google.A.savedTips', '["life-02"]');
    localStorage.setItem('knutips.google.A.interests', '["dorm"]');
  });
  const members = member(['facility-01']);
  await open(page, members);
  await login(page);
  await expect(page.locator('#categories')).toBeVisible();
  expect(members.get('A').savedTips).toEqual(['life-02', 'facility-01']);
  expect(members.get('A').interests).toEqual(['scholar']);
});

test('홈에서 로그인하고 로그아웃한다. 로그아웃하면 이 브라우저에 내 정보를 남기지 않는다', async ({ page }) => {
  const device = await open(page, member(['facility-01']));
  await button(page, '로그인 없이 둘러보기').click();
  await button(page, '로그인').click();
  await login(page);
  await expect(button(page, '로그아웃')).toBeVisible();
  await page.reload();
  await expect(button(page, '로그아웃')).toBeVisible();
  expect(await copies(page)).toHaveLength(3);

  device.down = true;
  await button(page, '로그아웃').click();
  await expect(page.getByRole('status')).toContainText('로그아웃하지 못했어요');
  await expect(button(page, '로그아웃')).toBeVisible();

  device.down = false;
  await button(page, '로그아웃').click();
  await expect(button(page, '로그인 없이 둘러보기')).toBeVisible();
  expect(await copies(page)).toEqual([]);
  expect(device.sub).toBeNull();
});

test('서버에 닿지 못하면 받아 둔 내용을 보여 주고, 저장하지 못한 것을 알린다', async ({ page }) => {
  const device = await open(page, member(['facility-01']));
  await login(page);
  await expect(page.locator('#categories')).toBeVisible();
  device.down = true;
  await page.goto(TIP);
  await button(page, '저장함').click();
  await expect(page.getByRole('status')).toContainText('계정에 저장하지 못했어요');
  device.down = false;
  await page.reload();
  await expect(button(page, '저장함')).toBeVisible();
});

test('다른 기기에서 탈퇴했거나 로그인이 끝났으면 로그아웃된다', async ({ page }) => {
  const members = member();
  await open(page, members);
  await login(page);
  await expect(page.locator('#categories')).toBeVisible();
  members.clear();
  await page.reload();
  await expect(button(page, '로그인 없이 둘러보기')).toBeVisible();
});

test('탈퇴하면 서버에서도 지운다. 지우지 못하면 이 브라우저의 것도 그대로 둔다', async ({ page }) => {
  const members = member(['facility-01']);
  const device = await open(page, members);
  await login(page);
  await expect(page.locator('#categories')).toBeVisible();
  await page.goto('/profile.html');
  await button(page, '설정').click();
  page.on('dialog', (dialog) => dialog.accept());
  device.down = true;
  await button(page, '회원 탈퇴').click();
  await expect(page.getByRole('status')).toContainText('탈퇴하지 못했어요');
  expect(await copies(page)).toHaveLength(3);
  device.down = false;
  await button(page, '회원 탈퇴').click();
  await expect(button(page, '로그인 없이 둘러보기')).toBeVisible();
  expect(members.size).toBe(0);
  expect(await copies(page)).toEqual([]);
});

const answer = (text) => JSON.stringify({ answer: { status: 'TALK', answer: text, sources: [] }, left: 40 }) + '\n';
const villageOf = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('knutips.google.A.village')));

test('챗봇 대화, 사과마을, 읽은 공지가 다른 기기에서도 보이고 지우면 함께 지워진다', async ({ page, browser, isMobile }) => {
  test.skip(isMobile, '대화 목록이 늘 보이는 PC 에서 본다');
  const members = member();
  await page.route('**/api/chat/stream', (route) => route.fulfill({ body: answer('반가워요.') }));
  await open(page, members);
  await login(page);
  await expect(page.locator('#categories')).toBeVisible();
  const other = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ko-KR' })).newPage();
  await other.route(/jsdelivr/, (route) => route.abort());
  await open(other, members);
  await login(other);
  await expect(other.locator('#categories')).toBeVisible();
  await other.goto('/chat.html');

  await page.goto('/chat.html');
  await page.getByLabel('질문', { exact: true }).fill('안녕 누티');
  await button(page, '보내기').click();
  await expect(page.getByRole('log')).toContainText('반가워요.');
  await expect.poll(() => Object.values(members.get('A').data).at(0)?.turns?.[0].answer?.answer).toBe('반가워요.');
  // 쓰던 질문은 지우지 않고 목록만 새로 보여 준다
  await other.getByLabel('질문', { exact: true }).fill('쓰는 중');
  await comeBack(other);
  await button(other, '안녕 누티').click();
  await expect(other.getByRole('log')).toContainText('반가워요.');
  other.on('dialog', (dialog) => dialog.accept());
  await button(other, '안녕 누티 대화 지우기').click();
  await expect.poll(() => members.get('A').data).toEqual({});
  await comeBack(page);
  await expect(button(page, '안녕 누티')).toHaveCount(0);

  members.get('A').data = { village: { apples: 7, items: {}, day: '2026-1-1', left: [], closet: [], wear: {} }, readMail: ['https://a'], seenPicks: ['1'] };
  await page.reload();
  await expect.poll(async () => (await villageOf(page))?.apples).toBe(7);
  expect(await page.evaluate(() => [localStorage.getItem('knutips.google.A.readMail'), localStorage.getItem('knutips.seenPicks.A')])).toEqual(['["https://a"]', '["1"]']);
  await other.context().close();
});

test('이 브라우저에만 있던 대화와 마을도 옮기고, 마을은 더 많이 모은 쪽을 남긴다', async ({ page }) => {
  await page.addInitScript(() => {
    if (localStorage.getItem('knutips.google.A.moved') === '2') return;
    localStorage.setItem('knutips.google.A.moved', '1'); // 찜만 옮긴 적이 있다
    localStorage.setItem('knutips.google.A.village', '{"apples":2,"closet":["padding"]}');
    localStorage.setItem('knutips.google.A.readMail', '["https://b"]');
    localStorage.setItem('knutips.chats.A', JSON.stringify([{ id: 'agent', at: 3, turns: [{ id: 3, question: '휴대폰 질문' }] }]));
  });
  const members = member();
  members.get('A').data = { village: { apples: 5 }, readMail: ['https://a'], 'chat.agent': { id: 'agent', at: 2, turns: [{ id: 2, question: 'PC 질문' }] } };
  await open(page, members);
  await login(page);
  await expect(page.locator('#categories')).toBeVisible();
  const { data } = members.get('A');
  expect([data.village.apples, data.village.closet]).toEqual([2, ['padding']]);
  expect(data.readMail).toEqual(['https://a', 'https://b']);
  expect(data['chat.agent'].turns.map(({ question }) => question)).toEqual(['PC 질문', '휴대폰 질문']);
  await button(page, '로그아웃').click();
  await expect(button(page, '로그인 없이 둘러보기')).toBeVisible();
  expect(await copies(page)).toEqual([]);
});
