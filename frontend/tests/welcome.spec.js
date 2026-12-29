import { test, expect } from './fixtures.js';

test('처음 0.5초는 로고, 다음 0.5초는 누티, 1초부터 로그인만 보여 준다', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-29T09:00:00+09:00') });
  await page.clock.pauseAt(new Date('2026-12-29T09:01:00+09:00'));
  await page.goto('/');
  const mascot = page.locator('.welcome img');
  await expect(page.locator('.intro h1')).toHaveText('KNUTIPS');
  await expect(page.locator('.intro h1')).toHaveCSS('color', 'rgb(255, 255, 255)');
  await expect(page.locator('.intro')).toHaveCSS('background-color', 'rgb(119, 14, 6)');
  await page.clock.runFor(499);
  await expect(mascot).not.toHaveClass('peek');
  await expect(mascot).not.toBeInViewport();
  await page.clock.runFor(1);
  await expect(mascot).toHaveClass('peek');
  expect(await mascot.evaluate((img) => img.naturalWidth)).toBeGreaterThan(0);
  await page.clock.runFor(499);
  await expect(page.locator('.login')).toHaveCount(0);
  await page.clock.runFor(1);
  await expect(page.getByRole('button', { name: '로그인 없이 둘러보기' })).toBeVisible();
  await expect(page.getByText('무엇이 궁금한가요?')).toHaveCount(0);
  await expect(page.locator('.nav')).toHaveCount(0);
});

test('둘러보면 관심사를 묻지 않고 프로필에서 다시 로그인할 수 있다', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: '로그인 없이 둘러보기' }).click();
  await expect(page.locator('#categories')).toBeVisible();
  await page.reload();
  await page.getByRole('link', { name: '프로필' }).click();
  await expect(page.getByText('무엇이 궁금한가요?')).toHaveCount(0);
  await page.getByRole('button', { name: '로그인', exact: true }).click();
  await expect(page.locator('.login')).toBeVisible();
  await expect(page.locator('.intro')).toHaveCount(0);
});
