import { expect, test as base } from '@playwright/test';

const empty = { status: null, grade: null, department: null, entryYear: null };

// 가짜 회원 서버. members 를 함께 쓰는 두 page 는 같은 서버를 쓰는 두 기기다.
// 로그인하지 않고 프로필만 넣은 시험에는 서버에 닿지 못한 것처럼 답한다
export async function serveMembers(page, members = new Map()) {
  const device = { sub: null, down: false, members };
  await page.route(/\/api\/(login|me)(\/|$)/, async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.slice('/api'.length);
    const key = `${request.method()} ${path}`;
    if (device.down) return route.abort();
    if (key === 'POST /login') {
      device.sub = JSON.parse(Buffer.from(request.postDataJSON().credential.split('.')[1], 'base64url')).sub;
      if (!members.has(device.sub)) members.set(device.sub, { student: empty, interests: null, savedTips: [], data: {} });
      return route.fulfill({ json: members.get(device.sub) });
    }
    if (key === 'DELETE /login') {
      device.sub = null;
      return route.fulfill({ status: 204 });
    }
    if (!device.sub) return route.fulfill({ status: request.method() === 'GET' ? 503 : 204 });
    const me = members.get(device.sub);
    if (!me) return route.fulfill({ status: 401 });
    if (key === 'GET /me') return route.fulfill({ json: me });
    if (key === 'DELETE /me') members.delete(device.sub);
    if (key === 'PUT /me/student') me.student = { ...empty, ...request.postDataJSON() };
    if (key === 'PUT /me/interests') me.interests = request.postDataJSON();
    if (path.startsWith('/me/saved-tips/')) {
      const id = path.split('/').at(-1);
      me.savedTips = me.savedTips.filter((item) => item !== id);
      if (request.method() === 'PUT') me.savedTips.unshift(id);
    }
    if (path.startsWith('/me/data/')) {
      const name = path.split('/').at(-1);
      if (request.method() === 'PUT') me.data[name] = request.postDataJSON();
      else delete me.data[name];
    }
    return route.fulfill({ status: 204 });
  });
  return device;
}

export const test = base.extend({
  page: async ({ page }, use) => {
    // 바깥 글꼴 서버가 느리면 테스트가 시간 초과로 실패한다. 테스트에서는 받지 않는다.
    await page.route('https://cdn.jsdelivr.net/**', (route) => route.abort());
    // 로그인 테스트에서만 별도 응답을 써요. 다른 테스트는 실제 Google 요청을 보내지 않아요.
    await page.route('https://accounts.google.com/**', (route) => route.abort());
    await serveMembers(page);
    await use(page);
  },
});
export { expect };
