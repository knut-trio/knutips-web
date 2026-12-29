import { test, expect } from './fixtures.js';

const notice = { type: 'NOTICE', id: '1', title: '고래 장학금 신청 안내', url: 'https://www.ut.ac.kr/notice?nttId=1', deadline: '2027-01-13', targetUnknown: false, score: 0.7 };
const tip = { type: 'TIP', id: 'facility-05', title: '테크노관 2층 프린터', url: null, deadline: null, targetUnknown: false, score: 0.6 };
const answered = { status: 'ANSWERED', answer: '1월 13일까지 신청해요.\n통합정보시스템에서 해요.', sources: [notice, tip] };

// 추천은 따로 정하지 않으면 비워 둔다
test.beforeEach(({ page }) => page.route('**/api/picks', (route) => route.fulfill({ json: [] })));

// 실제 AI 대신 정해 둔 답을 준다. 보낸 내용은 sent 에 모은다
async function answerWith(page, reply, status = 200) {
  const sent = [];
  await page.route('**/api/chat', async (route) => {
    sent.push(route.request().postDataJSON());
    await route.fulfill({ status, json: reply });
  });
  return sent;
}

async function ask(page, question) {
  await page.getByRole('textbox', { name: '질문' }).fill(question);
  await page.getByRole('button', { name: '보내기' }).click();
}

test('메뉴에서 챗봇을 열고 질문하면 답과 원문 링크가 나온다', async ({ page }) => {
  const sent = await answerWith(page, answered);
  await page.goto('/map.html');
  await page.locator('.nav').getByRole('link', { name: '챗봇' }).click();
  await expect(page).toHaveURL(/chat\.html$/);
  await expect(page.locator('.nav [aria-current]')).toHaveText('챗봇');

  await ask(page, '장학금 언제까지야?');
  const log = page.getByRole('log');
  await expect(log).toContainText('장학금 언제까지야?');
  await expect(log).toContainText('통합정보시스템에서 해요.');
  await expect(log.getByRole('link', { name: '고래 장학금 신청 안내' })).toHaveAttribute('href', notice.url);
  await expect(log).toContainText('2027년 1월 13일 마감');
  await expect(log).toContainText('틀릴 수 있어요');
  await expect(page.getByRole('textbox', { name: '질문' })).toHaveValue('');
  expect(sent).toEqual([{ question: '장학금 언제까지야?' }]);
});

test('꿀팁을 보고 돌아와도 대화가 남아 있다', async ({ page }) => {
  await answerWith(page, answered);
  await page.goto('/chat.html');
  await ask(page, '프린트 어디서 해?');
  await page.getByRole('link', { name: '테크노관 2층 프린터' }).click();
  await expect(page).toHaveURL(/tip\.html\?id=facility-05$/);
  await page.getByRole('link', { name: '뒤로' }).click();
  await expect(page.getByRole('log')).toContainText('프린트 어디서 해?');
  await expect(page.getByRole('log')).toContainText('1월 13일까지 신청해요.');
});

test('내 정보를 넣으면 질문과 함께 보내고 이 탭에서만 기억한다', async ({ page, context }) => {
  const sent = await answerWith(page, answered);
  await page.goto('/chat.html');
  await page.getByLabel('학생 상태').selectOption({ label: '휴학생' });
  await page.getByLabel('학년').selectOption({ label: '3학년' });
  await page.getByLabel('학과').fill(' 컴퓨터학부 ');
  await page.getByRole('button', { name: '저장' }).click();
  await expect(page.locator('.student-summary')).toContainText('휴학생 · 3학년 · 컴퓨터학부');

  await page.reload();
  await expect(page.locator('.student-summary')).toContainText('휴학생 · 3학년 · 컴퓨터학부');
  await ask(page, '복학은?');
  await expect.poll(() => sent).toEqual([{ question: '복학은?', status: 'ON_LEAVE', grade: 3, department: '컴퓨터학부' }]);

  const other = await context.newPage();
  await other.goto('/chat.html');
  await expect(other.getByLabel('학생 상태')).toHaveValue('');
});

test('내 정보는 건너뛰었다가 나중에 넣을 수 있다', async ({ page }) => {
  await page.goto('/chat.html');
  await page.getByRole('button', { name: '건너뛰기' }).click();
  await expect(page.getByLabel('학년')).toHaveCount(0);
  await page.getByRole('button', { name: '내 정보 넣기' }).click();
  await expect(page.getByLabel('학년')).toBeVisible();
});

test('예시 질문을 누르면 바로 묻고, 답을 기다리는 동안은 또 보낼 수 없다', async ({ page }) => {
  let finish;
  await page.route('**/api/chat', async (route) => {
    await new Promise((resolve) => { finish = resolve; });
    await route.fulfill({ json: answered });
  });
  await page.goto('/chat.html');
  await page.getByRole('button', { name: '밤새 공부할 곳 있어?' }).click();
  await expect(page.getByRole('log')).toContainText('자료를 찾고 있어요');
  await page.getByRole('textbox', { name: '질문' }).fill('또 질문');
  await expect(page.getByRole('button', { name: '보내기' })).toBeDisabled();
  finish();
  await expect(page.getByRole('log')).toContainText('1월 13일까지 신청해요.');
  await expect(page.getByRole('button', { name: '보내기' })).toBeEnabled();
});

test('찾지 못하면 그대로 알려 주고 AI 안내는 붙이지 않는다', async ({ page }) => {
  await answerWith(page, { status: 'NOT_FOUND', answer: '모아 둔 꿀팁과 공지에서 찾지 못했어요.', sources: [] });
  await page.goto('/chat.html');
  await ask(page, '총장님 이름은?');
  await expect(page.getByRole('log')).toContainText('찾지 못했어요');
  await expect(page.getByRole('log').getByRole('link')).toHaveCount(0);
  await expect(page.getByRole('log')).not.toContainText('틀릴 수 있어요');
});

test('연결되지 않으면 알려 주고 다시 물을 수 있다', async ({ page }) => {
  await answerWith(page, {}, 503);
  await page.goto('/chat.html');
  await ask(page, '휴학하려면?');
  await expect(page.getByRole('log')).toContainText('지금은 답할 수 없어요');
  await page.unroute('**/api/chat');
  await answerWith(page, answered);
  await page.getByRole('button', { name: '다시 묻기' }).click();
  await expect(page.getByRole('log')).toContainText('1월 13일까지 신청해요.');
  await expect(page.getByRole('log').getByText('휴학하려면?')).toHaveCount(1);
});

test('빈 질문은 보내지 않고, 긴 내용도 화면을 넘치지 않는다', async ({ page }) => {
  const long = '아주긴제목'.repeat(30);
  const sent = await answerWith(page, { ...answered, answer: long, sources: [{ ...notice, title: long }] });
  await page.goto('/chat.html');
  await expect(page.getByRole('button', { name: '보내기' })).toBeDisabled();
  await ask(page, 'ㅋ'.repeat(250));
  await expect(page.getByRole('log')).toContainText(long);
  expect(sent[0].question).toHaveLength(200);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
});

// 오늘의 추천에 나올 공지를 정해 둔다
async function pickWith(page, reply, status = 200) {
  const sent = [];
  await page.route('**/api/picks', async (route) => {
    sent.push(route.request().postDataJSON());
    await route.fulfill({ status, json: reply });
  });
  return sent;
}

test('묻지 않아도 마감이 가까운 공지와 오늘의 꿀팁을 보여 준다', async ({ page }) => {
  await pickWith(page, [{ ...notice, targetUnknown: true }]);
  await page.goto('/chat.html');
  const picks = page.getByRole('region', { name: '오늘의 추천' });
  await expect(picks.getByRole('link', { name: '고래 장학금 신청 안내' })).toHaveAttribute('href', notice.url);
  await expect(picks).toContainText('2027년 1월 13일 마감');
  await expect(picks).toContainText('대상은 원문에서 확인해요');
  await expect(picks.getByRole('link')).toHaveCount(2);
  await picks.getByRole('link').last().click();
  await expect(page).toHaveURL(/tip\.html\?id=/);
});

test('내 정보를 넣으면 추천도 다시 고르고, 질문하면 추천이 비켜 준다', async ({ page }) => {
  const sent = await pickWith(page, [notice]);
  await answerWith(page, answered);
  await page.goto('/chat.html');
  await page.getByLabel('학년').selectOption({ label: '3학년' });
  await page.getByRole('button', { name: '저장' }).click();
  await expect.poll(() => sent.at(-1)).toEqual({ grade: 3 });
  await ask(page, '장학금?');
  await expect(page.getByRole('region', { name: '오늘의 추천' })).toHaveCount(0);
});

test('오늘의 꿀팁은 고른 관심사에서 날마다 다르게 나온다', async ({ page }) => {
  await pickWith(page, []);
  await page.addInitScript(() => localStorage.setItem('knutips.guest.interests', '["dorm","hackathon"]'));
  const seen = [];
  for (const day of ['2027-01-04', '2027-01-05']) {
    await page.clock.setFixedTime(new Date(`${day}T09:00:00+09:00`));
    await page.goto('/chat.html');
    const link = page.getByRole('region', { name: '오늘의 추천' }).getByRole('link');
    await expect(link).toHaveAttribute('href', /tip\.html\?id=dorm-/);
    seen.push(await link.getAttribute('href'));
  }
  expect(seen[0]).not.toBe(seen[1]);
});

test('공지를 받지 못해도 꿀팁은 추천한다', async ({ page }) => {
  await pickWith(page, {}, 500);
  await page.goto('/chat.html');
  await expect(page.getByRole('region', { name: '오늘의 추천' }).getByRole('link')).toHaveCount(1);
});
