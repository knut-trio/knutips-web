import { test, expect } from './fixtures.js';

const notice = { type: 'NOTICE', id: '1', title: '고래 장학금 신청 안내', url: 'https://www.ut.ac.kr/notice?nttId=1', deadline: '2027-01-13', targetUnknown: false, score: 0.7 };
const tip = { type: 'TIP', id: 'facility-05', title: '테크노관 2층 프린터', url: null, deadline: null, targetUnknown: false, score: 0.6 };
const answered = { status: 'ANSWERED', answer: '1월 13일까지 신청해요.\n통합정보시스템에서 해요.', sources: [notice, tip] };

// 추천은 따로 정하지 않으면 비워 둔다
test.beforeEach(({ page }) => page.route('**/api/picks', (route) => route.fulfill({ json: [] })));

// 서버처럼 한 줄에 하나씩 쓴다
const lines = (...items) => items.map((item) => JSON.stringify(item) + '\n').join('');

// 실제 AI 대신 정해 둔 답을 준다. 보낸 내용은 sent 에 모은다
async function answerWith(page, reply, status = 200) {
  const sent = [];
  await page.route('**/api/chat/stream', async (route) => {
    sent.push(route.request().postDataJSON());
    await route.fulfill({ status, body: lines({ step: 'SEARCH' }, { step: 'WRITE' }, { step: 'CHECK' }, { answer: reply }) });
  });
  return sent;
}

// 휴대폰에서는 대화 목록을 열어야 보인다
async function chatList(page) {
  const open = page.getByRole('button', { name: '대화 목록 열기' });
  if (await open.isVisible()) await open.click();
  return page.getByRole('navigation', { name: '대화 목록' });
}

async function openAgent(page) {
  await page.goto('/chat.html');
  await (await chatList(page)).getByRole('button', { name: /^누티/ }).click();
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
  await expect(page.locator('.composer')).toContainText('틀릴 수 있어요');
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
  await openAgent(page);
  await page.getByRole('button', { name: '내 정보 넣기' }).click();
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
  await openAgent(other);
  await expect(other.locator('.student-summary')).toHaveText('내 정보 넣기');
});

test('학과는 공지를 모으는 학과 이름에서 고를 수 있다', async ({ page }) => {
  await page.route('**/api/notices/departments', (route) => route.fulfill({ json: ['컴퓨터공학과', '간호학과'] }));
  await openAgent(page);
  await page.getByRole('button', { name: '내 정보 넣기' }).click();
  await expect(page.getByLabel('학과')).toHaveAttribute('list', 'departments');
  await expect(page.locator('#departments option')).toHaveCount(2);
});

test('내 정보는 눌렀을 때만 묻고, 취소하면 닫힌다', async ({ page }) => {
  await openAgent(page);
  await expect(page.getByLabel('학년')).toHaveCount(0);
  await page.getByRole('button', { name: '내 정보 넣기' }).click();
  await expect(page.getByLabel('학년')).toBeVisible();
  await page.getByRole('button', { name: '취소' }).click();
  await expect(page.getByLabel('학년')).toHaveCount(0);
});

// 서버가 보낸 줄을 하나씩 받게 한다. page.evaluate 로 push(줄) 을 부른다
const slowAnswer = (page) => page.addInitScript(() => {
  const original = window.fetch;
  window.fetch = (url, init) => url === '/api/chat/stream'
    ? Promise.resolve(new Response(new ReadableStream({ start(controller) {
      window.push = (text) => controller.enqueue(new TextEncoder().encode(text));
      window.finish = () => controller.close();
    } })))
    : original(url, init);
});
const push = (page, text) => page.evaluate((value) => window.push(value), text);

test('예시 질문을 누르면 답을 만드는 과정이 보이고, 답이 나오면 사라진다', async ({ page }) => {
  await slowAnswer(page);
  await page.goto('/chat.html');
  await page.getByRole('button', { name: '밤새 공부할 곳 있어?' }).click();
  const log = page.getByRole('log');
  const now = log.locator('[aria-current="step"]');
  await expect(now).toHaveText('자료 찾기');
  await page.getByRole('textbox', { name: '질문' }).fill('또 질문');
  await expect(page.getByRole('button', { name: '보내기' })).toBeDisabled();
  await push(page, lines({ step: 'SEARCH' }, { step: 'WRITE' }));
  await expect(now).toHaveText('답 쓰기');
  await push(page, lines({ step: 'CHECK' }));
  await expect(now).toHaveText('답 확인하기');
  // 한 줄이 나뉘어 와도 이어 붙인다
  const last = lines({ answer: answered });
  await push(page, last.slice(0, 40));
  await push(page, last.slice(40));
  await expect(log).toContainText('1월 13일까지 신청해요.');
  await expect(log).toContainText('참고한 자료');
  await expect(log).not.toContainText('답 확인하기');
  await expect(page.getByRole('button', { name: '보내기' })).toBeEnabled();
});

test('답 없이 연결이 끝나면 다시 물을 수 있다', async ({ page }) => {
  await slowAnswer(page);
  await page.goto('/chat.html');
  await ask(page, '휴학하려면?');
  await push(page, lines({ step: 'SEARCH' }));
  await page.evaluate(() => window.finish());
  await expect(page.getByRole('button', { name: '다시 묻기' })).toBeEnabled();
});

test('기다리는 동안 다른 대화를 열어도 답은 물은 대화에 들어간다', async ({ page }) => {
  await slowAnswer(page);
  await page.goto('/chat.html');
  await ask(page, '휴학하려면?');
  await (await chatList(page)).getByRole('button', { name: '새 대화' }).click();
  await push(page, lines({ answer: answered }));
  await expect(page.getByRole('heading', { name: '무엇을 도와줄까요?' })).toBeVisible();
  await (await chatList(page)).getByRole('button', { name: '휴학하려면?', exact: true }).click();
  await expect(page.getByRole('log')).toContainText('1월 13일까지 신청해요.');
});

test('지난 대화는 다시 열어도 남아 있고, 지울 수 있다', async ({ page }) => {
  await answerWith(page, answered);
  await page.goto('/chat.html');
  await ask(page, '첫 번째 질문');
  await expect(page.getByRole('log')).toContainText('1월 13일까지 신청해요.');
  await (await chatList(page)).getByRole('button', { name: '새 대화' }).click();
  await expect(page.getByRole('heading', { name: '무엇을 도와줄까요?' })).toBeVisible();
  await ask(page, '두 번째 질문');
  await expect(page.getByRole('log')).not.toContainText('첫 번째 질문');
  await expect(page.getByRole('log')).toContainText('1월 13일까지 신청해요.');

  await page.reload();
  await expect(page.getByRole('log')).toContainText('두 번째 질문');
  await (await chatList(page)).getByRole('button', { name: '첫 번째 질문', exact: true }).click();
  await expect(page.getByRole('log')).toContainText('첫 번째 질문');

  page.on('dialog', (dialog) => dialog.accept());
  const list = await chatList(page);
  await list.getByRole('button', { name: '첫 번째 질문 대화 지우기' }).click();
  await expect(list.getByRole('button', { name: '첫 번째 질문', exact: true })).toHaveCount(0);
  await expect(list.getByRole('button', { name: '두 번째 질문', exact: true })).toHaveCount(1);
  await expect(page.locator('.hello')).toBeVisible();
});

test('에이전트는 하나뿐이고, 비워도 목록에 남는다', async ({ page }) => {
  await answerWith(page, answered);
  await openAgent(page);
  await ask(page, '오늘 뭐 해야 해?');
  await expect(page.getByRole('log')).toContainText('1월 13일까지 신청해요.');
  const list = await chatList(page);
  await expect(list.getByRole('button', { name: /^누티/ })).toHaveCount(1);
  await expect(list.getByRole('button', { name: /대화 지우기/ })).toHaveCount(0);
  await list.getByRole('button', { name: /^누티/ }).click();
  page.on('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: '비우기' }).click();
  await expect(page.getByRole('log')).toBeEmpty();
  await expect(page.locator('.chat-bar')).toContainText('누티');
});

test('누티가 새로 챙긴 공지 개수를 보여 주고, 열어 보면 사라진다', async ({ page }) => {
  let picks = [notice, { ...notice, id: '2' }];
  await page.route('**/api/picks', (route) => route.fulfill({ json: picks }));
  await page.goto('/chat.html');
  await expect((await chatList(page)).getByRole('button', { name: '누티 새로 챙긴 공지 2개' })).toBeVisible();
  await page.getByRole('button', { name: /^누티/ }).click();
  await expect(page.locator('.picks')).toContainText('공지 2개');

  picks = [...picks, { ...notice, id: '3' }];
  await (await chatList(page)).getByRole('button', { name: '새 대화' }).click();
  await expect((await chatList(page)).getByRole('button', { name: '누티', exact: true })).toBeVisible();
  await page.reload();
  await expect((await chatList(page)).getByRole('button', { name: '누티 새로 챙긴 공지 1개' })).toBeVisible();
});

test('답을 쓰는 중, 새 답, 답하지 못한 대화를 목록에 점으로 알려 준다', async ({ page }) => {
  let finish;
  await page.route('**/api/chat/stream', async (route) => {
    const status = await new Promise((resolve) => { finish = resolve; });
    await route.fulfill({ status, body: lines({ answer: answered }) });
  });
  const dot = (name) => page.getByRole('navigation', { name: '대화 목록' }).getByRole('img', { name });
  const startNew = async () => (await chatList(page)).getByRole('button', { name: '새 대화' }).click();
  await page.goto('/chat.html');
  await ask(page, '첫 번째 질문');
  await startNew();
  await chatList(page);
  await expect(dot('답을 쓰는 중')).toBeVisible();
  finish(200);
  await expect(dot('새 답이 왔어요')).toBeVisible();
  await page.getByRole('button', { name: '첫 번째 질문', exact: true }).click();
  await chatList(page);
  await expect(dot(/./)).toHaveCount(0);

  await page.getByRole('button', { name: /^누티/ }).click();
  await ask(page, '두 번째 질문');
  await startNew();
  await chatList(page);
  await expect(page.getByRole('button', { name: '누티 답을 쓰는 중' })).toBeVisible();
  finish(500);
  await expect(page.getByRole('button', { name: '누티 답하지 못했어요' })).toBeVisible();
});

test('다른 계정의 대화는 보이지 않는다', async ({ page }) => {
  await answerWith(page, answered);
  await page.goto('/chat.html');
  await ask(page, '손님의 질문');
  await expect(page.getByRole('log')).toContainText('1월 13일까지 신청해요.');
  await page.evaluate(() => sessionStorage.setItem('knutips.profile', JSON.stringify({ sub: 'student', name: '누티' })));
  await page.reload();
  await expect(page.locator('.hello')).toBeVisible();
  await expect((await chatList(page)).getByRole('button', { name: '손님의 질문', exact: true })).toHaveCount(0);
});

test('찾지 못하면 그대로 알려 준다', async ({ page }) => {
  await answerWith(page, { status: 'NOT_FOUND', answer: '모아 둔 꿀팁과 공지에서 찾지 못했어요.', sources: [] });
  await page.goto('/chat.html');
  await ask(page, '총장님 이름은?');
  await expect(page.getByRole('log')).toContainText('찾지 못했어요');
  await expect(page.getByRole('log').getByRole('link')).toHaveCount(0);
});

test('일상 대화는 글만, 날짜로 고른 공지는 올라온 날과 함께 보여 준다', async ({ page }) => {
  await answerWith(page, { status: 'TALK', answer: '저는 누티예요.', sources: [] });
  await page.goto('/chat.html');
  const log = page.getByRole('log');
  await ask(page, '너 머냐');
  await expect(log).toContainText('저는 누티예요.');
  await expect(log.getByRole('link')).toHaveCount(0);
  await page.unroute('**/api/chat/stream');
  await answerWith(page, { status: 'NOTICES', answer: '오늘 올라온 공지는 1개예요.', sources: [{ ...notice, postedOn: '2026-12-30' }] });
  await ask(page, '오늘 올라온 공지가 뭐야?');
  await expect(log).toContainText('오늘 올라온 공지는 1개예요.');
  await expect(log.getByRole('link')).toContainText('12.30 올라옴');
});

test('Enter 로 보내고 Shift+Enter 로 줄을 바꾸고, 한글을 조합하는 중에는 보내지 않는다', async ({ page }) => {
  const sent = await answerWith(page, answered);
  await page.goto('/chat.html');
  const box = page.getByRole('textbox', { name: '질문' });
  await box.fill('첫 줄');
  const before = (await box.boundingBox()).height;
  await box.press('Shift+Enter');
  await box.pressSequentially('둘째 줄');
  expect((await box.boundingBox()).height).toBeGreaterThan(before);
  await box.dispatchEvent('keydown', { key: 'Enter', isComposing: true });
  expect(sent).toHaveLength(0);
  await box.press('Enter');
  await expect.poll(() => sent).toEqual([{ question: '첫 줄\n둘째 줄' }]);
  await expect(box).toHaveValue('');
});

test('이어서 물으면 새 질문이 입력 상자에 가려지지 않고 위로 올라온다', async ({ page }) => {
  await answerWith(page, answered);
  await page.goto('/chat.html');
  for (const question of ['첫째', '둘째', '셋째']) {
    await ask(page, question);
    await expect(page.locator('.turn').last()).toContainText('1월 13일까지 신청해요.');
  }
  const last = page.locator('.turn').last();
  const top = (await last.boundingBox()).y;
  expect(top).toBeGreaterThan(100);
  expect(top).toBeLessThan(200);
  const answer = await last.locator('.bubble').boundingBox();
  expect(answer.y + answer.height).toBeLessThan((await page.locator('.composer').boundingBox()).y);
});

test('답을 복사할 수 있다', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await answerWith(page, answered);
  await page.goto('/chat.html');
  await ask(page, '장학금?');
  await page.getByRole('button', { name: '복사' }).click();
  await expect(page.getByRole('button', { name: '복사했어요' })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(answered.answer);
});

test('연결되지 않으면 알려 주고 다시 물을 수 있다', async ({ page }) => {
  await answerWith(page, {}, 503);
  await page.goto('/chat.html');
  await ask(page, '휴학하려면?');
  await expect(page.getByRole('log')).toContainText('지금은 답할 수 없어요');
  await page.unroute('**/api/chat/stream');
  await answerWith(page, answered);
  await page.getByRole('button', { name: '다시 묻기' }).click();
  await expect(page.getByRole('log')).toContainText('1월 13일까지 신청해요.');
  await expect(page.getByRole('log').getByText('휴학하려면?')).toHaveCount(1);
});

test('질문 횟수를 넘으면 까닭을 알려 주고, 하루 한도가 아니면 다시 물을 수 있다', async ({ page }) => {
  let blocked;
  const devices = new Set();
  await page.route('**/api/chat/stream', (route) => {
    devices.add(route.request().headers()['x-device-id']);
    return route.fulfill({ status: 429, json: blocked });
  });
  await page.goto('/chat.html');
  const log = page.getByRole('log');
  const retry = page.getByRole('button', { name: '다시 묻기' });

  blocked = { limit: 'MINUTE', value: 30 };
  await ask(page, '휴학하려면?');
  await expect(log).toContainText('질문이 조금 빨라요. 30초 뒤에 다시 물어봐 주세요.');
  blocked = { limit: 'BUSY', value: 0 };
  await retry.click();
  await expect(log).toContainText('지금 질문이 많아요.');
  blocked = { limit: 'DAY', value: 50 };
  await retry.click();
  await expect(log).toContainText('오늘 물어볼 수 있는 50번을 모두 썼어요.');
  await expect(retry).toHaveCount(0);

  // 다시 열어도 안내가 남고, 같은 기기로 센다
  await page.reload();
  await expect(log).toContainText('내일 다시 만나요.');
  await ask(page, '복학하려면?');
  await expect(log.getByText('내일 다시 만나요.')).toHaveCount(2);
  expect(devices.size).toBe(1);
  expect([...devices][0]).toMatch(/^[0-9a-f]{32}$/);
});

test('오늘 물어볼 수 있는 횟수가 5번 이하일 때만 남은 횟수를 보여 준다', async ({ page }) => {
  let left = 6;
  await page.route('**/api/chat/stream', (route) => route.fulfill(left < 5
    ? { status: 429, json: { limit: 'DAY', value: 50 } }
    : { body: lines({ answer: answered, left: left-- }) }));
  await page.goto('/chat.html');
  await ask(page, '첫 질문');
  await expect(page.getByRole('log')).toContainText('1월 13일까지 신청해요.');
  await expect(page.locator('.left')).toHaveCount(0);
  await ask(page, '둘째 질문');
  await expect(page.locator('.left')).toHaveText('오늘 5번 더 물어볼 수 있어요.');
  // 다른 탭에서 남은 횟수를 다 썼으면 남은 횟수를 지운다
  await ask(page, '셋째 질문');
  await expect(page.getByRole('log')).toContainText('내일 다시 만나요.');
  await expect(page.locator('.left')).toHaveCount(0);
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
  await openAgent(page);
  const picks = page.getByRole('region', { name: '오늘의 추천' });
  await expect(picks.getByRole('link', { name: '고래 장학금 신청 안내' })).toHaveAttribute('href', notice.url);
  await expect(picks).toContainText('2027년 1월 13일 마감');
  await expect(picks).toContainText('대상은 원문에서 확인해요');
  await expect(picks.getByRole('link')).toHaveCount(2);
  await picks.getByRole('link').last().click();
  await expect(page).toHaveURL(/tip\.html\?id=/);
});

test('남은 날을 보여 주고, 사흘 안에 끝나면 급하다고 표시한다', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-30T00:30:00+09:00'));
  await pickWith(page, ['2026-12-30', '2027-01-02', '2027-01-13'].map((deadline, id) => ({ ...notice, id: String(id), deadline })));
  await openAgent(page);
  await expect(page.locator('.left-days')).toHaveText(['오늘', 'D-3', 'D-14']);
  await expect(page.locator('.left-days.soon')).toHaveCount(2);
});

test('이어서 물으면 바로 앞 질문을 함께 보낸다', async ({ page }) => {
  const sent = await answerWith(page, answered);
  await openAgent(page);
  await ask(page, '휴학하려면 어떻게 해?');
  await expect(page.getByRole('log')).toContainText('1월 13일까지 신청해요.');
  await ask(page, '그거 언제까지야?');
  await expect.poll(() => sent).toEqual([{ question: '휴학하려면 어떻게 해?' }, { question: '그거 언제까지야?', previous: '휴학하려면 어떻게 해?' }]);
});

test('에이전트의 예시 질문은 누르면 바로 묻고, 대화가 시작되면 사라진다', async ({ page }) => {
  await pickWith(page, [notice]);
  const sent = await answerWith(page, answered);
  await openAgent(page);
  await page.getByRole('button', { name: '오늘 올라온 공지가 뭐야?' }).click();
  await expect.poll(() => sent).toEqual([{ question: '오늘 올라온 공지가 뭐야?' }]);
  await expect(page.getByRole('list', { name: '예시 질문' })).toHaveCount(0);
});

test('에이전트에 내 정보를 넣으면 추천도 다시 고르고, 질문해도 추천이 남아 있다', async ({ page }) => {
  const sent = await pickWith(page, [notice]);
  await answerWith(page, answered);
  await openAgent(page);
  await page.getByRole('button', { name: '내 정보 넣기' }).click();
  await page.getByLabel('학년').selectOption({ label: '3학년' });
  await page.getByRole('button', { name: '저장' }).click();
  await expect.poll(() => sent.at(-1)).toEqual({ grade: 3 });
  await ask(page, '장학금?');
  await expect(page.getByRole('log')).toContainText('1월 13일까지 신청해요.');
  await expect(page.getByRole('region', { name: '오늘의 추천' })).toBeVisible();
});

test('오늘의 꿀팁은 고른 관심사에서 날마다 다르게 나온다', async ({ page }) => {
  await pickWith(page, []);
  await page.addInitScript(() => localStorage.setItem('knutips.guest.interests', '["dorm","hackathon"]'));
  const seen = [];
  for (const day of ['2027-01-04', '2027-01-05']) {
    await page.clock.setFixedTime(new Date(`${day}T09:00:00+09:00`));
    await openAgent(page);
    const link = page.getByRole('region', { name: '오늘의 추천' }).getByRole('link');
    await expect(link).toHaveAttribute('href', /tip\.html\?id=dorm-/);
    seen.push(await link.getAttribute('href'));
  }
  expect(seen[0]).not.toBe(seen[1]);
});

test('공지를 받지 못해도 꿀팁은 추천한다', async ({ page }) => {
  await pickWith(page, {}, 500);
  await openAgent(page);
  await expect(page.getByRole('region', { name: '오늘의 추천' }).getByRole('link')).toHaveCount(1);
});
