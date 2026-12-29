import { test, expect } from './fixtures.js';

// 디데이와 배너는 날짜에 따라 바뀌므로 오늘을 고정한다
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-29T10:00:00+09:00'));
  await page.goto('/');
  await page.getByRole('button', { name: '로그인 없이 둘러보기' }).click();
  await expect(page.locator('#categories')).toBeVisible();
});

test('대분류가 분류표 순서대로 나오고 아이콘이 모두 뜬다', async ({ page }) => {
  await expect(page.locator('#categories .tile-label')).toHaveText([
    '학사일정', '장학금', '수강신청', '교환학생', '동아리', '취업 및 진로', '기숙사', '교내 편의시설',
    '학교생활 꿀팁', '학생 지원', '교통', '자취·생활', '숨은 장소', '맛집·놀거리', '전체보기',
  ]);
  await expect(page.locator('#shortcuts li')).toHaveCount(11);
  await expect(page.locator('#ask li')).toHaveCount(5);
  await expect.poll(() => page.locator('img').evaluateAll((all) => all.filter((img) => !img.complete || !img.naturalWidth).map((img) => img.src))).toEqual([]);
});

test('다가오는 일정은 가까운 순서로 세 개, 남은 날수를 센다', async ({ page }) => {
  await expect(page.locator('.dday-name')).toHaveText(['국가장학금 마감', '수강신청', '등록 시작']);
  await expect(page.locator('.dday-count')).toHaveText(['D-9', 'D-27', 'D-55']);
});

test('날짜가 지난 일정과 배너는 사라진다', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2027-01-25T10:00:00+09:00'));
  await page.reload();
  await expect(page.locator('.dday-name')).toHaveText(['수강신청', '등록 시작', '개강']);
  await expect(page.locator('.dday-count').first()).toHaveText('D-Day');
  await expect(page.locator('#banners li')).toHaveCount(2);
});

test('PC 에서는 단추로 배너를 넘긴다', async ({ page, isMobile }) => {
  test.skip(isMobile, '휴대폰은 손으로 민다');
  await expect(page.locator('#banners li').nth(0)).toBeInViewport();
  await page.locator('#banner-next').click();
  await expect(page.locator('#banners li').nth(1)).toBeInViewport({ ratio: 0.9 });
});

test('공지 탭을 누르면 목록과 더보기 주소가 바뀐다', async ({ page }) => {
  await expect(page.locator('#notice-items li')).toHaveCount(5);
  const before = await page.locator('#notice-more').getAttribute('href');
  await page.getByRole('tab', { name: '장학' }).click();
  await expect(page.getByRole('tab', { name: '장학' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('#notice-items')).toContainText('국가장학금');
  expect(await page.locator('#notice-more').getAttribute('href')).not.toBe(before);
});

test('고른 공지 탭만 분류마다 다른 바탕색이 있고, 누르기 충분히 크다', async ({ page }) => {
  const background = (tab) => tab.evaluate((el) => getComputedStyle(el).backgroundColor);
  const seen = new Set();
  for (const name of ['학사', '장학', '일반', '채용']) {
    const tab = page.getByRole('tab', { name });
    if (name !== '학사') expect(await background(tab)).toBe('rgba(0, 0, 0, 0)');
    await tab.click();
    seen.add(await background(tab));
    expect((await tab.boundingBox()).height).toBeGreaterThanOrEqual(44);
  }
  expect(seen.size).toBe(4);
  expect(seen).not.toContain('rgba(0, 0, 0, 0)');
});

test('긴 공지 제목은 두 줄에서 잘리고 날짜를 밀어내지 않는다', async ({ page }) => {
  const row = page.locator('#notice-items li').first();
  await row.locator('.list-title').evaluate((el) => { el.textContent = '아주 긴 공지 제목이에요 '.repeat(30); });
  await row.scrollIntoViewIfNeeded();
  const title = await row.locator('.list-title').boundingBox();
  const date = await row.locator('.list-date').boundingBox();
  expect(title.height).toBeCloseTo(45, 0); // 15px × 1.5 × 두 줄
  expect(date.x - (title.x + title.width)).toBeGreaterThanOrEqual(16);
  await expect(row.locator('.list-date')).toBeInViewport({ ratio: 1 });
});

test('어두운 화면과 퀘스트 닫기는 다시 열어도 그대로다', async ({ page }) => {
  await page.locator('#theme').click();
  await page.locator('#quest-close').click();
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('#quest')).toBeHidden();
});

test('메뉴는 네 개이고, 화면이 없는 메뉴는 준비 중이라고 알려 준다', async ({ page }) => {
  await expect(page.locator('.nav > *')).toHaveText(['홈', '지도', '챗봇', '프로필']);
  await page.getByRole('button', { name: '챗봇' }).click();
  await expect(page.getByRole('status')).toHaveText('챗봇은 준비 중이에요');
});

test('화면이 옆으로 넘치지 않는다', async ({ page }) => {
  for (const path of ['/', '/design-system/']) {
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), path).toBeLessThanOrEqual(0);
  }
});

test('한 가지를 못 읽어도 나머지 구역은 보인다', async ({ page }) => {
  await page.route('**/data/notices.json', (route) => route.abort());
  await page.reload();
  await expect(page.getByRole('status')).toHaveText('일부 내용을 불러오지 못했어요');
  await expect(page.locator('#categories li')).toHaveCount(15);
  await expect(page.locator('.dday-name')).toHaveCount(3);
});
