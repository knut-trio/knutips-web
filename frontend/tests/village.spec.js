import { test, expect } from './fixtures.js';
import { HOME, findPath } from '../src/lib/village.ts';

const key = 'knutips.guest.village';
const stage = (page) => page.getByRole('application', { name: '사과마을' });
const apples = (page) => page.locator('.apples');
const spot = (page) => page.locator('#village-spot');

// 누티는 집 앞 (3, 3)에서 시작한다. 사과나무는 (7, 1), (7, 3), (2, 6)에 있다
async function press(page, keys) {
  await stage(page).focus();
  for (const name of keys) await page.keyboard.press(name);
}
const toTree = ['ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowRight'];

async function open(page, village) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  if (village) await page.addInitScript(([name, value]) => { if (!localStorage.getItem(name)) localStorage.setItem(name, value); }, [key, typeof village === 'string' ? village : JSON.stringify(village)]);
  await page.goto('/village.html');
  await expect(page.locator('.village-stage canvas')).toBeVisible();
}
const saved = (page) => page.evaluate((name) => JSON.parse(localStorage.getItem(name)), key);

test('누티는 물건을 돌아서 걷고, 나무는 옆까지만 가고, 막히면 가지 않는다', () => {
  expect(findPath({}, HOME, HOME + 2)).toEqual([HOME + 1, HOME + 2]);
  const around = findPath({ [HOME + 1]: 'bench' }, HOME, HOME + 2);
  expect(around).toHaveLength(4);
  expect(around).not.toContain(HOME + 1);
  expect(findPath({}, HOME, HOME + 4).at(-1)).toBe(HOME + 3); // 나무
  expect(findPath({ [HOME - 1]: 'bush', [HOME + 1]: 'bush', [HOME + 8]: 'bush' }, HOME, HOME + 2)).toBeNull();
});

test('메뉴에서 마을을 열면 3D 도구를 그때 받는다', async ({ page }) => {
  const scripts = [];
  page.on('request', (request) => { if (request.resourceType() === 'script' || request.url().endsWith('.js')) scripts.push(request.url()); });
  await page.goto('/category.html');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  expect(scripts.filter((url) => url.includes('Village'))).toEqual([]);
  await page.getByRole('link', { name: '마을', exact: true }).click();
  await expect(page.locator('.village-stage canvas')).toBeVisible();
  expect(scripts.filter((url) => url.includes('Village'))).not.toEqual([]);
  await expect(page.locator('.nav [aria-current]')).toHaveText('마을');
});

test('사과를 따서 꽃밭을 놓고, 새로고침해도 남고, 치우면 사과를 돌려받는다', async ({ page }) => {
  await open(page);
  await expect(apples(page)).toHaveText('0');
  await press(page, toTree);
  await expect(spot(page)).toHaveText('사과나무, 사과 5개 (7, 3)');
  await press(page, Array(5).fill('Enter'));
  await expect(apples(page)).toHaveText('5');
  await expect(page.locator('.village-hint')).toHaveText('오늘 딸 사과가 10개 남았어요');
  await press(page, ['Enter']);
  await expect(page.locator('.toast')).toContainText('다 땄어요');
  await expect(apples(page)).toHaveText('5');

  await page.getByRole('button', { name: '꾸미기' }).click();
  await page.getByRole('button', { name: /꽃밭/ }).click();
  await press(page, ['ArrowLeft', 'Enter']); // 누티는 사과를 딴 나무 옆 (6, 3)에 있다
  await expect(spot(page)).toHaveText('꽃밭 (5, 3)');
  await expect(apples(page)).toHaveText('3');

  await page.reload();
  await expect(apples(page)).toHaveText('3');
  expect(Object.values((await saved(page)).items)).toEqual(['flowers']);

  await page.getByRole('button', { name: '꾸미기' }).click();
  await page.getByRole('button', { name: '치우기' }).click();
  await press(page, ['ArrowRight', 'ArrowRight', 'Enter']);
  await expect(apples(page)).toHaveText('5');
  expect((await saved(page)).items).toEqual({});
});

test('길이나 물건 위에는 놓지 못하고, 사과가 모자라면 몇 개가 더 필요한지 알려 준다', async ({ page }) => {
  await open(page, { apples: 6, items: { 20: 'bench' } });
  await page.getByRole('button', { name: '꾸미기' }).click();
  const toast = page.locator('.toast');
  await press(page, ['Enter']);
  await expect(toast).toHaveText('여기에는 놓을 수 없어요');
  await press(page, ['ArrowRight', 'ArrowRight', 'Enter']);
  await expect(toast).toHaveText('이미 물건이 있어요');
  await page.getByRole('button', { name: /스터디 책상/ }).click();
  await press(page, ['ArrowRight', 'Enter']);
  await expect(toast).toHaveText('사과가 4개 더 필요해요');
  await expect(apples(page)).toHaveText('6');
});

test('화면을 눌러 사과를 딴다', async ({ page }) => {
  await open(page);
  // 나무 자리는 카메라에 따라 달라서, 오른쪽 위를 훑어 처음 잡히는 나무를 누른다
  const box = await stage(page).boundingBox();
  for (let y = 0.2; y < 0.7 && await apples(page).textContent() === '0'; y += 0.03) {
    for (let x = 0.6; x < 0.9 && await apples(page).textContent() === '0'; x += 0.04) await page.mouse.click(box.x + box.width * x, box.y + box.height * y);
  }
  await expect(apples(page)).toHaveText('1');
});

test('날이 바뀌면 사과가 다시 열리고, 저장한 값이 깨져도 열린다', async ({ page }) => {
  await open(page, { apples: 7, items: { 0: 'lamp', 2: 'lamp', 99: 'lamp', 7: 'castle' }, day: '2020-1-1', left: [0, 0, 0] });
  await expect(apples(page)).toHaveText('7');
  await expect(page.locator('.village-hint')).toHaveText('오늘 딸 사과가 15개 남았어요');
  // 땅이 아닌 칸과 모르는 물건은 버린다
  await press(page, toTree.concat('Enter'));
  await expect(apples(page)).toHaveText('8');
  expect((await saved(page)).items).toEqual({ 0: 'lamp' });

  await page.evaluate((name) => localStorage.setItem(name, '{broken'), key);
  await page.reload();
  await expect(apples(page)).toHaveText('0');
});

test('로그인한 계정마다 마을이 따로 있다', async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem('knutips.profile', JSON.stringify({ sub: 'a1', name: '교통이' })));
  await open(page, { apples: 9, items: {} });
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
  await page.goto('/village.html');
  await expect(page.getByText('이 기기에서는 3D 마을을 열 수 없어요')).toBeVisible();
  await expect(page.getByRole('button', { name: '꾸미기' })).toBeHidden();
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
  await expect(page.getByRole('button', { name: '꾸미기' })).toBeVisible();
});
