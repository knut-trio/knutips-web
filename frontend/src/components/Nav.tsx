import { t } from '../lib/i18n';
import { Link } from 'react-router';
import { chatReady } from '../lib/chat';
import { toast } from '../lib/toast';
import { Svg } from './icons';

// soon: 아직 화면이 없는 메뉴. 화면이 생기면 url 로 바꾼다.
const MENU = [
  { name: '홈', url: '/', icon: <path d="M3 11 12 3l9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" /> },
  { name: '지도', url: '/map.html', icon: <><path d="M12 21s7-6.500 7-11.500A7 7 0 0 0 5 9.500C5 14.500 12 21 12 21z" /><circle cx="12" cy="9.500" r="2.500" /></> },
  { name: '챗봇', url: chatReady ? '/chat.html' : undefined, soon: '챗봇은 준비 중이에요', icon: <><path d="M5 4h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-7l-5 4v-4H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z" /><path d="M8.5 10.5h.01M12 10.5h.01M15.5 10.5h.01" /></> },
  { name: '마을', url: '/village.html', icon: <><path d="M12 8c-2-1.700-7-1.500-7 4 0 4.500 3 8 5 8 .8 0 1.200-.4 2-.4s1.200.4 2 .4c2 0 5-3.500 5-8 0-5.500-5-5.700-7-4z" /><path d="M12 8c0-2 .8-3.700 2.500-4.500" /></> },
  { name: '프로필', url: '/profile.html', icon: <><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4.500 3.500-7 8-7s8 2.500 8 7" /></> },
] as const;

// current: 지금 있는 메뉴 이름. 분류·상세 화면은 홈 안쪽이라 홈을 켜 둔다.
export function Nav({ current }: { current: string }) {
  return (
    <nav className="nav" aria-label={t('주요 메뉴')}>
      {MENU.map(({ name, icon, ...item }) => item.url
        ? <Link key={name} to={item.url} aria-current={name === current || undefined}><Svg>{icon}</Svg>{t(name)}</Link>
        : <button key={name} type="button" onClick={() => toast(t(item.soon))}><Svg>{icon}</Svg>{t(name)}</button>)}
    </nav>
  );
}
