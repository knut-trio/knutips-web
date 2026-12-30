import { test, expect } from './fixtures.js';

test('로고 1초 뒤 누티가 0.5초간 올라오고 1초간 머문 다음 로그인 화면이 된다', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-29T09:00:00+09:00') });
  await page.clock.pauseAt(new Date('2026-12-29T09:01:00+09:00'));
  await page.goto('/');
  const mascot = page.locator('.peek');
  const guest = page.getByRole('button', { name: '로그인 없이 둘러보기' });
  await expect(page.locator('.intro').getByRole('heading', { name: 'KNUTIPS' })).toBeVisible();
  await expect(page.locator('.intro h1 img')).toHaveAttribute('src', /logo-cream.webp$/);
  await expect(page.locator('.intro h1 img')).toHaveJSProperty('naturalWidth', 960);
  await expect(page.locator('.intro')).toHaveCSS('background-color', 'rgb(119, 14, 6)');
  await page.clock.runFor(999);
  await expect(page.locator('.intro section')).toHaveCSS('opacity', '0');
  await expect(mascot).not.toBeInViewport();
  await page.clock.runFor(1);
  await expect(page.locator('.revealing .peek')).toHaveAttribute('src', /nuti-welcome.webp$/);
  await expect(mascot).toHaveCSS('transition-timing-function', 'ease-in-out, ease-in-out');
  await expect(mascot).toHaveCSS('transition-duration', '0.5s, 0.3s');
  await expect(mascot).toHaveCSS('transition-delay', '0s, 1.5s');
  await expect(page.locator('.welcome-content')).toHaveCSS('transition-delay', '1.5s');
  expect(await mascot.evaluate((img) => {
    const box = img.getBoundingClientRect();
    return Math.abs(box.left + box.width / 2 - innerWidth / 2);
  })).toBeLessThan(1);
  expect(await mascot.evaluate((img) => img.naturalWidth)).toBeGreaterThan(0);
  await page.clock.runFor(2149);
  await expect(page.locator('.login')).toHaveCount(0);
  await expect(page.locator('.welcome section')).toHaveJSProperty('inert', true);
  await guest.evaluate((button) => button.focus());
  await expect(guest).not.toBeFocused();
  await page.clock.runFor(1);
  await expect(page.locator('.welcome section')).toHaveJSProperty('inert', false);
  await expect(guest).toBeVisible();
  await expect(mascot).toHaveCount(0);
  await expect(page.locator('.login')).toHaveCSS('background-color', 'rgb(119, 14, 6)');
  await expect(page.locator('.login section')).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  const wave = page.locator('.login .wave');
  await expect(wave).toHaveAttribute('src', /nuti-wave.webp$/);
  expect(await wave.evaluate((img) => img.naturalWidth)).toBeGreaterThan(0);
  await expect(page.getByText('무엇이 궁금하세요?')).toHaveCount(0);
  await expect(page.locator('.nav')).toHaveCount(0);
});

test('둘러보면 관심사를 묻지 않고 프로필에서 다시 로그인할 수 있다', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: '로그인 없이 둘러보기' }).click();
  await expect(page.locator('#categories')).toBeVisible();
  await page.reload();
  await page.getByRole('link', { name: '프로필' }).click();
  await expect(page.getByText('무엇이 궁금하세요?')).toHaveCount(0);
  await page.getByRole('button', { name: '로그인', exact: true }).click();
  await expect(page.locator('.login')).toBeVisible();
  await expect(page.locator('.intro')).toHaveCount(0);
});
