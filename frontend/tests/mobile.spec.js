import { test, expect } from './fixtures.js';

test.skip(({ isMobile }) => !isMobile, '휴대폰에서만 본다');
test.beforeEach(({ page }) => page.addInitScript(() => sessionStorage.setItem('knutips.guest', '1')));

test('키보드가 열려 화면이 낮아지면 하단 메뉴를 숨기고 질문 칸을 맨 아래에 둔다', async ({ page }) => {
  await page.goto('/chat.html');
  const nav = page.locator('.nav');
  const question = page.getByLabel('질문', { exact: true });
  await question.focus();
  await expect(nav).toBeVisible();
  // 안드로이드에서는 키보드만큼 화면이 줄어든다
  await page.setViewportSize({ width: 360, height: 400 });
  await expect(nav).toBeHidden();
  await expect(question).toBeInViewport({ ratio: 1 });
  await question.blur();
  await expect(nav).toBeVisible();
});

test('작은 글자 단추도 손가락으로 누를 만큼 크다', async ({ page }) => {
  const heights = (selector) => page.locator(selector).evaluateAll((all) => all.map((item) => item.getBoundingClientRect().height));
  await page.goto('/');
  await expect(page.locator('.more-link').first()).toBeVisible();
  const found = await heights('.more-link');
  await page.goto('/tip.html?id=facility-01');
  await expect(page.locator('.crumb a')).toBeVisible();
  found.push(...await heights('.crumb a, .fact dd a'));
  expect(found.length).toBeGreaterThan(4);
  expect(Math.min(...found)).toBeGreaterThanOrEqual(44);
});
