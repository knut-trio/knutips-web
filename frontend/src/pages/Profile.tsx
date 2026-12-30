import { t } from '../lib/i18n';
import { LanguagePicker } from '../components/LanguagePicker';
import { useState } from 'react';
import { Link, useLoaderData, useNavigate } from 'react-router';
import { Icon, LineIcon } from '../components/icons';
import { PageBar } from '../components/PageBar';
import { load } from '../lib/data';
import type { Card, QuestStamp } from '../lib/data';
import { asset, tipUrl } from '../lib/links';
import { usePage } from '../lib/page';
import { currentAccount, readIds, setAccount } from '../lib/profile';
import { removeSaved, savedTips } from '../lib/saved';
import { toast } from '../lib/toast';
import { Interests } from './Interests';
import { questStatus } from '../lib/quest';

export async function loadProfile() {
  const [categories, topics, { stamps }] = await Promise.all([load('categories'), load('interests'), load('quest')]);
  const cards = categories.flatMap((category) => category.topics).flatMap((topic) => topic.cards);
  return { cards, topics, stamps };
}

function Bookmarks({ cards }: { cards: Card[] }) {
  const [ids, setIds] = useState(savedTips);
  const saved = ids.flatMap((id) => cards.find((card) => card.image === id) ?? []);

  function remove(id: string) {
    try {
      setIds(removeSaved(id));
      toast(t('찜을 해제했어요'));
    } catch {
      toast(t('찜을 해제하지 못했어요. 다시 시도해 주세요'));
    }
  }

  return (
    <section aria-labelledby="saved-title">
      <div className="profile-heading">
        <h2 id="saved-title">{t('찜한 꿀팁')} <span>{saved.length}</span></h2>
        <Link to="/category.html" className="edit">{t('꿀팁 전체보기 ›')}</Link>
      </div>
      {saved.length ? (
        <ul className="bookmarks">
          {saved.map(({ image, title }) => (
            <li key={image}>
              <Link to={tipUrl(image)}>
                <img loading="lazy" src={asset(`cards/${image}.webp`)} alt="" width={56} height={56} />
                {title}
              </Link>
              <button type="button" className="icon-button" aria-label={t('{} 찜 해제', title)} onClick={() => remove(image)}>
                <LineIcon name="bookmark-check" />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <div className="empty-saved">
          <Icon name="category/all" />
          <div><strong>{t('아직 찜한 꿀팁이 없어요')}</strong><p>{t('꿀팁에서 ‘저장’을 누르면 여기에 모여요.')}</p></div>
        </div>
      )}
    </section>
  );
}

// 홈의 퀘스트 카드를 닫은 사람도 여기로 들어간다
const QuestEntry = ({ stamps }: { stamps: QuestStamp[] }) => (
  <section aria-labelledby="quest-title">
    <div className="profile-heading">
      <h2 id="quest-title">{t('신입생 퀘스트')}</h2>
      <Link to="/quest.html" className="edit">{questStatus(stamps.map(({ id }) => id)).label} ›</Link>
    </div>
    <p>{t('스탬프를 모으면서 학교를 알아가요')}</p>
  </section>
);

export function Profile() {
  const { topics, cards, stamps } = useLoaderData<typeof loadProfile>();
  const account = currentAccount();
  const first = account && readIds('interests') === null;
  const navigate = useNavigate();
  usePage('profile', first ? t('관심사 선택 · KNUTIPS') : t('내 프로필 · KNUTIPS'));

  function showLogin() {
    if (account) window.google?.accounts.id.disableAutoSelect();
    setAccount(null);
    navigate('/profile.html', { replace: true });
  }

  if (first) return (
    <main className="profile first-interests">
      <header className="welcome-name">
        <img src={asset('nuti-map.webp')} alt="" width={104} height={104} />
        <strong>{t('{}님, 반가워요!', account.name)}</strong>
      </header>
      <Interests topics={topics} onDone={() => navigate('/', { replace: true })} />
    </main>
  );

  return (
    <>
      <PageBar back="/" current="프로필" />
      <main className="profile">
        <div className="account">
          {account?.picture
            ? <img src={account.picture} alt="" width={72} height={72} referrerPolicy="no-referrer" />
            : <Icon name="topic/freshman-first-month" />}
          <div>
            <h1>{account ? t('{}님의 프로필', account.name) : t('내 프로필')}</h1>
            <p>{account ? t('이 계정의 관심사와 찜은 이 브라우저에만 저장돼요.') : t('로그인 없이 찜한 꿀팁은 이 브라우저에만 저장돼요.')}</p>
          </div>
          <button type="button" className="edit" onClick={showLogin}>{account ? t('로그아웃') : t('로그인')}</button>
        </div>
        <section className="language-setting">
          <h2>{t('언어')}</h2>
          <LanguagePicker />
        </section>
        {account && <Interests topics={topics} />}
        <QuestEntry stamps={stamps} />
        <Bookmarks cards={cards} />
      </main>
    </>
  );
}
