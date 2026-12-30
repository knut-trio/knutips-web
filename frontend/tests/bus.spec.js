import { test, expect } from './fixtures.js';
import bus from '../public/data/bus.json' with { type: 'json' };
import { dayOf, nextBuses } from '../src/lib/bus.ts';

const lines = (page) => page.locator('.bus-line');
const line = (page, name) => lines(page).filter({ has: page.getByRole('heading', { name }) });
// 한국 시각을 정해 두고 화면을 연다
async function openAt(page, time, path = '/bus.html') {
  await page.clock.install({ time: new Date(`${time}:00+09:00`) });
  await page.goto(path);
}
// 서버 대신 실시간 도착을 알려 준다. 시험이 끝나기 전에 바꿀 수 있게 함수로 받는다
const answerWith = (page, arrivals) => page.route('**/api/bus/arrivals', (route) => {
  const json = arrivals();
  return json ? route.fulfill({ json }) : route.fulfill({ status: 503 });
});
const [, , cityOut] = bus.out;
const coming = (number, seconds, stops, routeId = cityOut.routes[0], stopId = cityOut.stopId) => ({ stopId, routeId, number, seconds, stops });

// 서버가 없을 때와 같게 둔다
test.beforeEach(({ page }) => answerWith(page, () => null));

test('시간표의 시각과 방학, 공휴일이 알맞게 적혀 있다', () => {
  for (const { name, stopId, routes, termOnly, weekday, weekend } of [...bus.out, ...bus.in]) {
    for (const times of [weekday, weekend]) {
      expect(times, name).toEqual([...new Set(times)].sort());
      for (const time of times) expect(time, name).toMatch(name === '100번대' ? /^([01]\d|2[0-3]):[0-5]\d 1\d\d$/ : /^([01]\d|2[0-3]):[0-5]\d$/);
    }
    expect(weekday.length, name).toBeGreaterThan(0);
    expect(weekend.length > 0, name).toBe(!termOnly);
    expect(stopId, name).toMatch(/^272\d{6}$/);
    expect(routes.length, name).toBeGreaterThan(0);
    for (const route of routes) expect(route, name).toMatch(/^272\d{6}$/);
  }
  for (const { from, to } of bus.breaks) expect(from < to).toBe(true);
  for (const date of bus.holidays) expect([0, 6], date).not.toContain(new Date(date).getUTCDay());
});

test('평일, 주말, 공휴일, 방학을 가려 다음 버스 2대를 고른다', () => {
  const [school, , city] = bus.out;
  const times = (item, now) => nextBuses(bus, item, now).map(({ time }) => time);
  expect(nextBuses(bus, school, '2027-03-02T08:42')).toEqual([{ time: '08:42', number: '', left: 0, item: '08:42' }, { time: '09:05', number: '', left: 23, item: '09:05' }]);
  expect(times(school, '2027-03-02T20:32')).toEqual(['20:32']);
  expect(times(school, '2027-03-02T20:33')).toEqual([]);
  expect(times(school, '2027-02-26T08:00')).toEqual([]); // 방학의 마지막 평일
  expect(times(school, '2027-03-01T08:00')).toEqual([]); // 삼일절
  expect(times(school, '2027-03-06T08:00')).toEqual([]); // 토요일
  expect(dayOf(bus, '2027-03-01')).toEqual({ kind: 'weekend', rest: undefined });
  expect(dayOf(bus, '2027-02-28').rest).toBeTruthy();
  expect(times(city, '2026-12-30T16:07')).toHaveLength(2); // 100번대는 방학에도 다닌다
  expect(nextBuses(bus, city, '2027-03-06T07:00')[0].time).toBe(city.weekend[0].slice(0, 5));
});

test('오고 있는 버스를 시간표와 합치고 같은 버스는 한 번만 보여 준다', () => {
  const now = '2026-12-30T17:00';
  const line = { ...cityOut, weekday: ['16:55 121', '17:05 111', '17:12 121', '17:20 142'] };
  const live = (number, time, stops = 3) => ({ stopId: line.stopId, routeId: line.routes[0], number, time, stops });
  const next = (arrivals) => nextBuses(bus, line, now, arrivals).map(({ time, number, stops }) => `${time} ${number}${stops === undefined ? '' : ' 실시간'}`);
  expect(next([])).toEqual(['17:05 111', '17:12 121']);
  expect(next([live('111', '17:09')])).toEqual(['17:09 111 실시간', '17:12 121']); // 늦게 오는 버스
  expect(next([live('121', '17:02')])).toEqual(['17:02 121 실시간', '17:05 111']); // 16:55 버스가 늦었다. 17:12 버스는 남는다
  expect(next([live('142', '17:30'), live('121', '17:12')])).toEqual(['17:05 111', '17:12 121 실시간']);
  expect(next([live('157', '17:50')])).toEqual(['17:05 111', '17:12 121']); // 더 빨리 오는 시간표의 버스를 가리지 않는다
  expect(next([{ ...live('111', '17:01'), routeId: '272000000' }, { ...live('111', '17:01'), stopId: '272000000' }])).toEqual(['17:05 111', '17:12 121']);
  const [school] = bus.out;
  const onSchool = { stopId: school.stopId, routeId: school.routes[0], number: '999', time: '09:07', stops: 1 };
  expect(nextBuses(bus, school, '2026-12-30T09:00', [onSchool])).toEqual([]); // 방학에는 쉰다
  expect(nextBuses(bus, school, '2027-03-02T09:00', [onSchool])[0]).toEqual({ time: '09:07', number: '', stops: 1, left: 7, item: '09:05' });
});

test('오고 있는 버스를 실시간으로 보여 주고, 끊기면 시간표로 돌아간다', async ({ page }) => {
  let arrivals = [coming('172', 156, 3), coming('111', 420, 9)];
  await answerWith(page, () => arrivals);
  await openAt(page, '2026-12-30T17:00');
  const city = line(page, '100번대');
  const next = city.locator('.bus-next li');
  await expect(next).toHaveText(['다음 버스실시간17:02172번 · 2분 뒤3정류장 전', '그다음 버스실시간17:07111번 · 7분 뒤9정류장 전']);
  await expect(city.locator('.bus-estimate')).toHaveCount(0);
  await expect(page.locator('.credit')).toContainText('실시간: 국토교통부');
  arrivals = [coming('172', 20, 1)];
  await page.clock.runFor(31_000);
  await expect(next.first()).toHaveText('다음 버스실시간17:00172번 · 곧 도착해요1정류장 전');
  arrivals = null;
  await page.clock.runFor(31_000);
  await expect(city.locator('.bus-next em')).toHaveCount(0);
  await expect(next).toHaveCount(2);
  await expect(city.locator('.bus-estimate')).toBeVisible();
});

test('지도에서 버스 화면을 열고 뒤로 가면 지도로 돌아온다', async ({ page }) => {
  await page.goto('/map.html');
  await page.getByRole('link', { name: '버스', exact: true }).click();
  await expect(page).toHaveURL(/\/bus\.html$/);
  await expect(page.getByRole('heading', { name: '버스 시간' })).toBeVisible();
  await page.getByRole('link', { name: '뒤로' }).click();
  await expect(page).toHaveURL(/\/map\.html$/);
});

test('학기 중에는 다음 버스 2대를 보여 주고 시간이 지나면 바뀐다', async ({ page }) => {
  await openAt(page, '2027-03-02T09:00');
  const next = line(page, '999번').locator('.bus-next li');
  await expect(next).toHaveText(['다음 버스09:055분 뒤', '그다음 버스09:2828분 뒤']);
  await page.clock.runFor(6 * 60 * 1000);
  await expect(next).toHaveText(['다음 버스09:2822분 뒤', '그다음 버스09:5145분 뒤']);
  await expect(line(page, '700번').locator('.bus-next li').first()).toHaveText('다음 버스12:55');
});

test('방학에는 쉬는 버스를 알리고 100번대를 먼저 보여 준다', async ({ page }) => {
  await openAt(page, '2026-12-30T16:07');
  await expect(lines(page).getByRole('heading', { level: 2 })).toHaveText(['100번대', '999번', '700번']);
  await expect(line(page, '100번대').locator('.bus-next li')).toHaveCount(2);
  await expect(line(page, '999번')).toContainText('방학이라 2027.02.28까지 쉬어요');
  await expect(line(page, '999번').locator('.bus-next')).toHaveCount(0);
});

test('주말과 막차 뒤에는 까닭을 알려 준다', async ({ page }) => {
  await openAt(page, '2027-03-06T23:50');
  await expect(line(page, '999번').locator('.bus-closed')).toHaveText('주말과 공휴일에는 다니지 않아요');
  await expect(line(page, '100번대').locator('.bus-closed')).toHaveText('오늘 버스는 모두 지나갔어요');
});

test('방향을 바꾸고 전체 시간표를 편다', async ({ page }) => {
  await openAt(page, '2027-03-02T09:00');
  await page.getByRole('tab', { name: '학교에서 나가기' }).press('ArrowRight');
  await expect(page.getByRole('tab', { name: '학교로 오기' })).toBeFocused();
  await expect(page.getByRole('tab', { name: '학교로 오기' })).toHaveAttribute('aria-selected', 'true');
  const school = line(page, '999번');
  await expect(school.locator('.bus-stop')).toContainText('터미널(하이마트 건너편)');
  await school.getByText('전체 시간표').click();
  await expect(school.locator('.bus-times li:not([class])')).toHaveText(bus.in[0].weekday.filter((time) => time < '09:00' || time > nextBuses(bus, bus.in[0], '2027-03-02T09:00')[1].time));
  const city = line(page, '100번대');
  await city.getByText('전체 시간표').click();
  await expect(city.locator('section').first().locator('li')).toHaveCount(bus.in[2].weekday.length);
  await expect(city.locator('section').first().getByRole('heading')).toHaveText(['평일', '오전', '오후']);
  await expect(city.locator('section').first().locator('.bus-times').first().locator('li').last()).toContainText(bus.in[2].weekday.findLast((item) => item < '12').slice(0, 5));
});

test('다음 버스와 그다음 버스를 오늘 시간표에서 색으로 알려 준다', async ({ page }) => {
  let arrivals = null;
  await answerWith(page, () => arrivals);
  await openAt(page, '2027-03-02T17:00');
  const marked = (name) => line(page, name).locator('.bus-times li[class]');
  for (const summary of await page.locator('summary').all()) await summary.click();
  await expect(marked('999번')).toHaveText(['17:28다음 버스', '18:47그다음 버스']);
  await expect(marked('700번')).toHaveText(['17:00다음 버스', '18:15그다음 버스']);
  await expect(marked('100번대')).toHaveText(['17:08172번다음 버스', '17:23111번그다음 버스']);
  // 늦게 오는 버스는 시간표에 적힌 원래 시각에 표시한다. 순서가 바뀌면 색도 따라간다
  arrivals = [coming('172', 30 * 60, 12)];
  await page.clock.runFor(31_000);
  await expect(marked('100번대')).toHaveText(['17:23111번다음 버스', '17:28141번그다음 버스']);
  arrivals = [coming('172', 14 * 60, 9)];
  await page.clock.runFor(31_000);
  await expect(marked('100번대')).toHaveText(['17:08172번다음 버스', '17:23111번그다음 버스']);
  await expect(line(page, '100번대').locator('.bus-next li').first()).toContainText('17:15');
});

test('주말에는 주말 시간표를 위에 두고 거기에만 색을 칠한다', async ({ page }) => {
  await openAt(page, '2027-03-06T10:00');
  const city = line(page, '100번대');
  await city.getByText('전체 시간표').click();
  await expect(city.locator('section h3')).toHaveText(['주말·공휴일', '평일']);
  await expect(city.locator('section').first().locator('li[class]')).toHaveCount(2);
  await expect(city.locator('section').last().locator('li[class]')).toHaveCount(0);
});

for (const [theme, locale] of [['light', 'ko'], ['dark', 'en'], ['light', 'zh-CN']]) {
  test(`${locale} 버스 화면과 지도가 옆으로 넘치지 않는다`, async ({ page, isMobile }) => {
    await page.setViewportSize(isMobile ? { width: 390, height: 844 } : { width: 1440, height: 900 });
    await page.addInitScript(([mode, language]) => {
      localStorage.setItem('theme', mode);
      localStorage.setItem('knutips.locale', language);
    }, [theme, locale]);
    await answerWith(page, () => [coming('172', 156, 3)]);
    await openAt(page, '2027-03-02T09:00');
    if (locale !== 'ko') await expect(page.locator('main')).not.toContainText(/[가-힣]/);
    for (const summary of await page.locator('summary').all()) await summary.click();
    const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(await overflow()).toBeLessThanOrEqual(0);
    await page.goto('/map.html');
    await expect(page.locator('.campus-head .button')).toBeVisible();
    expect(await overflow()).toBeLessThanOrEqual(0);
  });
}
