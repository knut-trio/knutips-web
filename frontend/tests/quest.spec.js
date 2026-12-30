import { test, expect } from './fixtures.js';
import campusData from '../public/data/buildings.json' with { type: 'json' };
import categories from '../public/data/categories.json' with { type: 'json' };
import quest from '../public/data/quest.json' with { type: 'json' };
import tips from '../public/data/tips.json' with { type: 'json' };

const { buildings } = campusData;
const BASE = ['e3', 'e5', 'e6', 'e7', 'e8', 'e12', 'e13', 'e14', 'e16', 'e17', 'e18', 'w3', 'w5', 'w6', 'w7', 'w10', 'w11', 'w16', 'w19', 'w20'];
const KEY = 'knutips.quest.guest';
const stored = (page, key = KEY) => page.evaluate((name) => JSON.parse(localStorage.getItem(name)), key);
const button = (page, name) => page.getByRole('button', { name, exact: true });
const stampLink = (page, id) => page.locator(`.stamp[href$="?stamp=${id}"]`);

async function startTutorial(page) {
  await page.goto('/quest.html');
  await button(page, '처음이에요').click();
  await expect(page.locator('.stamp')).toHaveCount(6);
}

async function getStamp(page, id, answer = '맞아요') {
  await stampLink(page, id).click();
  if (id === 'check') await page.locator('.picks a').first().click();
  await button(page, '다녀왔어요').click();
  if (id !== 'student-id') await button(page, answer).click();
}

// wrong: 틀리게 답할 문제의 수
async function takeTest(page, wrong) {
  const { questions } = (await stored(page)).test;
  for (const [index, { kind, building, options }] of questions.entries()) {
    await expect(page.locator('.count')).toHaveText(`문제 ${index + 1} / 5`);
    if (kind === 'map') await button(page, '번호로 고르기').click();
    const id = index < wrong ? options.find((item) => item !== building) : building;
    await page.locator(`[data-building="${id}"]`).click();
    await expect(page.locator('.where')).toContainText(buildings.find((item) => item.id === building).name);
    await page.locator('.next').click();
  }
}

async function startTest(page) {
  await page.goto('/quest.html');
  await button(page, '좀 알아요').click();
  await expect(page).toHaveURL(/quest-test\.html$/);
  await expect(page.locator('.ask')).toBeVisible();
}

test('스탬프와 미니 게임이 있는 꿀팁을 가리킨다', () => {
  const cards = categories.flatMap((category) => category.topics).flatMap((topic) => topic.cards).map(({ image }) => image);
  expect(quest.stamps.map(({ id }) => id)).toEqual(['student-id', 'wifi', 'cafeteria', 'library', 'printer', 'check']);
  for (const id of [...quest.stamps.flatMap(({ tip }) => tip ?? []), ...quest.games.flatMap((game) => game.tips)]) expect(cards).toContain(id);
  for (const { show, tip } of quest.stamps) if (show) expect(tips[tip][show]).toBeTruthy();
  for (const step of quest.games.flatMap(({ steps }) => steps)) if (step.kind === 'choice') expect(step.options.filter(({ right }) => right), step.ask).toHaveLength(1);
});

// 미니 게임의 답은 꿀팁에서 가져왔다. 꿀팁이 바뀌면 quest.json 도 함께 고친다.
test('미니 게임의 시간과 장소가 꿀팁과 같다', () => {
  const text = (id) => JSON.stringify(tips[id]);
  expect(tips['facility-09'].time).toBe('09:00~16:00');
  expect(tips['facility-01'].time).toBe('09:00~18:00');
  expect(tips['facility-08'].time).toBe('09:00~18:00 · 점심 12:00~13:00');
  expect(text('facility-10')).toContain('신한은행과 국민은행 ATM이 대학원 건물 앞에 있어요.');
  expect(text('facility-11')).toContain('종합강의관 1층 자동증명발급기는 수수료가 없어요.');
  expect(text('facility-01')).toContain('컬러 인쇄');
  expect(text('life-01')).toContain('등록한 뒤 기기를 껐다 켜면 쓸 수 있어요.');
  expect(text('life-02')).toContain('QR은 2분마다 새로 만들어져요.');
  expect(text('life-03')).toContain('통학버스 승차권');
});

test('문제로 내는 시설은 기본 건물 한 곳에만 있고 주의할 점이 없다', () => {
  const places = buildings.flatMap((building) => [...building.floors.flatMap((floor) => floor.facilities), ...(building.unknownFloor ?? [])].map((facility) => ({ building: building.id, ...facility })));
  const quiz = places.filter((facility) => facility.quiz);
  expect(quiz).toHaveLength(15);
  for (const { name, building, caution } of quiz) {
    expect(places.filter((facility) => facility.name === name), name).toHaveLength(1);
    expect(BASE, name).toContain(building);
    expect(caution, name).toBeUndefined();
  }
});

test('스탬프는 새로고침해도 남고, 4개면 마칠 수 있고, 6개면 완료 화면이 나온다', async ({ page }) => {
  await startTutorial(page);
  await getStamp(page, 'student-id');
  await expect(stampLink(page, 'student-id')).toContainText('찍었어요');
  await page.reload();
  await expect(page.locator('.stamp-count')).toHaveText('1 / 6');
  await getStamp(page, 'library');
  await getStamp(page, 'wifi');
  await expect(page.locator('.stamp-count')).toHaveText('3 / 6');
  await expect(button(page, '튜토리얼 마치기')).toHaveCount(0);
  await getStamp(page, 'printer');
  await expect(button(page, '튜토리얼 마치기')).toBeVisible();
  await getStamp(page, 'cafeteria');
  await getStamp(page, 'check');
  await expect(page.getByRole('heading', { name: '튜토리얼 완료!' })).toBeVisible();
  await page.reload();
  await button(page, '누티 키우기').click();
  await expect(page.locator('.toast')).toHaveText('누티 키우기는 준비 중이에요');
  await page.goto('/');
  await button(page, '로그인 없이 둘러보기').click();
  await expect(page.locator('#quest')).toContainText('튜토리얼 완료');
});

test('4개로 마친 뒤에도 스탬프판을 다시 볼 수 있다', async ({ page }) => {
  await startTutorial(page);
  for (const id of ['student-id', 'wifi', 'library', 'printer']) await getStamp(page, id);
  await button(page, '튜토리얼 마치기').click();
  await expect(page.getByRole('heading', { name: '튜토리얼 완료!' })).toBeVisible();
  await page.getByRole('link', { name: '스탬프판 보기' }).click();
  await expect(page.locator('.stamp-count')).toHaveText('4 / 6');
  await expect(button(page, '튜토리얼 마치기')).toHaveCount(0);
});

test('달라졌어요를 골라도 스탬프가 찍히고 답은 이 기기에만 남는다', async ({ page }) => {
  const sent = [];
  page.on('request', (request) => { if (request.method() !== 'GET') sent.push(request.url()); });
  await startTutorial(page);
  await stampLink(page, 'cafeteria').click();
  await button(page, '다녀왔어요').click();
  await expect(page.locator('.facts')).toContainText(tips['facility-12'].time);
  await page.reload();
  const [yes, no] = await Promise.all(['맞아요', '달라졌어요'].map((name) => button(page, name).boundingBox()));
  expect([yes.width, yes.height]).toEqual([no.width, no.height]);
  await button(page, '달라졌어요').click();
  await button(page, '시간').click();
  await expect(page.locator('.toast')).toHaveText('알려 줘서 고마워요');
  await expect(stampLink(page, 'cafeteria')).toContainText('찍었어요');
  expect((await stored(page)).answers).toEqual([{ stamp: 'cafeteria', tip: 'facility-12', answer: 'changed', reason: 'time', at: expect.any(String) }]);
  expect(sent).toEqual([]);
});

test('꿀팁 확인은 확인한 지 오래된 편의시설 꿀팁 3개를 보여 주고, 다시 열어도 같다', async ({ page }) => {
  const pool = categories.find(({ id }) => id === 'facility').topics.flatMap((topic) => topic.cards).filter(({ image }) => tips[image].place && tips[image].checked);
  const oldest = pool.map(({ image }) => tips[image].checked).sort().slice(0, 3);
  await startTutorial(page);
  await stampLink(page, 'check').click();
  await expect(page.locator('.picks a')).toHaveCount(3);
  const { picks } = await stored(page);
  expect(picks.map((id) => tips[id].checked)).toEqual(oldest);
  const shown = await page.locator('.picks a').allTextContents();
  await button(page, '나중에 할래요').click();
  await stampLink(page, 'check').click();
  await expect(page.locator('.picks a')).toHaveText(shown);
});

test('5문제의 정답 건물이 겹치지 않고 지도 3개, 시설 2개다', async ({ page }) => {
  await startTest(page);
  for (let round = 0; round < 12; round += 1) {
    const { questions } = (await stored(page)).test;
    expect(questions.map(({ kind }) => kind).sort()).toEqual(['facility', 'facility', 'map', 'map', 'map']);
    expect(new Set(questions.map(({ building }) => building)).size).toBe(5);
    for (const { kind, building, options, facility } of questions) {
      expect(new Set(options).size).toBe(4);
      expect(options).toContain(building);
      for (const id of options) expect(BASE).toContain(id);
      if (kind === 'facility') expect(buildings.find(({ id }) => id === building).floors.flatMap((floor) => floor.facilities)[facility].quiz).toBe(true);
    }
    await page.evaluate((name) => localStorage.removeItem(name), KEY);
    await page.reload();
    await expect(page.locator('.ask')).toBeVisible();
  }
});

test('지도 문제에는 이름만 묻고 번호를 쓰지 않으며, 지도를 누르면 답이 된다', async ({ page }) => {
  await startTest(page);
  const question = { kind: 'map', building: 'w20', options: ['w20', 'e8', 'w5', 'e14'] };
  await page.evaluate(([name, first]) => {
    const value = JSON.parse(localStorage.getItem(name));
    const rest = value.test.questions.filter(({ building }) => building !== first.building).slice(0, 4);
    localStorage.setItem(name, JSON.stringify({ ...value, test: { questions: [first, ...rest], answers: [], step: 0 } }));
  }, [KEY, question]);
  await page.reload();
  await expect(page.locator('.ask')).toHaveText('중앙도서관을 찾아 눌러 보세요');
  await expect(page.locator('.quest-main')).not.toContainText('W20');
  await expect(page.locator('.map-source')).toContainText('OpenStreetMap');
  await expect(page.locator('.buildings')).toHaveCount(0);
  const map = page.locator('.map-stage canvas');
  await map.scrollIntoViewIfNeeded();
  const { width, height } = await map.boundingBox();
  // 가운데부터 바깥으로 눌러 보며 건물을 하나 고른다
  for (const [x, y] of [[0.5, 0.5], [0.4, 0.5], [0.6, 0.5], [0.5, 0.4], [0.5, 0.6], [0.35, 0.4], [0.65, 0.6]]) {
    if (await page.locator('.where').count()) break;
    await map.click({ position: { x: width * x, y: height * y } });
  }
  await expect(page.locator('.where')).toHaveText('중앙도서관 · W20');
  await page.reload();
  await expect(page.locator('.where')).toHaveText('중앙도서관 · W20');
});

for (const [correct, level, title] of [[4, 'explorer', '캠퍼스 탐험가로 시작해요'], [3, 'freshman', '3곳을 이미 알고 있네요!'], [0, 'freshman', '지금부터 하나씩 알아가요']]) {
  test(`${correct}개를 맞히면 ${level} 결과가 나오고 다시 들어가도 그대로다`, async ({ page }) => {
    await startTest(page);
    const { questions } = (await stored(page)).test;
    await takeTest(page, 5 - correct);
    await expect(page.getByRole('heading', { name: title })).toBeVisible();
    const saved = await stored(page);
    expect(saved.level).toBe(level);
    expect([...saved.found].sort()).toEqual((level === 'explorer' ? [...BASE] : questions.slice(5 - correct).map(({ building }) => building)).sort());
    await expect(button(page, '튜토리얼 해 보기')).toHaveCount(level === 'explorer' ? 0 : 1);
    await page.goto('/quest.html');
    await expect(page.getByRole('heading', { name: title })).toBeVisible();
    if (level === 'explorer') return;
    await button(page, '튜토리얼 해 보기').click();
    await expect(page.locator('.stamp')).toHaveCount(6);
  });
}

test('테스트 중간에 새로고침해도 같은 문제에서 이어진다', async ({ page }) => {
  await startTest(page);
  const { questions } = (await stored(page)).test;
  if (questions[0].kind === 'map') await button(page, '번호로 고르기').click();
  await page.locator(`[data-building="${questions[0].building}"]`).click();
  await page.locator('.next').click();
  const second = await page.locator('.ask').textContent();
  await page.reload();
  await expect(page.locator('.count')).toHaveText('문제 2 / 5');
  await expect(page.locator('.ask')).toHaveText(second);
  expect((await stored(page)).test.questions).toEqual(questions);
});

test('깨진 기록은 처음부터 열리고, 비회원 기록은 계정으로 옮기지 않는다', async ({ page }) => {
  await startTutorial(page);
  await getStamp(page, 'student-id');
  const good = await stored(page);
  await page.evaluate(() => sessionStorage.setItem('knutips.profile', JSON.stringify({ sub: 'student', name: '누티' })));
  await page.goto('/quest.html');
  await button(page, '처음이에요').click();
  await expect(page.locator('.stamp-count')).toHaveText('0 / 6');
  expect((await stored(page)).stamps).toEqual(['student-id']);
  await page.evaluate(() => sessionStorage.removeItem('knutips.profile'));
  for (const broken of ['{', 'null', '[]', '{"version":2}', JSON.stringify({ ...good, stamps: 'wifi' }), JSON.stringify({ ...good, test: { questions: [{}], answers: [], step: 0 } })]) {
    await page.evaluate(([name, value]) => localStorage.setItem(name, value), [KEY, broken]);
    await page.goto('/quest.html');
    await expect(page.getByRole('heading', { name: '학교, 얼마나 알아요?' })).toBeVisible();
  }
});

test('회원 탈퇴를 하면 그 계정의 퀘스트 기록만 지워진다', async ({ page }) => {
  await startTutorial(page);
  await page.evaluate(() => {
    sessionStorage.setItem('knutips.profile', JSON.stringify({ sub: 'student', name: '누티' }));
    localStorage.setItem('knutips.google.student.interests', '[]');
  });
  await startTutorial(page);
  expect(await stored(page, 'knutips.quest.student')).not.toBeNull();
  await page.goto('/profile.html');
  page.once('dialog', (dialog) => dialog.accept());
  await button(page, '회원 탈퇴').click();
  await expect.poll(() => stored(page, 'knutips.quest.student')).toBeNull();
  expect(await stored(page)).not.toBeNull();
});

test('홈 카드를 닫아도 프로필에서 들어간다', async ({ page }) => {
  await page.goto('/');
  await button(page, '로그인 없이 둘러보기').click();
  await expect(page.locator('#quest')).toContainText('시작하기');
  await page.locator('#quest .quest-start').click();
  await button(page, '처음이에요').click();
  await getStamp(page, 'student-id');
  await page.goto('/');
  await expect(page.locator('#quest')).toContainText('1 / 6 이어서 하기');
  await page.locator('#quest-close').click();
  await page.reload();
  await expect(page.locator('#categories')).toBeVisible();
  await expect(page.locator('#quest')).toBeHidden();
  await page.getByRole('link', { name: '프로필', exact: true }).click();
  await page.getByRole('link', { name: '1 / 6 이어서 하기 ›' }).click();
  await expect(page.locator('.stamp-count')).toHaveText('1 / 6');
});

test('미니 게임은 틀려도 다시 고르고, 스탬프 수를 바꾸지 않는다', async ({ page }) => {
  await startTutorial(page);
  await page.getByRole('link', { name: '볼일 한 번에 끝내기' }).click();
  await button(page, '복사실').click();
  await expect(page.locator('.says')).toContainText('다시 골라 볼까요?');
  await expect(button(page, '다음 문제')).toHaveCount(0);
  for (const [answer, next] of [['농협', '다음 문제'], ['13시가 지나면 가요', '다음 문제'], ['신한은행 ATM 쓰기', '게임 끝내기']]) {
    await button(page, answer).click();
    await button(page, next).click();
  }
  await page.locator('.game-tips a').first().click();
  await expect(page).toHaveURL(/tip\.html\?id=facility-07$/);
  await page.goBack();
  await expect(page.getByRole('heading', { name: '이것만 기억해요' })).toBeVisible();
  await page.getByRole('link', { name: '스탬프판으로' }).click();
  await expect(page.locator('.stamp-count')).toHaveText('0 / 6');
  await page.getByRole('link', { name: '폰 준비하기' }).click();
  await button(page, 'WI_KNUT 와이파이').click();
  await expect(page.locator('.says')).toContainText('다른 것을 써요');
  for (const answer of ['모바일 학생증', '페이코 앱', 'WI_KNUT 와이파이']) await button(page, answer).click();
  await expect(button(page, '다음 문제')).toBeVisible();
});

test('누티 파일이 없어도 기존 그림이 나온다', async ({ page }) => {
  await page.route('**/assets/nuti/*', (route) => route.fulfill({ status: 404, body: '' }));
  await page.goto('/quest.html');
  await expect(page.locator('.nuti')).toHaveAttribute('src', /nuti-welcome\.webp$/);
  await expect.poll(() => page.locator('.nuti').evaluate((img) => img.naturalWidth)).toBeGreaterThan(0);
  await expect(page.locator('.nuti')).toHaveAttribute('alt', '');
});

test('여러 크기와 어두운 화면에서 넘치지 않고, 누티와 중요한 단추는 하나씩이다', async ({ page, isMobile }) => {
  test.setTimeout(60_000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/quest.html');
  const base = { version: 1, path: 'tutorial', stamps: ['student-id', 'wifi', 'library', 'printer'], picks: [], answers: [], games: [], tutorialFinishedAt: null, test: null, testFinishedAt: null, correct: null, level: 'freshman', found: [] };
  const now = '2026-12-30T00:00:00.000Z';
  const questions = ['w20', 'e8', 'w5', 'e14', 'e6'].map((building) => ({ kind: 'map', building, options: ['w20', 'e8', 'w5', 'e14'] }));
  const screens = [
    [null, '/quest.html'], [base, '/quest.html'], [base, '/quest.html?stamp=cafeteria'], [base, '/quest.html?stamp=cafeteria&step=ask'], [base, '/quest.html?stamp=check'],
    [base, '/quest.html?game=phone'], [{ ...base, tutorialFinishedAt: now }, '/quest.html'],
    [{ ...base, path: 'test', test: { questions, answers: [], step: 0 } }, '/quest-test.html'], [{ ...base, path: 'test', test: { questions, answers: ['e8'], step: 0 } }, '/quest-test.html'],
    [{ ...base, path: 'test', test: { questions, answers: [], step: 0 }, testFinishedAt: now, correct: 5, level: 'explorer' }, '/quest-test.html'],
  ];
  for (const theme of ['light', 'dark']) {
    for (const width of isMobile ? [360, 390] : [1440]) {
      await page.setViewportSize({ width, height: isMobile ? 844 : 900 });
      for (const [value, url] of screens) {
        await page.evaluate(([name, saved, look]) => {
          localStorage.setItem('theme', look);
          if (saved) localStorage.setItem(name, JSON.stringify(saved)); else localStorage.removeItem(name);
        }, [KEY, value, theme]);
        await page.goto(url);
        await expect(page.locator('.quest-main h1')).toBeVisible();
        expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${url} ${width}`).toBeLessThanOrEqual(0);
        expect(await page.locator('.nuti').count(), url).toBeLessThanOrEqual(1);
        expect(await page.locator('.button.primary').count(), url).toBeLessThanOrEqual(1);
        const small = await page.locator('.quest-main :is(a, button):visible').evaluateAll((all) => all.filter((item) => item.getBoundingClientRect().height < 44).map((item) => item.textContent));
        expect(small, url).toEqual([]);
      }
    }
  }
  expect(errors).toEqual([]);
});
