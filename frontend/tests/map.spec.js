import { test, expect } from './fixtures.js';
import data from '../public/data/buildings.json' with { type: 'json' };
import campus from '../public/data/campus.json' with { type: 'json' };

const { buildings } = data;
const info = (page) => page.getByRole('region', { name: '건물 정보' });
const list = (page) => page.getByRole('region', { name: '건물 목록' });

// 2D 전체 보기에서 건물이 있는 자리 (src/map/scene.ts 의 계산과 같다)
async function spotOf(page, id) {
  const { width, height } = await page.locator('canvas').boundingBox();
  const scale = Math.min(width / 700, height / 530) * 0.8 * 0.68;
  const { x, y } = campus.buildings[id];
  return { x: width / 2 + (x - 0.523) * campus.width * scale, y: height / 2 + (y - 0.455) * campus.height * scale };
}

// 지도 그림의 평균 밝기(0~255)
const brightness = (page) => page.locator('canvas').evaluate((canvas) => {
  const { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
  let sum = 0;
  for (let i = 0; i < data.length; i += 4) sum += data[i] + data[i + 1] + data[i + 2];
  return sum / (data.length / 4) / 3;
});

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' }); // 지도가 바로 움직여 기다리지 않아도 된다
});

test('건물 39곳의 자료가 서로 맞는다', () => {
  expect(buildings).toHaveLength(39);
  expect(new Set(buildings.map(({ id }) => id)).size).toBe(39);
  expect(campus.attribution).toContain('OpenStreetMap');
  expect(Object.keys(campus.buildings)).toHaveLength(34);
  for (const id of Object.keys(campus.buildings)) expect(buildings.map((building) => building.id)).toContain(id);
  for (const { id, floors, unknownFloor = [] } of buildings) {
    expect(floors.map(({ level }) => level), id).toEqual([...new Set(floors.map(({ level }) => level))].sort((a, b) => a - b));
    for (const facility of [...floors.flatMap((floor) => floor.facilities), ...unknownFloor]) {
      expect(['amenity', 'study', 'rest', 'food', 'admin', 'etc'], facility.name).toContain(facility.kind);
      expect(facility.source, facility.name).toBeTruthy();
      expect(facility.checked, facility.name).toMatch(/^\d{4}-\d\d-\d\d$/);
    }
  }
});

test('메뉴에서 지도를 열고 뒤로 가면 홈으로 돌아온다', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: '지도', exact: true }).click();
  await expect(page).toHaveURL(/map\.html$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('캠퍼스 지도');
  await expect(page.locator('.nav [aria-current]')).toHaveText('지도');
  await expect(page.getByRole('link', { name: '© OpenStreetMap contributors' })).toBeVisible();
  await page.getByRole('link', { name: '뒤로' }).click();
  await expect(page.locator('#categories')).toBeVisible();
});

test('지도에서 건물을 누르면 층 정보가 나오고 전체 보기를 누르면 풀린다', async ({ page }) => {
  await page.goto('/map.html');
  await page.getByRole('button', { name: '2D' }).click();
  await page.locator('canvas').click({ position: await spotOf(page, 'w20') });
  await expect(page).toHaveURL(/map\.html\?b=w20$/);
  await expect(info(page).getByRole('heading', { level: 2 })).toHaveText('중앙도서관');
  await expect(info(page)).toContainText('지상 14층');
  await info(page).getByRole('button', { name: '2층', exact: true }).click();
  await expect(page).toHaveURL(/b=w20&f=2$/);
  await expect(info(page)).toContainText('디지털정보센터');
  // 그림의 맨 위층을 눌러도 층이 바뀐다
  await page.locator('.floor').last().locator('.top').first().click();
  await expect(info(page).getByRole('button', { name: '14층', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: '전체 캠퍼스 보기' }).click();
  await expect(page).toHaveURL(/map\.html$/);
  await expect(info(page).getByRole('heading', { level: 2 })).toHaveText('건물을 골라 주세요');
});

test('링크로 들어오면 고른 건물과 층, 시설 시간이 바로 보인다', async ({ page }) => {
  await page.goto('/map.html?b=w5&f=1');
  const store = info(page).locator('.facility').filter({ hasText: 'CU 강의관점' });
  await expect(store).toContainText('월~목 08:30~19:30 / 금 08:30~18:00');
  await expect(store).toContainText('2026.12.28 확인');
  await expect(info(page).getByRole('button', { name: '1층', exact: true })).toHaveAttribute('aria-pressed', 'true');
});

test('시설 이름과 종류로 건물을 찾는다', async ({ page }) => {
  await page.goto('/map.html');
  const rows = page.locator('.buildings li');
  await expect(rows).toHaveCount(39);
  await page.getByRole('searchbox', { name: '건물 검색' }).fill('총학생회실');
  await expect(rows).toHaveCount(1);
  await rows.getByRole('button').click();
  await expect(info(page).getByRole('heading', { level: 2 })).toHaveText('학생회관');

  await page.getByRole('searchbox', { name: '건물 검색' }).fill('');
  await list(page).getByRole('button', { name: '식당·카페' }).click();
  await expect(page).toHaveURL(/g=food/);
  await expect(rows.locator('b')).toHaveText(['복지관(대학본부)', '인문사회관', '대원생활관', '휴스퀘어관', '예성관리동', '중앙도서관']);
  await page.getByRole('searchbox', { name: '건물 검색' }).fill('없는건물');
  await expect(list(page)).toContainText('찾는 건물이 없어요');
});

test('위치나 층을 모르는 건물은 모른다고 알려 준다', async ({ page }) => {
  await page.goto('/map.html?b=e1');
  await expect(info(page)).toContainText('위치를 아직 확인하지 못했어요');
  await expect(info(page).locator('.facility')).toContainText('서점');
  await page.goto('/map.html?b=w19');
  await expect(info(page)).toContainText('층별 정보는 아직 없어요');
});

test('건물 39곳이 모두 열리고 화면이 옆으로 넘치지 않는다', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/map.html');
  const rows = page.locator('.buildings button');
  await expect(rows).toHaveCount(39);
  for (const [index, { id, name }] of buildings.entries()) {
    await rows.nth(index).click();
    await expect(page).toHaveURL(new RegExp(`b=${id}$`));
    await expect(info(page).getByRole('heading', { level: 2 })).toHaveText(name);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), id).toBeLessThanOrEqual(0);
  }
  expect(errors).toEqual([]);
});

test('어두운 화면에서는 지도도 바로 어두워진다', async ({ page }) => {
  await page.goto('/map.html');
  await expect.poll(() => brightness(page)).toBeGreaterThan(190);
  await page.locator('#theme').click();
  await expect.poll(() => brightness(page)).toBeLessThan(80);
});

test('끌기, 확대, 방향키로 지도가 움직이고 끌 때는 건물을 고르지 않는다', async ({ page }) => {
  await page.goto('/map.html');
  const canvas = page.locator('canvas');
  const picture = () => canvas.evaluate((element) => element.toDataURL());
  await expect.poll(() => brightness(page)).toBeGreaterThan(190);
  const { x, y, width, height } = await canvas.boundingBox();
  const moves = [
    () => page.getByRole('button', { name: '지도 확대' }).click(),
    () => page.getByRole('button', { name: '지도 회전' }).click(),
    () => canvas.press('ArrowLeft'),
    async () => {
      await page.mouse.move(x + width / 2, y + height / 2);
      await page.mouse.down();
      await page.mouse.move(x + width / 2 - 60, y + height / 2 - 30, { steps: 4 });
      await page.mouse.up();
    },
  ];
  for (const move of moves) {
    const before = await picture();
    await move();
    await expect.poll(picture).not.toBe(before);
  }
  await expect(page).toHaveURL(/map\.html$/);
});

test('지도 자료를 읽지 못하면 안내를 보여 준다', async ({ page }) => {
  await page.route('**/data/campus.json', (route) => route.abort());
  await page.goto('/map.html');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('화면을 불러오지 못했어요');
});
