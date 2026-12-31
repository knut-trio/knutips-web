// 앱의 시작점: 어떤 주소에서 어떤 화면을 보여 줄지 정한다
import { Fragment, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Navigate, Outlet, ScrollRestoration, createBrowserRouter, useLocation } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { Toast } from './components/Toast';
import { BusPage, loadBus } from './pages/Bus';
import { Category, loadCategory } from './pages/Category';
import { Chat } from './pages/Chat';
import { FriendPage } from './pages/Friend';
import { Home, loadHome } from './pages/Home';
import { MapPage, loadMap } from './pages/Map';
import { LoadError } from './pages/LoadError';
import { Privacy } from './pages/Privacy';
import { Profile, loadProfile } from './pages/Profile';
import { Quest, loadQuest } from './pages/Quest';
import { QuestTest, loadQuestTest } from './pages/QuestTest';
import { Tip, loadTip } from './pages/Tip';
import { Welcome } from './pages/Welcome';
import { refresh } from './lib/member';
import { currentAccount, hasServer, needsLogin } from './lib/profile';
import './styles/tokens.css';
import './styles/components.css';
import './map/map.css';
import './pages/home.css';
import './pages/map.css';
import './pages/bus.css';
import './pages/category.css';
import './pages/tip.css';
import './pages/chat.css';
import './pages/privacy.css';
import './pages/profile.css';
import './pages/village.css';
import './pages/friend.css';
import './pages/welcome.css';
import './pages/quest.css';

function Layout() {
  const { key, pathname } = useLocation();
  const welcome = (pathname === '/' || pathname === '/profile.html') && needsLogin()
    || pathname === '/friend.html' && hasServer && !currentAccount(); // 친구는 둘러보기로 만들 수 없다
  return (
    <>
      <Toast />
      {/* 같은 화면에서 다른 내용으로 옮겨도 새로 그린다 */}
      <Fragment key={key}>{welcome ? <Welcome /> : <Outlet />}</Fragment>
      <ScrollRestoration />
    </>
  );
}

const router = createBrowserRouter([
  {
    Component: Layout,
    HydrateFallback: () => null,
    // 앱을 열 때 한 번, 다른 기기에서 바꾼 내 정보와 찜을 받는다
    loader: refresh,
    shouldRevalidate: () => false,
    children: [
      {
        ErrorBoundary: LoadError,
        children: [
          { path: '/', loader: () => needsLogin() ? null : loadHome(), Component: Home },
          { path: '/category.html', loader: loadCategory, Component: Category },
          { path: '/map.html', loader: loadMap, Component: MapPage },
          { path: '/bus.html', loader: loadBus, Component: BusPage },
          { path: '/chat.html', Component: Chat },
          { path: '/tip.html', loader: loadTip, Component: Tip },
          { path: '/quest.html', loader: loadQuest, Component: Quest },
          { path: '/quest-test.html', loader: loadQuestTest, Component: QuestTest },
          { path: '/profile.html', loader: () => needsLogin() ? null : loadProfile(), Component: Profile },
          { path: '/privacy.html', Component: Privacy },
          { path: '/friend.html', Component: FriendPage },
          { path: '*', element: <Navigate to="/" replace /> },
        ],
      },
    ],
  },
], { basename: import.meta.env.BASE_URL });

// 휴대폰에서 바꾸고 PC 로 돌아왔을 때처럼, 앱을 다시 볼 때도 받아서 달라졌으면 새로 그린다. 챗봇과 친구 추가는 쓰던 것이 지워지지 않게 둔다
document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState !== 'visible' || !await refresh()) return;
  const { pathname, search } = router.state.location;
  if (!['/chat.html', '/friend.html'].includes(pathname)) void router.navigate(pathname + search, { replace: true, preventScrollReset: true });
});

createRoot(document.getElementById('root')!).render(<StrictMode><RouterProvider router={router} /></StrictMode>);
