import { t } from '../lib/i18n';
import { useState } from 'react';
import { syncThemeColor } from '../lib/page';
import { Svg } from './icons';

export function ThemeButton() {
  const root = document.documentElement;
  const [dark, setDark] = useState(root.dataset.theme === 'dark');

  function toggle() {
    root.dataset.theme = dark ? 'light' : 'dark';
    localStorage.setItem('theme', root.dataset.theme);
    setDark(!dark);
    syncThemeColor();
  }

  return (
    <button type="button" className="icon-button" id="theme" aria-label={t('어두운 화면')} aria-pressed={dark} onClick={toggle}>
      <Svg><path d="M20 14.5A8.500 8.500 0 0 1 9.500 4 8.500 8.500 0 1 0 20 14.500z" /></Svg>
    </button>
  );
}
