import { Link } from 'react-router';
import { toast } from '../lib/toast';
import { Svg } from './icons';

// undecided: 무엇을 넣을지 아직 정하지 않은 메뉴. 화면이 생기면 url 로 바꾼다.
const MENU = [
  { name: '홈', url: '/', icon: <path d="M3 11 12 3l9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" /> },
  { name: 'MOA', undecided: 'MOA는', icon: <><circle cx="9" cy="8" r="3.500" /><path d="M2.500 20c0-4 3-6 6.500-6s6.500 2 6.500 6M16 5a3.500 3.500 0 0 1 0 6.500M18 14.500c2.200.8 3.500 2.700 3.500 5.500" /></> },
  { name: '지도', undecided: '지도는', icon: <><path d="M12 21s7-6.500 7-11.500A7 7 0 0 0 5 9.500C5 14.500 12 21 12 21z" /><circle cx="12" cy="9.500" r="2.500" /></> },
  { name: '피드', undecided: '피드는', icon: <><rect x="3.500" y="4" width="17" height="16" rx="3" /><path d="m4 17 5-5 4 4 2.500-2.500L20 18" /><circle cx="15" cy="9" r="1.300" /></> },
  { name: '프로필', url: '/profile.html', icon: <><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4.500 3.500-7 8-7s8 2.500 8 7" /></> },
];

// current: 지금 있는 메뉴 이름. 분류·상세 화면은 홈 안쪽이라 홈을 켜 둔다.
export function Nav({ current }: { current: string }) {
  return (
    <nav className="nav" aria-label="주요 메뉴">
      {MENU.map(({ name, url, undecided, icon }) => url
        ? <Link key={name} to={url} aria-current={name === current || undefined}><Svg>{icon}</Svg>{name}</Link>
        : <button key={name} type="button" onClick={() => toast(`${undecided} 아직 미정이에요`)}><Svg>{icon}</Svg>{name}<small>미정</small></button>)}
    </nav>
  );
}
