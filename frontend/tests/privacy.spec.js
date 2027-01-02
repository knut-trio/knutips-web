import { test, expect } from './fixtures.js';

test('로그인 화면에서 처리방침을 읽고 돌아온다', async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem('knutips.introSeen', '1'));
  await page.goto('/');
  await expect(page.getByText('로그인하면 학교 정보, 찜, 챗봇 대화를 계정에 저장해요.')).toBeVisible();
  await page.getByRole('link', { name: '개인정보 처리방침' }).click();
  await expect(page).toHaveURL('/privacy.html');
  await expect(page.getByRole('heading', { name: '개인정보 처리방침' })).toBeVisible();
  await expect(page.getByRole('heading', { name: '언제 지우나요?' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'knutips26@gmail.com' })).toHaveAttribute('href', 'mailto:knutips26@gmail.com');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await page.goBack();
  await expect(page.getByRole('button', { name: '로그인 없이 둘러보기' })).toBeVisible();
});

test('설정에서도 처리방침을 연다', async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem('knutips.introSeen', '1'));
  await page.goto('/profile.html');
  await page.getByRole('button', { name: '로그인 없이 둘러보기' }).click();
  await page.getByRole('button', { name: '설정', exact: true }).click();
  await page.getByRole('link', { name: '개인정보 처리방침' }).click();
  await expect(page.getByRole('heading', { name: '무엇을 저장하나요?' })).toBeVisible();
});
