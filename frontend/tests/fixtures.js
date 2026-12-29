import { expect, test as base } from '@playwright/test';

// 바깥 글꼴 서버가 느리면 테스트가 시간 초과로 실패한다. 테스트에서는 받지 않는다.
export const test = base.extend({
  page: async ({ page }, use) => {
    await page.route('https://cdn.jsdelivr.net/**', (route) => route.abort());
    // 로그인 테스트에서만 별도 응답을 써요. 다른 테스트는 실제 Google 요청을 보내지 않아요.
    await page.route('https://accounts.google.com/**', (route) => route.abort());
    await use(page);
  },
});
export { expect };
