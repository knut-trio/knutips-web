import { defineConfig, devices } from '@playwright/test';

// 내 컴퓨터에선 설치된 Chrome 을, GitHub 에선 Playwright 가 받은 Chromium 을 쓴다
const channel = process.env.CI ? undefined : 'chrome';

export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  use: { baseURL: 'http://localhost:5180', locale: 'ko-KR', timezoneId: 'Asia/Seoul', channel },
  projects: [
    { name: 'mobile', use: { ...devices['Pixel 7'], channel } },
    { name: 'desktop', use: { viewport: { width: 1440, height: 900 } } },
  ],
  // 배포할 때와 똑같이 빌드한 것을 시험한다
  webServer: { command: 'npm run build && npm run preview', url: 'http://localhost:5180/', reuseExistingServer: !process.env.CI },
});
