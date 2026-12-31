import { test, expect } from './fixtures.js';

const firstLogin = async (page) => {
  await page.route('**/api/notices/departments', (route) => route.fulfill({ json: ['컴퓨터공학과'] }));
  await page.addInitScript(() => {
    if (sessionStorage.getItem('signedIn')) return;
    sessionStorage.setItem('signedIn', '1');
    localStorage.setItem('knutips.profile', JSON.stringify({ sub: 'student', name: '누티' }));
  });
  await page.goto('/profile.html');
};
const openAgent = async (page) => {
  await page.goto('/chat.html');
  await expect(page.locator('main.chat')).toBeVisible(); // 로그인했으면 내 정보를 받은 뒤에 화면이 나온다
  const open = page.getByRole('button', { name: '대화 목록 열기' });
  if (await open.isVisible()) await open.click();
  await page.getByRole('button', { name: /^누티/ }).click();
};

test('로그인할 때 넣은 학교 정보와 관심사를 에이전트가 쓴다', async ({ page }) => {
  const sent = [];
  await page.route('**/api/picks', (route) => { sent.push(route.request().postDataJSON()); return route.fulfill({ json: [] }); });
  await firstLogin(page);
  await page.getByLabel('학생 상태').selectOption({ label: '재학생' });
  await page.getByLabel('학년').selectOption({ label: '3학년' });
  await page.getByLabel('학번').selectOption({ label: '09학번' });
  await page.getByLabel('학번').selectOption('2023');
  await page.getByLabel('학과').fill('컴퓨터공학과');
  await page.getByText('장학금', { exact: true }).click();
  await page.getByRole('button', { name: '관심사 저장' }).click();
  await expect(page.locator('#categories')).toBeVisible();

  await openAgent(page);
  await expect(page.locator('.student-summary')).toContainText('재학생 · 3학년 · 23학번 · 컴퓨터공학과');
  const student = { status: 'ENROLLED', grade: 3, entryYear: 2023, department: '컴퓨터공학과' };
  await expect.poll(() => sent.at(-1)).toEqual({ ...student, interests: ['scholar'] });

  const asked = page.waitForRequest('**/api/chat/stream');
  await page.getByLabel('질문', { exact: true }).fill('장학금?');
  await page.getByRole('button', { name: '보내기' }).click();
  expect((await asked).postDataJSON()).toEqual({ question: '장학금?', ...student, interests: ['scholar'] });
});

test('학교 정보는 건너뛰고, 나중에 프로필에서 넣을 수 있다', async ({ page }) => {
  await firstLogin(page);
  await page.getByRole('button', { name: '나중에 할게요' }).click();
  await page.goto('/profile.html');
  await page.getByRole('button', { name: '내 정보', exact: true }).click();
  await page.getByRole('button', { name: '내 정보 넣기' }).click();
  await page.getByLabel('학년').selectOption({ label: '2학년' });
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await page.reload();
  await page.getByRole('button', { name: '내 정보', exact: true }).click();
  await expect(page.locator('.student-summary')).toContainText('2학년');
});

test('탈퇴하면 그 계정의 정보만 모두 지운다', async ({ page }) => {
  await firstLogin(page);
  await page.getByLabel('학년').selectOption({ label: '3학년' });
  await page.getByRole('button', { name: '관심사 저장' }).click();
  await expect(page.locator('#categories')).toBeVisible();
  await page.evaluate(() => {
    localStorage.setItem('knutips.chats.student', JSON.stringify([{ id: '1', at: 1, turns: [{ id: 1, question: '지울 질문' }] }]));
    localStorage.setItem('knutips.google.student.savedTips', '["life-02"]');
    localStorage.setItem('knutips.google.student.village', '{"apples":3}');
    localStorage.setItem('knutips.google.other.savedTips', '["life-02"]');
    localStorage.setItem('savedTips', '["life-02"]');
  });
  await page.goto('/profile.html');
  const left = () => page.evaluate(() => [...Object.keys(localStorage), ...Object.keys(sessionStorage)].filter((key) => key.split('.').includes('student')).length);

  await page.getByRole('button', { name: '설정' }).click();
  page.once('dialog', (dialog) => dialog.dismiss());
  await page.getByRole('button', { name: '회원 탈퇴' }).click();
  expect(await left()).toBeGreaterThan(2);

  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: '회원 탈퇴' }).click();
  await expect(page.getByRole('button', { name: '로그인 없이 둘러보기' })).toBeVisible();
  expect(await left()).toBe(0);
  expect(await page.evaluate(() => [localStorage.getItem('knutips.google.other.savedTips'), localStorage.getItem('savedTips')])).toEqual(['["life-02"]', '["life-02"]']);
});
