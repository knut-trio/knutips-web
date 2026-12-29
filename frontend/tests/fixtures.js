import { expect, test as base } from '@playwright/test';

// 바깥 글꼴 서버가 느리면 테스트가 시간 초과로 실패한다. 테스트에서는 받지 않는다.
export const test = base.extend({
  page: async ({ page }, use) => {
    await page.route('https://cdn.jsdelivr.net/**', (route) => route.abort());
    await use(page);
  },
});
export { expect };
