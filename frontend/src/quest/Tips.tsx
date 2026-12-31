// 관련 꿀팁: 눌러서 보거나 바로 저장한다. 이야기와 미니 게임이 함께 쓴다.
import { t } from '../lib/i18n';
import { useState } from 'react';
import { Link } from 'react-router';
import { LineIcon } from '../components/icons';
import type { Card } from '../lib/data';
import { asset, tipUrl } from '../lib/links';
import { savedTips, toggleSaved } from '../lib/saved';
import { toast } from '../lib/toast';

function SaveTip({ card: { image, title } }: { card: Card }) {
  const [saved, setSaved] = useState(() => savedTips().includes(image));
  return (
    <button type="button" className="icon-button" aria-pressed={saved} aria-label={t('{} 저장', title)} onClick={() => {
      const next = toggleSaved(image);
      setSaved(next);
      toast(next ? t('저장했어요. 프로필과 꿀팁 전체보기에서 볼 수 있어요') : t('저장을 풀었어요'));
    }}><LineIcon name={saved ? 'bookmark-check' : 'bookmark'} /></button>
  );
}

export const Tips = ({ ids, cards }: { ids: string[]; cards: Card[] }) => (
  <ul className="game-tips">
    {ids.flatMap((id) => cards.find((card) => card.image === id) ?? []).map((card) => (
      <li key={card.image}>
        <Link to={tipUrl(card.image)}><img src={asset(`cards/${card.image}.webp`)} alt="" width={48} height={48} />{card.title}</Link>
        <SaveTip card={card} />
      </li>
    ))}
  </ul>
);
