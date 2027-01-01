import { test, expect } from './fixtures.js';
import { HOME, ROOM, RUG, SPOTS, findPath } from '../src/lib/village.ts';

const key = 'knutips.guest.village';
const stage = (page) => page.getByRole('application', { name: '사과마을' });
const apples = (page) => page.locator('.apples');
const spot = (page) => page.locator('#village-spot');

// 누티는 집 앞 (3, 3)에서 시작한다. 사과나무는 (7, 1), (7, 3), (2, 6)에 있다
async function press(page, keys) {
  await stage(page).focus();
  for (const name of keys) await page.keyboard.press(name);
}
// 편지가 없으면 그 자리에 오늘 남은 사과가 나온다
const readAll = async (page) => {
  await page.evaluate(() => localStorage.setItem('knutips.guest.readMail', '["https://www.ut.ac.kr/a","https://www.ut.ac.kr/b"]'));
  await page.reload();
};
const toTree = ['ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowRight'];

async function open(page, village) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  if (village) await page.addInitScript(([name, value]) => { if (!localStorage.getItem(name)) localStorage.setItem(name, value); }, [key, typeof village === 'string' ? village : JSON.stringify(village)]);
  await enter(page);
}
// 집 안에서 시작해 마을로 나간다
async function enter(page) {
  await page.addInitScript(() => sessionStorage.setItem('knutips.guest', '1'));
  // 중요 공지의 날짜가 지나도 테스트가 그대로 돌게 한다
  await page.route('**/data/banners.json', (route) => route.fulfill({ json: [
    { tag: '중요 공지', title: '수강신청,\n곧 시작해요', url: 'https://www.ut.ac.kr/a', until: '2099-01-01' },
    { tag: '중요 공지', title: '장학금 신청', url: 'https://www.ut.ac.kr/b', until: '2099-01-01' },
    { tag: '중요 공지', title: '지난 공지', url: 'https://www.ut.ac.kr/c', until: '2020-01-01' },
    { tag: '앱 공지', title: '새로 만들고 있어요', url: 'https://example.com', until: null },
  ] }));
  await page.goto('/profile.html');
  await expect(page.locator('.village-stage canvas')).toBeVisible();
}
const goOut = async (page) => {
  await page.getByRole('button', { name: '밖으로' }).click();
  await expect(page.locator('h1')).toHaveText(/마을$/);
  await expect(page.locator('.iris')).toHaveCount(0); // 원 전환이 끝날 때까지
};
const dock = (page, name) => page.locator('.dock').getByRole('button', { name });
const saved = (page) => page.evaluate((name) => JSON.parse(localStorage.getItem(name)), key);

test('누티는 물건을 돌아서 걷고, 나무는 옆까지만 가고, 막히면 가지 않는다', () => {
  const from = HOME + 8;
  expect(findPath({}, from, from + 2)).toEqual([from + 1, from + 2]);
  const around = findPath({ [from + 1]: 'bench' }, from, from + 2);
  expect(around).toHaveLength(4);
  expect(around).not.toContain(from + 1);
  expect(findPath({}, HOME, HOME + 4)).not.toContain(HOME + 4); // 나무
  expect(findPath({ [HOME - 1]: 'bush', [HOME + 1]: 'bush', [HOME + 8]: 'bush' }, HOME, HOME + 2)).toBeNull();
  // 집 안의 가구 앞까지 모두 걸어갈 수 있다
  for (const { place, stand } of Object.values(SPOTS)) if (place === 'room') expect(findPath({}, RUG, stand, ROOM).at(-1)).toBe(stand);
});

test('프로필을 열면 3D 도구를 그때 받고, 집 안에서 시작해 마을을 오간다', async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem('knutips.guest', '1'));
  const scripts = [];
  page.on('request', (request) => { if (request.resourceType() === 'script' || request.url().endsWith('.js')) scripts.push(request.url()); });
  await page.goto('/category.html');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  expect(scripts.filter((url) => url.includes('Village'))).toEqual([]);
  await page.getByRole('link', { name: '프로필', exact: true }).click();
  await expect(page.locator('.village-stage canvas')).toBeVisible();
  expect(scripts.filter((url) => url.includes('Village'))).not.toEqual([]);
  await expect(page.locator('.nav [aria-current]')).toHaveText('프로필');
  await expect(page.locator('h1')).toHaveText('내 집');
  await goOut(page);
  await page.getByRole('button', { name: '집으로' }).click();
  await expect(page.locator('h1')).toHaveText('내 집');
});

test('사과를 따서 꽃밭을 놓고, 새로고침해도 남고, 치우면 사과를 돌려받는다', async ({ page }) => {
  await open(page);
  await readAll(page);
  await goOut(page);
  await expect(apples(page)).toHaveText('0');
  await press(page, toTree);
  await expect(spot(page)).toHaveText('사과나무, 사과 5개 (7, 3)');
  await press(page, Array(5).fill('Enter'));
  await expect(apples(page)).toHaveText('5');
  await expect(page.locator('.village-note')).toHaveText('오늘 딸 사과가 10개 남았어요');
  await press(page, ['Enter']);
  await expect(page.locator('.toast')).toContainText('다 땄어요');
  await expect(apples(page)).toHaveText('5');

  await page.getByRole('button', { name: '꾸미기' }).click();
  await page.getByRole('button', { name: /꽃밭/ }).click();
  await press(page, ['ArrowLeft', 'Enter']); // 누티는 사과를 딴 나무 아래 (7, 4)에 있다
  await expect(spot(page)).toHaveText('꽃밭 (6, 4)');
  await expect(apples(page)).toHaveText('3');

  await page.reload();
  await expect(apples(page)).toHaveText('3');
  expect(Object.values((await saved(page)).items)).toEqual(['flowers']);

  await page.getByRole('button', { name: '꾸미기' }).click();
  await page.getByRole('button', { name: '치우기' }).click();
  await press(page, ['ArrowDown', 'ArrowRight', 'ArrowRight', 'ArrowRight', 'Enter']); // 집 문 앞 (3, 3)에서
  await expect(apples(page)).toHaveText('5');
  expect((await saved(page)).items).toEqual({});
});

test('길이나 물건 위에는 놓지 못하고, 사과가 모자라면 몇 개가 더 필요한지 알려 준다', async ({ page }) => {
  await open(page, { apples: 6, items: { 19: 'bench' } });
  await page.getByRole('button', { name: '꾸미기' }).click();
  const toast = page.locator('.toast');
  await press(page, ['Enter']);
  await expect(toast).toHaveText('여기에는 놓을 수 없어요');
  await press(page, ['ArrowRight', 'Enter']);
  await expect(toast).toHaveText('이미 물건이 있어요');
  await press(page, ['ArrowRight', 'Enter']); // 우체통
  await expect(toast).toHaveText('여기에는 놓을 수 없어요');
  await page.getByRole('button', { name: /스터디 책상/ }).click();
  await press(page, ['ArrowDown', 'ArrowRight', 'Enter']); // 집 문 앞에서 다시 시작한다
  await expect(toast).toHaveText('사과가 4개 더 필요해요');
  await expect(apples(page)).toHaveText('6');
});

test('화면을 눌러 사과를 딴다', async ({ page }) => {
  await open(page);
  await goOut(page);
  // 나무 자리는 카메라에 따라 달라서, 오른쪽 위를 훑어 처음 잡히는 나무를 누른다
  const box = await stage(page).boundingBox();
  for (let y = 0.2; y < 0.7 && await apples(page).textContent() === '0'; y += 0.03) {
    for (let x = 0.6; x < 0.9 && await apples(page).textContent() === '0'; x += 0.04) await page.mouse.click(box.x + box.width * x, box.y + box.height * y);
  }
  await expect(apples(page)).toHaveText('1');
});

test('날이 바뀌면 사과가 다시 열리고, 저장한 값이 깨져도 열린다', async ({ page }) => {
  await open(page, { apples: 7, items: { 0: 'lamp', 2: 'lamp', 99: 'lamp', 7: 'castle' }, day: '2020-1-1', left: [0, 0, 0] });
  await readAll(page);
  await goOut(page);
  await expect(apples(page)).toHaveText('7');
  await expect(page.locator('.village-note')).toHaveText('오늘 딸 사과가 15개 남았어요');
  // 땅이 아닌 칸과 모르는 물건은 버린다
  await press(page, toTree.concat('Enter'));
  await expect(apples(page)).toHaveText('8');
  expect((await saved(page)).items).toEqual({ 0: 'lamp' });

  await page.evaluate((name) => localStorage.setItem(name, '{broken'), key);
  await page.reload();
  await expect(apples(page)).toHaveText('0');
});

test('로그인한 계정마다 마을이 따로 있다', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('knutips.profile', JSON.stringify({ sub: 'a1', name: '교통이' })));
  await page.addInitScript(() => localStorage.setItem('knutips.google.a1.interests', '[]'));
  await open(page, { apples: 9, items: {} });
  await expect(page.locator('h1')).toHaveText('교통이님의 집');
  await goOut(page);
  await expect(apples(page)).toHaveText('0');
  await press(page, toTree.concat('Enter'));
  await expect(apples(page)).toHaveText('1');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('knutips.google.a1.village')).apples)).toBe(1);
  expect((await saved(page)).apples).toBe(9);
});

test('3D 를 쓸 수 없는 기기에는 안내를 보여 준다', async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (kind, ...rest) { return kind.startsWith('webgl') ? null : original.call(this, kind, ...rest); };
  });
  await page.addInitScript(() => sessionStorage.setItem('knutips.guest', '1'));
  await page.goto('/profile.html');
  await expect(page.getByText('이 기기에서는 3D 마을을 열 수 없어요')).toBeVisible();
  await expect(page.getByRole('button', { name: '꾸미기' })).toHaveCount(0);
  // 3D 가 없어도 찜과 편지, 설정은 쓸 수 있다
  await dock(page, '찜').click();
  await expect(page.getByText('아직 찜한 꿀팁이 없어요')).toBeVisible();
  await page.keyboard.press('Escape');
  await dock(page, '우체통').click();
  await expect(page.getByRole('heading', { name: '학교 공지' })).toBeVisible();
});

test('밝은 화면과 어두운 화면, 꾸미기 상자가 옆으로 넘치지 않는다', async ({ page, isMobile }) => {
  await page.setViewportSize(isMobile ? { width: 390, height: 844 } : { width: 1440, height: 900 });
  await open(page);
  await page.getByRole('button', { name: '꾸미기' }).click();
  for (let theme = 0; theme < 2; theme++) {
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    await expect(page.locator('.tray-item').last()).toBeAttached();
    await page.locator('#theme').click();
  }
  await page.getByRole('button', { name: '완료' }).click();
  for (const name of ['찜', '우체통', '옷장']) {
    await dock(page, name).click();
    await expect(page.getByRole('heading', { level: 2 })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    await page.getByRole('button', { name: '닫기' }).click();
  }
  await expect(page.getByRole('button', { name: '꾸미기' })).toBeVisible();
});

test('중요한 편지를 다 읽을 때까지 우체통이 울리고, 읽은 것은 다시 열어도 그대로다', async ({ page, context }) => {
  await context.route('https://www.ut.ac.kr/**', (route) => route.fulfill({ body: '공지' }));
  await enter(page);
  await expect(page.locator('.dock .ringing')).toHaveCount(1);
  expect(await page.locator('.ringing img').evaluate((img) => getComputedStyle(img).animationName)).toBe('mail-ring');
  await page.getByRole('button', { name: '중요한 편지가 2통 왔어요. 꼭 읽어 주세요' }).click();
  // 날짜가 지난 공지와 앱 공지는 중요한 편지가 아니다
  await expect(page.locator('.letter.important strong')).toHaveText(['수강신청, 곧 시작해요', '장학금 신청']);
  await expect(page.locator('.letter:not(.important)').first()).toBeVisible();

  const read = async (title) => {
    const opened = context.waitForEvent('page');
    // 학교 공지에도 같은 말이 든 제목이 있다
    await page.locator('.letter.important', { hasText: title }).click();
    await (await opened).close();
  };
  await read('수강신청');
  await page.reload();
  await page.getByRole('button', { name: '중요한 편지가 1통 왔어요. 꼭 읽어 주세요' }).click();
  await read('장학금 신청');
  await expect(page.getByText('중요한 편지를 모두 읽었어요.')).toBeVisible();
  await page.getByRole('button', { name: '닫기' }).click();
  await expect(page.locator('.dock .ringing')).toHaveCount(0);
  await page.reload();
  await expect(page.locator('.village-stage canvas')).toBeVisible();
  await expect(page.locator('.alert')).toHaveCount(0);
});

test('문을 드나들면 원이 닫혔다가 열리고, 움직임을 줄인 기기에서는 바로 바뀐다', async ({ page }) => {
  await enter(page);
  const iris = page.locator('.iris');
  const title = page.locator('h1');
  // 까매진 뒤에 자리를 옮긴다
  await page.getByRole('button', { name: '밖으로' }).click();
  await expect(iris).toHaveClass('iris closing');
  await expect(title).toHaveText('내 집');
  await expect(iris).toHaveClass('iris opening');
  await expect(title).toHaveText('내 마을');
  await expect(iris).toHaveCount(0);
  await page.getByRole('button', { name: '집으로' }).click();
  await expect(iris).toHaveClass('iris closing');
  await expect(iris).toHaveCount(0);
  await expect(title).toHaveText('내 집');

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.reload();
  await expect(page.locator('.village-stage canvas')).toBeVisible();
  await page.evaluate(() => new MutationObserver(() => { if (document.querySelector('.iris')) window.sawIris = true; }).observe(document.body, { childList: true, subtree: true }));
  await page.getByRole('button', { name: '밖으로' }).click();
  await expect(title).toHaveText('내 마을');
  expect(await page.evaluate(() => window.sawIris)).toBeUndefined();
});

test('옷을 입어 보고, 사과로 사서 입고, 다시 벗는다', async ({ page }) => {
  await open(page, { apples: 11, items: {}, closet: ['castle'], wear: { hat: 'beret' } });
  await dock(page, '옷장').click();
  const outfit = (name) => page.locator('.outfits').getByRole('button', { name });
  await outfit('과잠').click();
  await page.getByRole('button', { name: /과잠 사기/ }).click();
  await expect(page.locator('.toast')).toHaveText('사과가 3개 더 필요해요');
  await outfit('멜빵바지').click();
  expect(await saved(page)).toMatchObject({ apples: 11 }); // 입어 보기만 해서는 사과가 줄지 않는다
  await page.getByRole('button', { name: /멜빵바지 사기/ }).click();
  await expect(outfit('멜빵바지')).toContainText('입는 중');
  await expect(apples(page)).toHaveText('1');
  expect(await saved(page)).toMatchObject({ closet: ['overalls'], wear: { top: 'overalls' } });

  await page.reload();
  await dock(page, '옷장').click();
  await outfit('멜빵바지').click();
  await expect(outfit('멜빵바지')).toContainText('내 옷');
  await expect(apples(page)).toHaveText('1');
  expect((await saved(page)).wear).toEqual({});
});
