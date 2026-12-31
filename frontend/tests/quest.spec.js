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
  await expect(page.locator('.stamp')).toHaveCount(6); // 이야기 5개와 내 누티
}

// 답을 고르고 스탬프판으로 돌아온다
async function getStamp(page, id, choice = 0) {
  await stampLink(page, id).click();
  await page.locator('.story-options .option').nth(choice).click();
  await expect(page.locator('.story-after')).toBeVisible();
  await button(page, '스탬프판으로').click();
}

const IDS = ['student-id', 'wifi', 'cafeteria', 'library', 'printer'];
const save = (page, value) => page.evaluate(([name, saved]) => localStorage.setItem(name, JSON.stringify(saved)), [KEY, value]);
const choicesOf = (picks) => Object.fromEntries(IDS.map((id, index) => [id, picks[index]]));
// 엔딩마다 그 엔딩이 나오는 답
const ENDINGS = { legend: [0, 0, 0, 0, 1], grade: [0, 0, 0, 0, 0], people: [0, 1, 1, 0, 1], health: [1, 0, 0, 0, 0], money: [0, 0, 0, 1, 0] };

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

test('이야기마다 답이 두 개이고, 있는 꿀팁과 엔딩을 가리킨다', () => {
  const cards = categories.flatMap((category) => category.topics).flatMap((topic) => topic.cards).map(({ image }) => image);
  const endings = quest.endings.map(({ id }) => id);
  expect(quest.stamps.map(({ id }) => id)).toEqual(IDS);
  expect(endings).toEqual(['legend', 'grade', 'people', 'health', 'money']);
  for (const id of [...quest.stamps.flatMap(({ tips: ids }) => ids), ...quest.games.flatMap((game) => game.tips)]) expect(cards).toContain(id);
  for (const { id, choices, tips: ids } of quest.stamps) {
    expect(choices, id).toHaveLength(2);
    expect(choices[0].ending, id).not.toBe(choices[1].ending);
    for (const { ending } of choices) expect(endings, id).toContain(ending);
    expect(ids.length, id).toBeGreaterThan(0);
  }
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

test('답을 고르면 스탬프가 찍히고 꿀팁을 보거나 저장할 수 있다', async ({ page }) => {
  const sent = [];
  page.on('request', (request) => { if (request.method() !== 'GET') sent.push(request.url()); });
  await startTutorial(page);
  await expect(page.locator('.stamps')).toContainText('다 모으면 만나요');
  await expect(page.locator('.stamps')).not.toContainText('꿀팁 확인');
  await stampLink(page, 'student-id').click();
  const [story] = quest.stamps;
  await expect(page.locator('.says')).toHaveText(story.story);
  const options = page.locator('.story-options .option');
  const [a, b] = await Promise.all([0, 1].map((index) => options.nth(index).boundingBox()));
  expect([a.width, a.height]).toEqual([b.width, b.height]);
  await options.nth(1).click();
  await expect(page.locator('.says')).toHaveText(story.choices[1].after);
  await expect(page.locator('.count')).toHaveText('스탬프를 찍었어요 · 1 / 5');
  await expect(page.getByRole('link', { name: '다음 이야기' })).toBeFocused();
  await page.locator('.game-tips .icon-button').first().click();
  expect(await page.evaluate(() => Object.entries(localStorage).filter(([key]) => key.endsWith('savedTips')).map(([, value]) => JSON.parse(value)))).toEqual([[story.tips[0]]]);
  await page.locator('.game-tips a').first().click();
  await expect(page).toHaveURL(new RegExp(`tip\\.html\\?id=${story.tips[0]}$`));
  await page.goBack();
  await expect(page.locator('.says')).toHaveText(story.choices[1].after);
  await page.reload();
  await expect(page.locator('.story-options')).toHaveCount(0);
  await button(page, '스탬프판으로').click();
  await expect(stampLink(page, 'student-id')).toContainText('찍었어요');
  await expect(page.locator('.stamp-count')).toHaveText('1 / 5');
  expect((await stored(page)).choices).toEqual({ 'student-id': 1 });
  expect(sent).toEqual([]);
});

test('이야기 5개를 이어서 고르면 엔딩 누티가 나오고, 스탬프판 마지막 칸에도 들어간다', async ({ page }) => {
  await startTutorial(page);
  await stampLink(page, 'student-id').click();
  for (const [index, pick] of ENDINGS.people.entries()) {
    await expect(page.locator('h1')).toHaveText(quest.stamps[index].name);
    await page.locator('.story-options .option').nth(pick).click();
    await page.getByRole('link', { name: index < 4 ? '다음 이야기' : '내 누티 만나기' }).click();
  }
  await expect(page.locator('h1')).toHaveText('마당발');
  await expect(page.locator('.nuti')).toHaveAttribute('src', /ending-people\.webp$/);
  await page.reload();
  await expect(page.locator('h1')).toHaveText('마당발');
  await page.getByRole('link', { name: '스탬프판으로 돌아가기' }).click();
  await expect(page.locator('.stamp-count')).toHaveText('5 / 5');
  await expect(page.locator('.notebook-head .nuti')).toBeVisible();
  // 처음 돌아온 때에만 쾅 찍히고, 그다음부터는 찍힌 채로 있다
  const mark = page.getByRole('img', { name: '스탬프를 모두 모았어요' });
  await expect(mark).toBeVisible();
  await expect.poll(() => mark.evaluate((img) => img.naturalWidth)).toBe(900);
  await expect(page.locator('.slam')).toHaveCount(1);
  await page.reload();
  await expect(mark).toBeVisible();
  await expect(page.locator('.slam')).toHaveCount(0);
  await expect(page.locator('.stamp.mine')).toContainText('마당발');
  await expect(page.locator('.stamp.mine .nuti')).toHaveAttribute('src', /ending-people\.webp$/);
  await page.locator('.stamp.mine').click();
  await expect(page.locator('h1')).toHaveText('마당발');
  await page.goto('/');
  await button(page, '로그인 없이 둘러보기').click();
  await expect(page.locator('#quest')).toContainText('튜토리얼 완료');
  await expect(page.locator('#quest .nuti')).toHaveAttribute('src', /ending-people\.webp$/);
  await page.goto('/quest.html');
  await button(page, '처음부터 다시 고르기').click();
  await expect(page.locator('.stamp-count')).toHaveText('0 / 5');
  await expect(page.locator('.complete-mark')).toHaveCount(0);
});

test('답에 따라 다섯 엔딩이 모두 나온다', async ({ page }) => {
  await startTutorial(page);
  const good = await stored(page);
  const seen = {};
  for (let bits = 0; bits < 32; bits += 1) {
    const picks = IDS.map((_, index) => (bits >> index) & 1);
    const kinds = picks.map((pick, index) => quest.stamps[index].choices[pick].ending);
    const count = (id) => kinds.filter((kind) => kind === id).length;
    const all = ['health', 'money', 'grade', 'people'];
    const id = all.every(count) ? 'legend' : all.reduce((best, item) => (count(item) > count(best) ? item : best));
    seen[id] = (seen[id] ?? 0) + 1;
  }
  expect(Object.keys(seen)).toHaveLength(5);
  for (const times of Object.values(seen)) expect(times).toBeGreaterThanOrEqual(4);
  for (const [id, picks] of Object.entries(ENDINGS)) {
    await save(page, { ...good, choices: choicesOf(picks) });
    await page.goto('/quest.html');
    await expect(page.locator('h1')).toHaveText(quest.endings.find((ending) => ending.id === id).name);
    await expect.poll(() => page.locator('.nuti').evaluate((img) => [img.src.split('/').pop(), img.naturalWidth])).toEqual([`ending-${id}.webp`, 560]);
  }
});

test('완료 도장은 다 모을 때마다 한 번만 쾅 찍힌다', async ({ page }) => {
  await startTutorial(page);
  const slam = page.locator('.slam');
  const toBoard = async (count) => {
    await page.getByRole('link', { name: /^스탬프판으로/ }).click();
    await expect(page.locator('.complete-mark')).toBeVisible();
    await expect(slam).toHaveCount(count);
  };
  await save(page, { ...await stored(page), choices: choicesOf(ENDINGS.money) });
  await page.goto('/quest.html');
  await toBoard(1);
  // 내 누티, 다른 누티 유형, 미니 게임을 보고 돌아올 때
  await page.locator('.stamp.mine').click();
  await toBoard(0);
  await page.getByRole('link', { name: '다른 누티 유형 보기' }).click();
  await toBoard(0);
  await page.getByRole('link', { name: '볼일 한 번에 끝내기' }).click();
  for (const [answer, next] of [['농협', '다음 문제'], ['13시가 지나면 가요', '다음 문제'], ['신한은행 ATM 쓰기', '게임 끝내기']]) {
    await button(page, answer).click();
    await button(page, next).click();
  }
  await toBoard(0);
  // 홈, 지도, 챗봇, 프로필에 갔다가 홈 카드로 돌아올 때
  await page.goto('/');
  await button(page, '로그인 없이 둘러보기').click();
  for (const url of ['/', '/map.html', '/chat.html', '/profile.html']) {
    await page.goto(url);
    await page.goto('/');
    await page.locator('#quest a').first().click();
    await toBoard(0);
  }
  // 처음부터 다시 골라 다 모으면 다시 찍힌다
  await page.goto('/quest.html');
  await button(page, '처음부터 다시 고르기').click();
  await expect(page.locator('.stamp-count')).toHaveText('0 / 5');
  await expect(slam).toHaveCount(0);
  await stampLink(page, 'student-id').click();
  for (const name of [...Array(4).fill('다음 이야기'), '내 누티 만나기']) {
    await page.locator('.story-options .option').first().click();
    await page.getByRole('link', { name }).click();
  }
  await toBoard(1);
  await page.locator('.stamp.mine').click();
  await toBoard(0);
});

test('다 모으면 누티 다섯 유형을 사진과 설명으로 구경한다', async ({ page }) => {
  await startTutorial(page);
  const good = await stored(page);
  await expect(page.getByRole('link', { name: '다른 누티 유형 보기' })).toHaveCount(0);
  await page.goto('/quest.html?view=types');
  await expect(page.locator('.notebook')).toBeVisible(); // 다 모으기 전에는 스탬프판이 열린다
  await save(page, { ...good, choices: choicesOf(ENDINGS.money) });
  await page.goto('/quest.html?view=board');
  await page.getByRole('link', { name: '다른 누티 유형 보기' }).click();
  const types = page.locator('.types li');
  await expect(types).toHaveCount(5);
  for (const [index, { id, name, text }] of quest.endings.entries()) {
    await expect(types.nth(index)).toContainText(name);
    await expect(types.nth(index)).toContainText(text);
    await expect.poll(() => types.nth(index).locator('img').evaluate((img) => [img.src.split('/').pop(), img.naturalWidth])).toEqual([`ending-${id}.webp`, 560]);
  }
  await expect(page.locator('.types .mine')).toHaveCount(1);
  await expect(page.locator('.types .mine')).toContainText('알뜰 선배내 누티');
  await page.getByRole('link', { name: '스탬프판으로' }).click();
  await expect(page.locator('.stamp-count')).toHaveText('5 / 5');
  await expect(page.locator('.slam')).toHaveCount(0);
});

test('답을 빠르게 두 번 눌러도 다음 화면으로 넘어가지 않는다', async ({ page }) => {
  await startTutorial(page);
  for (const [id, choice] of [['wifi', 0], ['library', 1]]) {
    await stampLink(page, id).click();
    const { x, y, width, height } = await page.locator('.story-options .option').nth(choice).boundingBox();
    await page.mouse.dblclick(x + width / 2, y + height / 2);
    await expect(page.locator('.story-after')).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`stamp=${id}$`));
    await button(page, '스탬프판으로').click();
  }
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
    await page.goto('/quest.html');
    await expect(page.getByRole('heading', { name: title })).toBeVisible();
    await button(page, '나를 닮은 누티 만나기').click();
    await expect(page.locator('.stamp')).toHaveCount(6); // 이야기 5개와 내 누티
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
  await expect(page.locator('.stamp-count')).toHaveText('0 / 5');
  expect((await stored(page)).choices).toEqual({ 'student-id': 0 });
  await page.evaluate(() => sessionStorage.removeItem('knutips.profile'));
  for (const broken of ['{', 'null', '[]', '{"version":2}', JSON.stringify({ ...good, version: 1 }), JSON.stringify({ ...good, choices: { wifi: 2 } }), JSON.stringify({ ...good, choices: [] }), JSON.stringify({ ...good, test: { questions: [{}], answers: [], step: 0 } })]) {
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
  await button(page, '설정').click();
  await button(page, '회원 탈퇴').click();
  await expect.poll(() => stored(page, 'knutips.quest.student')).toBeNull();
  expect(await stored(page)).not.toBeNull();
});

test('홈 카드를 닫아도 프로필의 설정에서 들어간다', async ({ page }) => {
  await page.goto('/');
  await button(page, '로그인 없이 둘러보기').click();
  await expect(page.locator('#quest')).toContainText('시작하기');
  await page.locator('#quest .quest-start').click();
  await button(page, '처음이에요').click();
  await getStamp(page, 'student-id');
  await page.goto('/');
  await expect(page.locator('#quest')).toContainText('1 / 5 이어서 하기');
  await page.locator('#quest-close').click();
  await page.reload();
  await expect(page.locator('#categories')).toBeVisible();
  await expect(page.locator('#quest')).toBeHidden();
  await page.getByRole('link', { name: '프로필', exact: true }).click();
  await button(page, '설정').click();
  await page.getByRole('link', { name: '퀘스트 열기' }).click();
  await expect(page.locator('.stamp-count')).toHaveText('1 / 5');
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
  // 처음에 틀린 문제는 맞힌 수에 넣지 않는다. 꿀팁을 보고 돌아와도 결과가 그대로다
  const result = page.getByRole('heading', { name: '2문제를 한 번에 맞혔어요' });
  await expect(result).toBeFocused();
  await page.locator('.game-tips a').first().click();
  await expect(page).toHaveURL(/tip\.html\?id=facility-07$/);
  await page.goBack();
  await expect(result).toBeVisible();
  await expect(page.getByText('잘 알고 계시는군요!')).toBeVisible();
  await expect(page.locator('.nuti')).toHaveCount(1);
  // 다시 하면 맞힌 수도 처음부터 센다
  await button(page, '다시 하기').click();
  await expect(page.locator('.count')).toHaveText('문제 1 / 3');
  for (const [wrong, answer, next] of [['우체국', '농협', '다음 문제'], ['지금 바로 가요', '13시가 지나면 가요', '다음 문제'], ['컬러 인쇄하기', '신한은행 ATM 쓰기', '게임 끝내기']]) {
    await button(page, wrong).click();
    await button(page, answer).click();
    await button(page, next).click();
  }
  await expect(page.getByRole('heading', { name: '끝까지 풀었어요!' })).toBeVisible();
  await expect(page.getByText('이제부터 누티와 함께 알아가요!')).toBeVisible();
  await page.getByRole('link', { name: '스탬프판으로 돌아가기' }).click();
  await expect(page.locator('.stamp-count')).toHaveText('0 / 5');
  await page.getByRole('link', { name: '폰 준비하기' }).click();
  await button(page, 'WI_KNUT 와이파이').click();
  await expect(page.locator('.says')).toContainText('다른 것을 써요');
  for (const answer of ['모바일 학생증', '페이코 앱', 'WI_KNUT 와이파이']) await button(page, answer).click();
  await expect(button(page, '다음 문제')).toBeVisible();
});

test('다 모은 뒤에 게임을 끝내도 엔딩과 도장 찍기가 다시 나오지 않는다', async ({ page }) => {
  await startTutorial(page);
  await save(page, { ...await stored(page), choices: choicesOf(ENDINGS.money) });
  await page.goto('/quest.html?view=board');
  await page.getByRole('link', { name: '볼일 한 번에 끝내기' }).click();
  for (const [answer, next] of [['농협', '다음 문제'], ['13시가 지나면 가요', '다음 문제'], ['신한은행 ATM 쓰기', '게임 끝내기']]) {
    await button(page, answer).click();
    await button(page, next).click();
  }
  await expect(page.getByRole('heading', { name: '3문제를 한 번에 맞혔어요' })).toBeVisible();
  await page.getByRole('link', { name: '스탬프판으로 돌아가기' }).click();
  await expect(page.locator('.stamp-count')).toHaveText('5 / 5');
  await expect(page.locator('.ending')).toHaveCount(0);
  await expect(page.locator('.slam')).toHaveCount(0);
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
  const base = { version: 2, path: 'tutorial', choices: { 'student-id': 0, wifi: 0, library: 0, printer: 0 }, games: [], test: null, testFinishedAt: null, correct: null, level: 'freshman', found: [] };
  const now = '2026-12-30T00:00:00.000Z';
  const questions = ['w20', 'e8', 'w5', 'e14', 'e6'].map((building) => ({ kind: 'map', building, options: ['w20', 'e8', 'w5', 'e14'] }));
  const screens = [
    [null, '/quest.html'], [base, '/quest.html'], [base, '/quest.html?stamp=cafeteria'], [base, '/quest.html?stamp=printer'],
    [base, '/quest.html?game=phone'], ...Object.values(ENDINGS).map((picks) => [{ ...base, choices: choicesOf(picks) }, '/quest.html']), ...['board', 'types'].map((view) => [{ ...base, choices: choicesOf(ENDINGS.legend) }, `/quest.html?view=${view}`]),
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
        // 다 모은 스탬프판에는 지도 보는 누티와 내 누티가 함께 있다
        expect(await page.locator('.nuti').count(), url).toBeLessThanOrEqual(url.includes('view=types') ? 5 : url.includes('view=board') ? 2 : 1);
        expect(await page.locator('.button.primary').count(), url).toBeLessThanOrEqual(1);
        const small = await page.locator('.quest-main :is(a, button):visible').evaluateAll((all) => all.filter((item) => item.getBoundingClientRect().height < 44).map((item) => item.textContent));
        expect(small, url).toEqual([]);
      }
    }
  }
  expect(errors).toEqual([]);
});
