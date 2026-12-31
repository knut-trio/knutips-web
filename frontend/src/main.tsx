// 앱의 시작점: 어떤 주소에서 어떤 화면을 보여 줄지 정한다
import { Fragment, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Navigate, Outlet, ScrollRestoration, createBrowserRouter, useLocation } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { Toast } from './components/Toast';
import { BusPage, loadBus } from './pages/Bus';
import { Category, loadCategory } from './pages/Category';
import { Chat } from './pages/Chat';
import { Home, loadHome } from './pages/Home';
import { MapPage, loadMap } from './pages/Map';
import { LoadError } from './pages/LoadError';
import { Profile, loadProfile } from './pages/Profile';
import { Quest, loadQuest } from './pages/Quest';
import { QuestTest, loadQuestTest } from './pages/QuestTest';
import { Tip, loadTip } from './pages/Tip';
import { Welcome } from './pages/Welcome';
import { needsLogin } from './lib/profile';
import './styles/tokens.css';
import './styles/components.css';
import './map/map.css';
import './pages/home.css';
import './pages/map.css';
import './pages/bus.css';
import './pages/category.css';
import './pages/tip.css';
import './pages/chat.css';
import './pages/profile.css';
import './pages/village.css';
import './pages/welcome.css';
import './pages/quest.css';

function Layout() {
  const { key, pathname } = useLocation();
  const welcome = (pathname === '/' || pathname === '/profile.html') && needsLogin();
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
          { path: '*', element: <Navigate to="/" replace /> },
        ],
      },
    ],
  },
], { basename: import.meta.env.BASE_URL });

createRoot(document.getElementById('root')!).render(<StrictMode><RouterProvider router={router} /></StrictMode>);
