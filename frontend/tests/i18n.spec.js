import { readFileSync } from 'node:fs';
import { test, expect } from './fixtures.js';
import { messages } from '../src/locales/messages.ts';
import { fillTitles } from '../scripts/translate-notices.mjs';

const json = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));

test('중복 공지는 한 번만 번역하고 검토한 제목은 유지한다', async () => {
  const labels = { ko: {}, en: { '장학 안내': 'Funding news' }, zh: {} };
  const boards = [{ items: [{ title: '장학 안내' }, { title: '장학 안내' }] }];
  const calls = [];
  const translate = async (title) => {
    calls.push(title);
    return { en: 'Scholarship updates', zh: '奖学金通知' };
  };
  await fillTitles(boards, labels, translate);
  await fillTitles(boards, labels, translate);
  expect(calls).toEqual(['장학 안내']);
  expect(labels.en['장학 안내']).toBe('Funding news');
  expect(labels.zh['장학 안내']).toBe('奖学金通知');
});

test('새로 쓰거나 바꾼 한국어 내용에 영어·중국어 번역이 있고 값 자리가 일치한다', () => {
  const korean = new Set();
  for (const name of ['banners', 'buildings', 'bus', 'categories', 'interests', 'notices', 'quest', 'schedule', 'shortcuts', 'tips']) {
    JSON.stringify(json('../public/data/' + name + '.json'), (_, value) => {
      if (typeof value === 'string' && /[가-힣]/.test(value)) korean.add(value);
      return value;
    });
  }
  for (const locale of ['en', 'zh']) {
    const labels = json('../src/locales/' + locale + '.json');
    expect([...korean].filter((key) => !labels[key]?.trim() || labels[key] === key), locale).toEqual([]);
  }
  for (const [key, pair] of Object.entries(messages)) {
    expect(pair, key).toHaveLength(2);
    for (const value of pair) {
      expect(value.trim(), key).toBeTruthy();
      expect(value.includes('{}'), key).toBe(key.includes('{}'));
    }
  }
});

test('첫 로그인에서 언어를 고르고 둘러본 뒤 홈과 비회원 프로필에서 다시 바꾼다', async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem('knutips.introSeen', '1'));
  await page.route('https://accounts.google.com/gsi/client', (route) => route.fulfill({
    contentType: 'application/javascript',
    body: `window.google = { accounts: { id: { initialize() {}, renderButton(el, opts) { el.textContent = opts.locale } } } };`,
  }));
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ko');
  await page.getByRole('button', { name: 'English' }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  if (process.env.VITE_GOOGLE_CLIENT_ID) await expect(page.locator('.google-login')).toHaveText('en');
  await page.reload();
  await expect(page.locator('.intro')).toHaveCount(0);
  await page.getByRole('button', { name: 'Continue as a guest' }).click();
  await expect(page.getByRole('tab').first()).toHaveText('Academic');
  await expect(page.locator('#notice-items')).not.toContainText(/[가-힣]/);
  await page.getByRole('combobox', { name: 'Language' }).selectOption('zh-CN');
  await expect(page.getByRole('tab').first()).toHaveText('教务');
  await expect(page.getByRole('tab').first()).toHaveAttribute('data-board', '학사');
  await page.getByRole('link', { name: '我的', exact: true }).click();
  await page.getByRole('button', { name: '设置' }).click();
  await page.getByRole('button', { name: '한국어' }).click();
  await expect(page.getByRole('heading', { name: '내 집' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'ko');
});

test('언어를 바꿔도 로그인과 찜, 관심사가 유지되고 한국어로도 건물을 찾는다', async ({ page, isMobile }) => {
  await page.setViewportSize(isMobile ? { width: 390, height: 844 } : { width: 1440, height: 900 });
  await page.addInitScript(() => {
    sessionStorage.setItem('knutips.profile', JSON.stringify({ sub: 'intl', name: 'Alex' }));
    if (!localStorage.getItem('knutips.locale')) localStorage.setItem('knutips.locale', 'en');
    localStorage.setItem('theme', 'dark');
  });
  await page.goto('/profile.html');
  await page.getByText('Scholarships', { exact: true }).click();
  await page.getByRole('button', { name: 'Save interests' }).click();
  await expect(page.locator('#categories')).toBeVisible();
  await page.goto('/tip.html?id=facility-01');
  await expect(page.locator('.tip-body')).toContainText('Print course materials');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await page.getByRole('link', { name: 'Profile', exact: true }).click();
  await page.getByRole('button', { name: 'My info', exact: true }).click();
  await page.getByRole('button', { name: 'Edit interests' }).click();
  await page.getByText('Clubs', { exact: true }).click();
  await page.getByRole('button', { name: 'Save interests' }).click();
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('button', { name: '简体中文' }).click();
  await expect(page.locator('h1')).toHaveText('Alex的家');
  await page.reload();
  await expect(page.locator('h1')).toContainText('Alex');
  await page.getByRole('button', { name: '我的信息', exact: true }).click();
  await expect(page.locator('.chosen li')).toHaveText(['奖学金', '社团']);
  await page.getByRole('button', { name: '关闭' }).click();
  await page.getByRole('button', { name: '收藏', exact: true }).click();
  await expect(page.locator('.bookmarks a')).toHaveText('综合教学楼一楼复印店');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await page.getByRole('link', { name: '地图', exact: true }).click();
  for (const query of ['중앙도서관', '中央图书馆', 'W20']) {
    await page.getByRole('searchbox').fill(query);
    await expect(page.locator('.buildings')).toContainText('中央图书馆 (중앙도서관)');
  }
});
