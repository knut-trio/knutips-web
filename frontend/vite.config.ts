import { copyFileSync } from 'node:fs';
import { join } from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// 화면 주소마다 index.html 을 복사해 둔다. 그래야 링크로 바로 들어와도 열린다. 새 화면을 만들면 여기에 주소를 더한다.
const pages = ['category.html', 'tip.html', 'map.html', 'bus.html', 'chat.html', 'profile.html', 'privacy.html', 'quest.html', 'quest-test.html', 'friend.html'];

// 챗봇은 백엔드에 묻는다. 백엔드를 켜는 법은 README 에 있다
const proxy = { '/api': 'http://localhost:8081' };

export default defineConfig({
  // GitHub Pages 는 /knutips-web/ 아래에서, 내 컴퓨터와 학교 서버는 맨 위 주소에서 열린다
  base: process.env.BASE_PATH ?? '/',
  server: { port: 5180, strictPort: true, proxy },
  preview: { port: 5180, strictPort: true, proxy },
  build: {
    rolldownOptions: { input: ['index.html', 'design-system/index.html'] },
  },
  plugins: [
    react(),
    {
      name: 'copy-index-for-pages',
      apply: 'build',
      writeBundle: ({ dir }) => pages.forEach((page) => copyFileSync(join(dir!, 'index.html'), join(dir!, page))),
    },
  ],
});
