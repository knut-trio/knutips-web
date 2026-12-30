import { t } from '../lib/i18n';
import { Link, useLocation, useNavigate } from 'react-router';
import { Logo } from './Logo';
import { Nav } from './Nav';
import { ThemeButton } from './ThemeButton';
import { Svg } from './icons';

// 안쪽 화면의 상단 바. back: 링크로 바로 들어온 사람이 뒤로를 눌렀을 때 갈 주소
export function PageBar({ back, current = '홈' }: { back: string; current?: string }) {
  const navigate = useNavigate();
  const openedByLink = useLocation().key === 'default';
  return (
    <header className="page-bar">
      <div className="page-bar-inner">
        <Link className="icon-button" to={back} aria-label={t('뒤로')} onClick={(event) => {
          if (openedByLink) return;
          event.preventDefault();
          navigate(-1);
        }}><Svg><path d="M15 4 7 12l8 8" /></Svg></Link>
        <Link className="logo" to="/" aria-label={t('KNUTIPS 홈')}><Logo color="burgundy" /></Link>
        <Nav current={current} />
        <ThemeButton />
      </div>
    </header>
  );
}
