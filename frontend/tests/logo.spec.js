import { readFileSync } from 'node:fs';
import { test, expect } from './fixtures.js';

const shown = (page) => page.locator('.logo img:visible');

test('홈은 크림 로고, 안쪽 화면은 버건디 로고이고 어두운 화면에서는 크림 로고다', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: '로그인 없이 둘러보기' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'KNUTIPS' })).toBeVisible();
  await expect(shown(page)).toHaveAttribute('src', /logo-cream.webp$/);

  await page.goto('/category.html');
  await expect(shown(page)).toHaveAttribute('src', /logo-burgundy.webp$/);
  await expect(shown(page)).toHaveJSProperty('naturalWidth', 960);
  await page.locator('#theme').click();
  await expect(shown(page)).toHaveAttribute('src', /logo-cream.webp$/);
  await page.getByRole('link', { name: 'KNUTIPS 홈' }).click();
  await expect(page.locator('#categories')).toBeVisible();
});

test('설치할 때 쓰는 아이콘이 모두 있고 적힌 크기와 같다', async ({ page }) => {
  await page.goto('/');
  const manifest = JSON.parse(readFileSync('public/manifest.webmanifest', 'utf8'));
  const icons = manifest.icons.map(({ src, sizes }) => ['/' + src, Number(sizes.split('x')[0])]);
  icons.push([await page.locator('link[rel="apple-touch-icon"]').getAttribute('href'), 180]);
  expect(manifest.icons.some(({ purpose }) => purpose === 'maskable')).toBe(true);
  for (const [src, size] of icons) {
    expect(await page.evaluate(async (url) => {
      const img = new Image();
      img.src = url;
      await img.decode();
      return [img.naturalWidth, img.naturalHeight];
    }, src), src).toEqual([size, size]);
  }
});
