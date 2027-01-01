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
  await expect(page.locator('#shortcuts li')).toHaveCount(10);
  await expect(page.locator('#ask li')).toHaveCount(5);
  await expect.poll(() => page.locator('img').evaluateAll((all) => all.filter((img) => !img.complete || !img.naturalWidth).map((img) => img.src))).toEqual([]);
});

test('다가오는 일정은 가까운 순서로 세 개, 남은 날수를 센다', async ({ page }) => {
  await expect(page.locator('.dday-name')).toHaveText(['국가장학금 마감', '수강신청', '등록 시작']);
  await expect(page.locator('.dday-count')).toHaveText(['D-9', 'D-27', 'D-55']);
});

test('서버가 모은 학사일정이 앱에 든 학사일정을 대신하고, 이어지는 동안에는 진행 중이라고 보여 준다', async ({ page }) => {
  const events = [
    ['기말고사기간', '2026-12-28', '2026-12-30'], ['성적입력기간', '2026-12-28', '2027-01-05'], ['신정', '2027-01-01', '2027-01-01'],
    ['2026학년도 학위수여식(전기)', '2027-01-20', '2027-01-20'], ['수업일수 1/4', '2027-01-21', '2027-01-21'], ['제1학기 개강일(학기개시일)', '2027-03-03', '2027-03-03'],
  ].map(([name, startsOn, endsOn]) => ({ name, startsOn, endsOn }));
  await page.route('**/api/schedule', (route) => route.fulfill({ json: events }));
  await page.reload();
  // 학사일정에 없는 국가장학금 마감과 수강신청은 앱의 것을 그대로 쓴다
  await expect(page.locator('.dday-name')).toHaveText(['기말고사', '국가장학금 마감', '학위수여식']);
  await expect(page.locator('.dday-count')).toHaveText(['진행 중', 'D-9', 'D-22']);
  await expect(page.locator('.dday-date').first()).toHaveText('~ 12.30');

  await page.clock.setFixedTime(new Date('2027-01-21T10:00:00+09:00'));
  await page.reload();
  await expect(page.locator('.dday-name')).toHaveText(['수강신청', '개강']);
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

test('서버가 모은 새 공지를 합쳐 최근 5개를 보여 준다', async ({ page }) => {
  const known = 'https://www.ut.ac.kr/cop/bbs/BBSMSTR_000000000055/selectBoardArticle.do?nttId=1126885';
  await page.route('**/api/notices?board=*', (route) => route.fulfill({ json: route.request().url().endsWith('ACADEMIC') ? [
    { title: '고래 학사 안내', postedOn: '2099-01-04', url: 'https://www.ut.ac.kr/1' },
    { title: '서버에도 있는 공지', postedOn: '2026-12-21', url: known },
  ] : [] }));
  await page.goto('/');
  const items = page.locator('#notice-items li');
  await expect(items).toHaveCount(5);
  await expect(items.first()).toContainText('고래 학사 안내');
  await expect(page.locator(`#notice-items a[href="${known}"]`)).toHaveCount(1);
  await expect(page.locator('#notice-items')).not.toContainText('서버에도 있는 공지');
  await expect(page.locator('.notices .note')).toContainText('학교 홈페이지에서 모은 공지예요.');
  // 서버에 없는 게시판은 앱에 든 공지를 모은 날과 함께 보여 준다
  await page.getByRole('tab', { name: '장학' }).click();
  await expect(items).toHaveCount(5);
  await expect(page.locator('.notices .note')).toContainText('에 모은 공지예요.');
});

test('서버가 모은 행사와 기숙사 공지는 탭이 따로 생긴다', async ({ page }) => {
  await expect(page.getByRole('tab', { name: '기숙사' })).toHaveCount(0);
  await page.route('**/api/notices?board=*', (route) => route.fulfill({ json: /EVENT|DORMITORY/.test(route.request().url())
    ? Array.from({ length: 7 }, (_, i) => ({ title: `고래 안내 ${i}`, postedOn: '2099-01-04', url: `https://www.ut.ac.kr/${i}` })) : [] }));
  await page.goto('/');
  for (const name of ['행사', '기숙사']) {
    const tab = page.getByRole('tab', { name });
    await tab.click();
    await expect(tab).toBeInViewport({ ratio: 1 });
    await expect(page.locator('#notice-items li')).toHaveCount(5);
  }
  await expect(page.locator('#notice-more')).toHaveAttribute('href', /BBSMSTR_000000000141/);
});

test('공지 분류마다 고른 탭의 색이 모두 다르다', async ({ page }) => {
  await page.route('**/api/notices?board=*', (route) => route.fulfill({ json: [{ title: '고래 안내', postedOn: '2099-01-04', url: 'https://www.ut.ac.kr/1' }] }));
  await page.goto('/');
  await expect(page.getByRole('tab', { name: '기숙사' })).toBeVisible();
  const tabs = page.locator('.tab[data-board]');
  await expect(tabs).toHaveCount(6);
  for (const theme of ['light', 'dark']) {
    await page.evaluate((value) => { document.documentElement.dataset.theme = value; }, theme);
    for (const name of ['--tab-soft', '--tab-text']) {
      const colors = await tabs.evaluateAll((all, key) => all.map((tab) => getComputedStyle(tab).getPropertyValue(key)), name);
      expect(new Set(colors).size, `${theme} ${name} ${colors}`).toBe(6);
    }
  }
});

test('서버가 답하지 않아도 홈은 앱에 든 공지로 열린다', async ({ page }) => {
  await page.route('**/api/notices?board=*', () => { /* 답하지 않는다 */ });
  await page.goto('/');
  await expect(page.locator('#notice-items li')).toHaveCount(5);
});

test('홈으로 돌아오면 전에 본 공지로 바로 열고, 새로 받은 공지로 바꾼다', async ({ page }) => {
  const notice = (title) => [{ title, postedOn: '2099-01-04', url: 'https://www.ut.ac.kr/1' }];
  const answers = { json: notice('고래 첫 공지') };
  await page.route('**/api/notices?board=ACADEMIC', async (route) => { await answers.wait; await route.fulfill(answers); });
  const first = page.locator('#notice-items li').first();
  const visit = async () => {
    await page.locator('a.tile', { hasText: '교통' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('교통');
    await page.getByRole('link', { name: '뒤로' }).click();
  };
  await page.goto('/');
  await expect(first).toContainText('고래 첫 공지');

  let answer;
  answers.wait = new Promise((resolve) => { answer = resolve; });
  answers.json = notice('고래 새 공지');
  await visit();
  await expect(first).toContainText('고래 첫 공지', { timeout: 1000 }); // 서버는 아직 답하지 않았다
  answer();
  await expect(first).toContainText('고래 새 공지');

  // 서버가 잠깐 멈춰도 받아 둔 공지가 사라지지 않는다
  answers.status = 500;
  const failed = page.waitForResponse((response) => response.status() === 500);
  await visit();
  await failed;
  await page.waitForLoadState('networkidle');
  await expect(first).toContainText('고래 새 공지');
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

test('메뉴는 네 개이고 모두 화면으로 이어진다', async ({ page }) => {
  await expect(page.locator('.nav > *')).toHaveText(['홈', '지도', '챗봇', '프로필']);
  await expect(page.locator('.nav > a')).toHaveCount(4);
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
