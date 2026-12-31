import { test, expect } from './fixtures.js';
import fs from 'node:fs';
import path from 'node:path';
import categories from '../public/data/categories.json' with { type: 'json' };

test('꿀팁마다 자기 그림이 하나씩 있다', () => {
  const images = categories.flatMap((category) => category.topics).flatMap((topic) => topic.cards).map((card) => card.image);
  expect(new Set(images).size).toBe(183);
  expect(images.filter((image) => !fs.existsSync(path.join(import.meta.dirname, `../public/assets/cards/${image}.webp`)))).toEqual([]);
});

test('홈에서 대분류를 누르면 소분류와 꿀팁 카드가 나온다', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: '로그인 없이 둘러보기' }).click();
  await page.getByRole('link', { name: '교내 편의시설' }).click();
  await expect(page).toHaveURL(/category\.html\?id=facility$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('교내 편의시설');
  await expect(page.locator('.category-count')).toHaveText('시리즈 6개 · 꿀팁 31개');
  await expect(page.getByRole('heading', { level: 2 })).toHaveText(['프린트·복사', '은행·우편·증명서', '학식', '교내 카페', '교내 편의점', '빌려 쓰는 공간']);
  await expect(page.locator('.card')).toHaveCount(31);
  await expect(page.locator('.card').first()).toHaveText('종합강의관 1층 복사실');

  await page.getByRole('link', { name: '뒤로' }).click();
  await expect(page.locator('#categories')).toBeVisible();
});

test('모든 대분류가 열리고 깨진 그림이 없다', async ({ page }) => {
  for (const category of categories) {
    await page.goto(`/category.html?id=${category.id}`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(category.name);
    await expect(page.locator('.card')).toHaveCount(category.topics.flatMap((topic) => topic.cards).length);
    await expect.poll(() => page.locator('img').evaluateAll((all) => all.filter((img) => img.complete ? !img.naturalWidth : img.loading !== 'lazy').map((img) => img.src))).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), category.name).toBeLessThanOrEqual(0);
  }
});

test('분류 화면에서 다른 꿀팁 둘러보기를 누르면 대분류 목록이 나온다', async ({ page }) => {
  await page.goto('/category.html?id=food');
  const browse = page.getByRole('link', { name: '다른 꿀팁 둘러보기' });
  expect((await browse.boundingBox()).height).toBeGreaterThanOrEqual(44);
  await browse.click();
  await expect(page).toHaveURL(/category\.html$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('꿀팁 전체보기');
  await expect(browse).toHaveCount(0);
  await page.getByRole('link', { name: '뒤로' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('맛집·놀거리');
});

test('소분류가 없는 대분류는 카드만 나온다', async ({ page }) => {
  await page.goto('/category.html?id=exchange');
  await expect(page.locator('.category-count')).toHaveText('꿀팁 1개');
  await expect(page.locator('.card')).toHaveText(['일본 교환학생 준비']);
  await expect(page.getByRole('heading', { level: 2 })).toHaveCount(0);
});

test('휴대폰에서는 전체 보기로 카드를 펼치고 접는다', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'PC 는 처음부터 모두 보인다');
  await page.goto('/category.html?id=facility');
  const last = page.locator('.topic').first().locator('.card').last();
  await expect(last).not.toBeInViewport();
  const button = page.getByRole('button', { name: '프린트·복사 전체 보기' });
  await button.click();
  await expect(button).toHaveAttribute('aria-expanded', 'true');
  await expect(last).toBeInViewport();
  await button.click();
  await expect(last).not.toBeInViewport();
});

test('전체보기와 없는 분류 주소는 대분류 목록을 보여 준다', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: '로그인 없이 둘러보기' }).click();
  await page.getByRole('link', { name: '꿀팁 전체보기' }).click();
  for (const url of [null, '/category.html?id=nothing']) {
    if (url) await page.goto(url);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('꿀팁 전체보기');
    await expect(page.locator('.category-count')).toHaveText('대분류 14개 · 꿀팁 183개');
    await expect(page.locator('.all-categories a')).toHaveCount(14);
  }
  await page.getByRole('link', { name: '숨은 장소' }).click();
  await expect(page.locator('.card')).toHaveCount(55);
});

test('어두운 화면은 분류 화면에서도 이어진다', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: '로그인 없이 둘러보기' }).click();
  await page.locator('#theme').click();
  await page.goto('/category.html?id=facility');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});
