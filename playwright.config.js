const { defineConfig, devices } = require('@playwright/test');

// 내 컴퓨터에선 설치된 Chrome 을, GitHub 에선 Playwright 가 받은 Chromium 을 쓴다
const channel = process.env.CI ? undefined : 'chrome';

module.exports = defineConfig({
  testDir: './tests',
  fullyParallel: true,
  use: { baseURL: 'http://localhost:5180', locale: 'ko-KR', timezoneId: 'Asia/Seoul', channel },
  projects: [
    { name: 'mobile', use: { ...devices['Pixel 7'], channel } },
    { name: 'desktop', use: { viewport: { width: 1440, height: 900 } } },
  ],
  webServer: { command: 'npm start', url: 'http://localhost:5180/', reuseExistingServer: !process.env.CI },
});
