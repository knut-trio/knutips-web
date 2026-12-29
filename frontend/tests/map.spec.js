import { test, expect } from './fixtures.js';
import data from '../public/data/buildings.json' with { type: 'json' };
import campus from '../public/data/campus.json' with { type: 'json' };
import { headingOf } from '../src/map/location.ts';
import { closestRoute, createRouteFinder, roundMetres, walkMinutes } from '../src/map/route.ts';
import { createScene, modeView } from '../src/map/scene.ts';

const { buildings } = data;
const info = (page) => page.getByRole('region', { name: '건물 정보' });
const list = (page) => page.getByRole('region', { name: '건물 목록' });

// 2D 전체 보기에서 건물이 있는 자리 (src/map/scene.ts 의 계산과 같다)
async function spotOf(page, id) {
  return placeOf(page, campus.buildings[id]);
}
async function placeOf(page, { x, y }) {
  const { width, height } = await page.locator('canvas').boundingBox();
  const scale = Math.min(width / 700, height / 530) * 0.8 * 0.68;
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
  await page.getByRole('button', { name: '로그인 없이 둘러보기' }).click();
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

// 두 점 사이의 실제 거리(m)
const metres = (a, b) => Math.hypot((a[0] - b[0]) * campus.width, (a[1] - b[1]) * campus.height);

// 점에서 가장 가까운 길까지의 거리(m)
const segments = campus.roads.flatMap(({ points }) => points.slice(1).map((b, i) => [points[i], b]));
const offRoad = (p) => segments.reduce((nearest, [a, b]) => {
  const [dx, dy] = [(b[0] - a[0]) * campus.width, (b[1] - a[1]) * campus.height];
  const t = Math.min(1, Math.max(0, ((p[0] - a[0]) * campus.width * dx + (p[1] - a[1]) * campus.height * dy) / (dx * dx + dy * dy || 1)));
  return Math.min(nearest, metres(p, [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]));
}, Infinity);

test('위치를 아는 건물 34곳은 어디서 어디로든 길이 있고, 자료에 있는 길로만 간다', () => {
  const findRoutes = createRouteFinder(campus);
  const placed = Object.entries(campus.buildings);
  const checked = new Set();
  const wrong = []; // 하나씩 expect 하면 느려서 틀린 것만 모아 마지막에 본다
  let count = 0;
  for (const [i, [a, from]] of placed.entries()) {
    for (const [b, to] of placed.slice(i + 1)) {
      const routes = findRoutes(from.outline, to.outline);
      count++;
      if (!routes.length || routes.length > 3) wrong.push(`${a}-${b}: 길이 ${routes.length}개`);
      if (routes.some((route, k) => k && route.metres < routes[k - 1].metres)) wrong.push(`${a}-${b}: 빠른 길이 앞에 있지 않음`);
      for (const route of routes) {
        const { points } = route;
        const length = points.slice(1).reduce((sum, p, k) => sum + metres(points[k], p), 0);
        if (!(Math.abs(length - route.metres) < 0.5)) wrong.push(`${a}-${b}: 그린 길이와 거리가 다름`);
        for (let k = 2; k < points.length - 1; k++) {
          const middle = [(points[k - 1][0] + points[k][0]) / 2, (points[k - 1][1] + points[k][1]) / 2];
          if (checked.has(middle.join())) continue;
          checked.add(middle.join());
          if (!(offRoad(middle) < 0.1)) wrong.push(`${a}-${b}: 길이 아닌 곳을 지남`);
        }
      }
    }
  }
  expect(wrong).toEqual([]);
  expect(count).toBe(561);
});

test('회전교차로가 3D 지도에서 나무와 건물에 가리지 않는다', () => {
  const { roads, trees, buildings: drawn } = createScene(campus, buildings.map(({ id, code, name, floors }) => ({ id, code, name, floors: floors.length })));
  const [ring, ...others] = roads.filter(({ round }) => round);
  expect(others).toEqual([]);
  const { angle, pitch } = modeView(3);
  // 지도 단위의 점이 화면에서 놓이는 자리. z 는 높이
  const project = ([x, y], z = 0) => [x * Math.cos(angle) - y * Math.sin(angle), (x * Math.sin(angle) + y * Math.cos(angle)) * pitch - z];
  const spots = ring.points.map((p) => project(p));
  const middle = [0, 1].map((k) => (Math.min(...spots.map((p) => p[k])) + Math.max(...spots.map((p) => p[k]))) / 2);
  for (const [x, y, size] of trees) {
    const [left, top] = project([x, y], 7);
    expect(Math.hypot(left - middle[0], top - middle[1])).toBeGreaterThan(size + 5);
  }
  // 바로 앞에 있는 W9 건물의 지붕이 가운데 섬보다 아래에 있다
  const w9 = drawn.find(({ id }) => id === 'w9');
  const roof = Math.min(...w9.rings.flat().map((p) => project(p, w9.floors * 2.6 + 3)[1]));
  expect(roof).toBeGreaterThan(middle[1] + 5);
});

test('지도에서 건물 두 곳을 누르면 걷는 길과 시간이 나온다', async ({ page }) => {
  await page.goto('/map.html');
  await page.getByRole('button', { name: '2D' }).click();
  await page.getByRole('button', { name: '길찾기', exact: true }).click();
  const hint = page.locator('.map-hint');
  const canvas = page.locator('canvas');
  await expect(hint).toHaveText('출발할 건물을 눌러요');
  await canvas.click({ position: await spotOf(page, 'w20') });
  await expect(page).toHaveURL(/way=to&from=w20$/);
  await expect(hint).toHaveText('도착할 건물을 눌러요');
  await canvas.click({ position: await spotOf(page, 'w20') }); // 같은 건물은 도착이 되지 않는다
  await expect(page).toHaveURL(/way=to&from=w20$/);
  await canvas.click({ position: await spotOf(page, 'e5') });
  await expect(page).toHaveURL(/way=to&from=w20&to=e5$/);
  const result = info(page).getByRole('status');
  await expect(result).toHaveText(/^걸어서 약 \d+분\d+m/);
  await expect(hint).toHaveText(/^걸어서 약 \d+분 · \d+m$/);

  // 다시 열어도 그대로고, 출발과 도착을 바꿔도 거리는 같다
  const before = await result.textContent();
  await page.reload();
  await expect(result).toHaveText(before);
  await page.getByRole('button', { name: '출발과 도착 바꾸기' }).click();
  await expect(page).toHaveURL(/from=e5&to=w20$/);
  await expect(result).toHaveText(before);
  await page.getByRole('button', { name: '길찾기 닫기' }).click();
  await expect(page).toHaveURL(/map\.html$/);
  await expect(hint).toHaveCount(0);
});

test('보던 건물이 출발이 되고, 목록에서도 도착을 고른다', async ({ page }) => {
  await page.goto('/map.html?b=e14');
  await page.getByRole('button', { name: '길찾기', exact: true }).click();
  await expect(info(page).locator('.end')).toHaveText(['출발인문사회관', '도착건물 고르기']);
  await expect(list(page).getByRole('button', { name: /정문/ })).toBeDisabled(); // 위치를 모르는 건물
  await list(page).getByRole('button', { name: /^E8 / }).click();
  await expect(info(page).getByRole('status')).toHaveText('걸어서 약 8분510m');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
});

test('도착을 먼저 고르면 출발을 고르게 하고, 계단이 있으면 알려 준다', async ({ page }) => {
  const findRoutes = createRouteFinder(campus);
  const placed = Object.entries(campus.buildings);
  const [from, to] = placed.flatMap(([a, x]) => placed.filter(([b]) => b !== a).map(([b, y]) => [a, b, x, y])).find(([, , x, y]) => findRoutes(x.outline, y.outline)[0].steps);
  const row = (id) => page.locator('.buildings button').nth(buildings.findIndex((building) => building.id === id));
  await page.goto('/map.html');
  await page.getByRole('button', { name: '길찾기', exact: true }).click();
  await info(page).getByRole('button', { name: /^도착/ }).click();
  await row(to).click();
  await expect(page.locator('.map-hint')).toHaveText('출발할 건물을 눌러요');
  await row(from).click();
  await expect(info(page).getByRole('status')).toContainText('계단이 있어요');
});

test('가장 빠른 길 말고 다른 길도 고를 수 있다', async ({ page }) => {
  await page.goto('/map.html?way=to&from=e14&to=w18');
  const ways = page.getByRole('group', { name: '갈 수 있는 길' }).getByRole('button');
  const result = info(page).getByRole('status');
  await expect(ways).toHaveCount(2);
  await expect(ways.first()).toHaveAttribute('aria-pressed', 'true');
  await expect(result).toContainText('600m');
  await ways.nth(1).click(); // 서쪽 큰길로 돌아가는 길
  await expect(page).toHaveURL(/from=e14&to=w18&r=1$/);
  await expect(result).toHaveText('걸어서 약 11분740m');
  await expect(page.locator('.map-hint')).toHaveText('걸어서 약 11분 · 740m');
  await page.reload();
  await expect(ways.nth(1)).toHaveAttribute('aria-pressed', 'true');

  // 출발과 도착을 바꾸면 다시 가장 빠른 길부터 보여 준다
  await page.getByRole('button', { name: '출발과 도착 바꾸기' }).click();
  await expect(page).toHaveURL(/from=w18&to=e14$/);
  await expect(ways.first()).toHaveAttribute('aria-pressed', 'true');

  // 없는 차례가 주소에 있으면 가장 빠른 길을 보여 준다
  await page.goto('/map.html?way=to&from=e14&to=w18&r=9');
  await expect(ways.first()).toHaveAttribute('aria-pressed', 'true');
});

test('지도에서 다른 길을 누르면 그 길로 바뀐다', async ({ page }) => {
  const [fast, other] = createRouteFinder(campus)(campus.buildings.e14.outline, campus.buildings.w18.outline);
  // 다른 길에서 가장 빠른 길과 제일 멀리 떨어진 점
  const gap = (p) => Math.min(...fast.points.map((q) => metres(p, q)));
  const [x, y] = other.points.toSorted((a, b) => gap(b) - gap(a))[0];
  await page.goto('/map.html?way=to&from=e14&to=w18');
  await page.getByRole('button', { name: '2D' }).click();
  await page.getByRole('button', { name: '전체 캠퍼스 보기' }).click();
  await expect(async () => {
    await page.locator('canvas').click({ position: await placeOf(page, { x, y }) });
    await expect(page).toHaveURL(/from=e14&to=w18&r=1$/, { timeout: 500 });
  }).toPass();
  await expect(info(page).getByRole('status')).toHaveText('걸어서 약 11분740m');
});

const { north, south, west, east } = campus.bounds;
const CENTER = { latitude: (north + south) / 2, longitude: (west + east) / 2, accuracy: 12 };
const locate = (page) => page.getByRole('button', { name: '내 위치', exact: true });
// 지도 그림을 숫자 하나로 줄인 것. 화면 높이가 소수라 반쯤 걸치는 맨 아래 줄은 뺀다.
const picture = (page) => page.locator('canvas').evaluate((canvas) => {
  const { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width - 2, canvas.height - 2);
  return new Uint32Array(data.buffer).reduce((sum, pixel) => (Math.imul(sum, 31) + pixel) | 0, 0);
});
// 브라우저가 그림을 몇 번 읽힌 뒤 그리는 방식을 바꾸면 선 가장자리가 조금 달라진다. 그림을 견주는 테스트에서는 한 방식으로만 그리게 한다.
const steadyCanvas = (page) => page.addInitScript(() => {
  const real = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (kind) { return real.call(this, kind, { willReadFrequently: true }); };
});
// 지도가 다 움직인 뒤의 그림
async function settled(page) {
  for (let last = await picture(page); ;) {
    await page.waitForTimeout(400);
    const now = await picture(page);
    if (now === last) return now;
    last = now;
  }
}

test('내 위치를 점으로만 보여 주고, 움직이면 따라간다', async ({ page, context }) => {
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation(CENTER);
  await steadyCanvas(page);
  await page.goto('/map.html');
  const requests = [];
  page.on('request', (request) => requests.push(`${request.url()} ${request.postData() ?? ''}`));
  const note = page.locator('.map-note');
  const before = await settled(page);
  await locate(page).click();
  await expect(locate(page)).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => picture(page)).not.toBe(before);
  const dot = await settled(page);
  await expect(note).toHaveCount(0);

  // 오차가 커도 범위를 나타내는 원은 그리지 않고 글로만 알려 준다
  await context.setGeolocation({ ...CENTER, accuracy: 142 });
  await expect(note).toHaveText('위치가 약 142m까지 어긋날 수 있어요');
  expect(await settled(page) === dot).toBe(true);

  await context.setGeolocation({ ...CENTER, latitude: CENTER.latitude + 0.001 });
  await expect.poll(() => picture(page)).not.toBe(dot);
  await context.setGeolocation({ latitude: 37.5665, longitude: 126.978, accuracy: 12 });
  await expect(note).toHaveText(/^지금 캠퍼스 밖이에요 · 약 1\d\dkm$/);

  await locate(page).click();
  await expect(locate(page)).toHaveAttribute('aria-pressed', 'false');
  await expect(note).toHaveCount(0);
  // 위치는 주소에도 남기지 않고 어디로도 보내지 않는다
  await expect(page).toHaveURL(/map\.html$/);
  expect(requests.filter((request) => /37\.56|126\.97|36\.97|127\.87/.test(request))).toEqual([]);
});

test('지도를 옮긴 뒤 내 위치를 누르면 돌아오고, 다시 누르면 꺼진다', async ({ page, context }) => {
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation(CENTER);
  await steadyCanvas(page);
  await page.goto('/map.html');
  const before = await settled(page);
  await locate(page).click();
  await expect.poll(() => picture(page)).not.toBe(before);
  const dot = await settled(page);
  await page.locator('canvas').focus();
  await page.keyboard.press('ArrowLeft');
  expect(await settled(page) === dot).toBe(false);
  await locate(page).click();
  await expect(locate(page)).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(async () => await picture(page) === dot).toBe(true);
  await locate(page).click();
  await expect(locate(page)).toHaveAttribute('aria-pressed', 'false');
  expect(await settled(page) === dot).toBe(false);
});

test('휴대폰을 돌리면 점 옆의 화살표도 돈다', async ({ page, context }) => {
  // iPhone 은 시계 방향, 안드로이드의 alpha 는 시계 반대 방향이고 화면을 돌린 만큼 더한다
  expect(headingOf({ webkitCompassHeading: 90, alpha: 10, absolute: false }, 0)).toBe(90);
  expect(headingOf({ alpha: 270, absolute: true }, 0)).toBe(90);
  expect(headingOf({ alpha: 0, absolute: true }, 270)).toBe(270);
  // 북쪽을 모르거나 나침반이 없으면 점만 보여 준다
  expect(headingOf({ alpha: 40, absolute: false }, 0)).toBeNull();
  expect(headingOf({ alpha: null, absolute: true }, 0)).toBeNull();

  await context.grantPermissions(['geolocation']);
  await context.setGeolocation(CENTER);
  await steadyCanvas(page);
  // iPhone 처럼 단추를 누른 뒤에 나침반을 허용해야 값이 오게 한다
  await page.addInitScript(() => Object.assign(DeviceOrientationEvent, { requestPermission: async () => 'granted' }));
  await page.goto('/map.html');
  const turn = (heading) => page.evaluate((value) => { window.dispatchEvent(Object.assign(new DeviceOrientationEvent('deviceorientation'), { webkitCompassHeading: value })); }, heading);
  const before = await settled(page);
  await locate(page).click();
  await expect.poll(async () => await picture(page) === before).toBe(false);
  const dot = await settled(page);
  await turn(90);
  const right = await settled(page);
  expect(right === dot).toBe(false);
  await turn(91); // 작은 떨림에는 움직이지 않는다
  expect(await settled(page) === right).toBe(true);
  await turn(200);
  expect(await settled(page) === right).toBe(false);
});

test('위치를 쓸 수 없으면 까닭을 알려 준다', async ({ page }) => {
  // 권한을 거절한 것처럼 답하게 한다
  await page.addInitScript(() => {
    navigator.geolocation.watchPosition = (_, fail) => { setTimeout(() => fail({ code: 1, PERMISSION_DENIED: 1 })); return 1; };
  });
  await page.goto('/map.html');
  await locate(page).click();
  await expect(page.locator('.map-note')).toHaveText(/^위치 권한이 꺼져 있어요/);
  await expect(locate(page)).toHaveAttribute('aria-pressed', 'false');
  await page.addInitScript(() => Object.defineProperty(window, 'isSecureContext', { value: false }));
  await page.reload();
  await locate(page).click();
  await expect(page.locator('.map-note')).toHaveText(/^이 주소\(http\)에서는 위치를 쓸 수 없어요/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
});

// 자료의 0~1 좌표에 서 있는 것처럼 한다
const standAt = (context, [x, y]) => context.setGeolocation({ latitude: north - y * (north - south), longitude: west + x * (east - west), accuracy: 8 });
const walkText = ({ metres: length, steps }) => `걸어서 약 ${walkMinutes(length)}분${roundMetres(length)}m${steps ? ' · 계단이 있어요' : ''}`;

test('내 위치에서 출발하고, 걸으면 남은 거리가 줄어든다', async ({ page, context }) => {
  const findRoutes = createRouteFinder(campus);
  const goal = campus.buildings.e8.outline;
  const { points } = findRoutes(campus.buildings.e14.outline, goal)[0];
  const [first, later] = [points[2], points[Math.floor(points.length / 2)]];
  await context.grantPermissions(['geolocation']);
  await standAt(context, first);
  await page.goto('/map.html');
  await page.getByRole('button', { name: '길찾기', exact: true }).click();
  await page.getByRole('button', { name: '내 위치에서 출발' }).click();
  await expect(page).toHaveURL(/way=to&from=me$/);
  await expect(page.locator('.map-hint')).toHaveText('도착할 건물을 눌러요');
  await expect(info(page).locator('.end').first()).toHaveText('출발내 위치');
  await list(page).getByRole('button', { name: /^E8 / }).click();
  const result = info(page).getByRole('status');
  const [far, near] = [first, later].map((point) => findRoutes([[point]], goal)[0]);
  expect(near.metres).toBeLessThan(far.metres - 100);
  await expect(result).toHaveText(walkText(far));
  await standAt(context, later);
  await expect(result).toHaveText(walkText(near));
  // 주소에는 내 위치라는 것만 남고 어디인지는 남지 않는다
  await expect(page).toHaveURL(/map\.html\?way=to&from=me&to=e8$/);
  await expect(page.getByRole('button', { name: '출발과 도착 바꾸기' })).toBeDisabled();

  // 캠퍼스 밖이거나 위치를 끄면 길 대신 안내를 보여 준다
  await context.setGeolocation({ latitude: 37.5665, longitude: 126.978, accuracy: 12 });
  await expect(result).toHaveText(/^지금 캠퍼스 밖이라/);
  await locate(page).click();
  await expect(result).toHaveText('내 위치를 켜면 길을 보여 줘요.');
  await standAt(context, later);
  await page.getByRole('button', { name: '내 위치 켜기' }).click();
  await expect(result).toHaveText(walkText(near));
  // 출발을 건물로 바꾼다
  await info(page).locator('.end').first().click();
  await list(page).getByRole('button', { name: /^E14 / }).click();
  await expect(result).toHaveText('걸어서 약 8분510m');
});

test('건물을 보다가 내 위치에서 출발하면 그 건물이 도착이 된다', async ({ page, context }) => {
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation(CENTER);
  await page.goto('/map.html?b=e8');
  await page.getByRole('button', { name: '길찾기', exact: true }).click();
  await page.getByRole('button', { name: '내 위치에서 출발' }).click();
  await expect(page).toHaveURL(/way=to&from=me&to=e8$/);
  await expect(info(page).getByRole('status')).toHaveText(/^걸어서 약 \d+분\d+m/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  // 받은 링크로 열면 저절로 위치를 묻지 않고, 켜는 단추를 보여 준다
  await page.reload();
  await expect(locate(page)).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByRole('button', { name: '내 위치 켜기' })).toBeVisible();
});

test('다른 길로 걷는 동안 길의 차례가 바뀌어도 그 길을 이어서 보여 준다', async ({ page, context }) => {
  const findRoutes = createRouteFinder(campus);
  const goal = campus.buildings.w18.outline;
  const start = findRoutes(campus.buildings.e14.outline, goal)[1].points[1];
  const routes = findRoutes([[start]], goal);
  const west = routes.findIndex(({ points }) => points.some(([x]) => x * campus.width < 170));
  expect(west).toBeGreaterThan(0);
  const { points } = routes[west];
  const later = points[Math.floor(points.length * 0.6)];
  const next = findRoutes([[later]], goal);
  const same = closestRoute(campus, next, points);
  expect(same).not.toBe(west); // 걷다 보니 차례가 바뀌었다
  await context.grantPermissions(['geolocation']);
  await standAt(context, start);
  await page.goto('/map.html?way=to&from=me&to=w18');
  await page.getByRole('button', { name: '내 위치 켜기' }).click();
  const ways = page.getByRole('group', { name: '갈 수 있는 길' }).getByRole('button');
  await ways.nth(west).click();
  const result = info(page).getByRole('status');
  await expect(result).toHaveText(walkText(routes[west]));
  await standAt(context, later);
  await expect(result).toHaveText(walkText(next[same]));
  await expect(page).toHaveURL(same ? new RegExp(`r=${same}$`) : /to=w18$/);
});
