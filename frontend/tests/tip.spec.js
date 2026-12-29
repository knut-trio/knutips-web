import { test, expect } from './fixtures.js';
import categories from '../public/data/categories.json' with { type: 'json' };
import tips from '../public/data/tips.json' with { type: 'json' };

const cards = categories.flatMap((category) => category.topics).flatMap((topic) => topic.cards);

test('꿀팁 183개마다 상세 내용이 있고 주소가 바르다', () => {
  expect(Object.keys(tips).sort()).toEqual(cards.map((card) => card.image).sort());
  for (const [id, tip] of Object.entries(tips)) {
    expect(tip.content.flatMap((group) => group.items).length, id).toBeGreaterThan(0);
    for (const url of [tip.map, ...(tip.places ?? []).map((place) => place.map), ...(tip.links ?? []).map((link) => link.url)]) {
      if (url) expect(url, id).toMatch(/^https?:\/\/\S+$/);
    }
    for (const other of tip.related ?? []) expect(tips, id).toHaveProperty([other.id]);
  }
});

test('카드를 누르면 상세 화면이 열리고 뒤로 가면 보던 분류로 돌아온다', async ({ page }) => {
  await page.goto('/category.html?id=facility');
  await page.getByRole('link', { name: '종합강의관 1층 복사실' }).click();
  await expect(page).toHaveURL(/tip\.html\?id=facility-01$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('종합강의관 1층 복사실');
  await expect(page.locator('.crumb')).toHaveText('교내 편의시설 › 프린트·복사');
  await expect(page.locator('.facts')).toContainText('09:00~18:00');
  await expect(page.locator('.facts')).toContainText('2026년 10월 7일');
  await expect(page.getByRole('link', { name: '지도에서 보기' })).toHaveAttribute('href', 'https://naver.me/xOdMfdXy');

  await page.getByRole('link', { name: '뒤로' }).click();
  await expect(page).toHaveURL(/category\.html\?id=facility$/);
});

test('링크로 바로 들어와도 뒤로 가면 그 분류로 간다', async ({ page }) => {
  await page.goto('/tip.html?id=transport-11');
  await page.getByRole('link', { name: '뒤로' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('교통');
});

for (const [index, category] of categories.entries()) {
  test(`${category.name} 상세 화면이 모두 열린다`, async ({ page }) => {
    test.setTimeout(60000);
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    for (const card of categories[index].topics.flatMap((topic) => topic.cards)) {
      await page.goto(`/tip.html?id=${card.image}`);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(card.title);
      await expect(page.locator('.tip-list li').first()).toHaveText(tips[card.image].content[0].items[0]);
      await expect.poll(() => page.locator('.tip-image').evaluate((img) => img.naturalWidth), card.image).toBe(360);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), card.image).toBeLessThanOrEqual(0);
    }
    expect(errors).toEqual([]);
  });
}

test('저장한 꿀팁은 전체보기 맨 위에 나오고 다시 누르면 빠진다', async ({ page }) => {
  await page.goto('/category.html');
  await expect(page.getByRole('heading', { name: '저장한 꿀팁' })).toHaveCount(0);
  await page.goto('/tip.html?id=life-02');
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await page.goto('/category.html');
  await expect(page.getByRole('heading', { name: '저장한 꿀팁' })).toBeVisible();
  await page.locator('.card').click();
  await page.getByRole('button', { name: '저장함' }).click();
  await page.goto('/category.html');
  await expect(page.locator('.card')).toHaveCount(0);
});

test('없는 꿀팁 주소는 안내와 전체보기 단추를 보여 준다', async ({ page }) => {
  await page.goto('/tip.html?id=nothing');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('꿀팁을 찾지 못했어요');
  await page.getByRole('link', { name: '꿀팁 전체보기' }).click();
  await expect(page.locator('.all-categories a')).toHaveCount(14);
});

test('카드를 보고 뒤로 오면 펼친 줄과 보던 자리가 그대로다', async ({ page }) => {
  await page.goto('/category.html?id=facility');
  const expand = page.getByRole('button', { name: '프린트·복사 전체 보기' });
  if (await expand.isVisible()) await expand.click();
  const card = page.locator('.topic').nth(3).locator('.card').first();
  await card.scrollIntoViewIfNeeded();
  const before = await page.evaluate(() => window.scrollY);
  expect(before).toBeGreaterThan(0);
  await card.click();
  await expect(page.locator('.tip-image')).toBeVisible();
  expect(await page.evaluate(() => window.scrollY)).toBe(0);

  await page.getByRole('link', { name: '뒤로' }).click();
  await expect(card).toBeInViewport();
  expect(Math.abs(await page.evaluate(() => window.scrollY) - before)).toBeLessThan(2);
  if (await expand.isVisible()) await expect(expand).toHaveAttribute('aria-expanded', 'true');
});

test('내용을 읽지 못하면 안내를 보여 준다', async ({ page }) => {
  await page.route('**/data/tips.json', (route) => route.abort());
  await page.goto('/tip.html?id=facility-01');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('화면을 불러오지 못했어요');
});
