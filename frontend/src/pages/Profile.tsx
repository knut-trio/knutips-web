import { Fragment, useEffect, useRef, useState } from 'react';
import { Link, useLoaderData } from 'react-router';
import { Icon, LineIcon } from '../components/icons';
import { PageBar } from '../components/PageBar';
import { load } from '../lib/data';
import type { Card } from '../lib/data';
import { clientId, loadGoogle, verifyAccount } from '../lib/google';
import { asset, tipUrl } from '../lib/links';
import { usePage } from '../lib/page';
import { currentAccount, setAccount } from '../lib/profile';
import type { Account } from '../lib/profile';
import { removeSaved, savedTips } from '../lib/saved';
import { toast } from '../lib/toast';
import { Interests } from './Interests';

export async function loadProfile() {
  const [categories, topics] = await Promise.all([load('categories'), load('interests')]);
  const cards = categories.flatMap((category) => category.topics).flatMap((topic) => topic.cards);
  return { cards, topics };
}

function GoogleLogin({ onLogin }: { onLogin: (account: Account) => void }) {
  const button = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!clientId || failed) return;
    const node = button.current!;
    let active = true;
    loadGoogle().then((google) => {
      if (!active) return;
      const nonce = crypto.randomUUID();
      google.initialize({
        client_id: clientId,
        nonce,
        callback: async ({ credential }) => {
          try {
            const account = await verifyAccount(credential, nonce);
            if (active) onLogin(account);
          } catch {
            if (active) toast('구글 계정을 확인하지 못했어요. 다시 로그인해 주세요');
          }
        },
      });
      google.renderButton(node, { type: 'standard', size: 'large', shape: 'pill', locale: 'ko' });
    }).catch(() => { if (active) setFailed(true); });
    return () => {
      active = false;
      node.replaceChildren();
    };
  }, [onLogin, failed]);

  if (!clientId) return <p className="login-note">구글 로그인은 준비 중이에요</p>;
  if (failed) return <button type="button" className="edit" onClick={() => setFailed(false)}>구글 로그인 다시 불러오기</button>;
  return <div className="google-login" ref={button} />;
}

function Bookmarks({ cards }: { cards: Card[] }) {
  const [ids, setIds] = useState(savedTips);
  const saved = ids.flatMap((id) => cards.find((card) => card.image === id) ?? []);

  function remove(id: string) {
    try {
      setIds(removeSaved(id));
      toast('찜을 해제했어요');
    } catch {
      toast('찜을 해제하지 못했어요. 다시 시도해 주세요');
    }
  }

  return (
    <section aria-labelledby="saved-title">
      <div className="profile-heading">
        <h2 id="saved-title">찜한 꿀팁 <span>{saved.length}</span></h2>
        <Link to="/category.html" className="edit">꿀팁 전체보기 ›</Link>
      </div>
      {saved.length ? (
        <ul className="bookmarks">
          {saved.map(({ image, title }) => (
            <li key={image}>
              <Link to={tipUrl(image)}>
                <img loading="lazy" src={asset(`cards/${image}.webp`)} alt="" width={56} height={56} />
                {title}
              </Link>
              <button type="button" className="icon-button" aria-label={`${title} 찜 해제`} onClick={() => remove(image)}>
                <LineIcon name="bookmark-check" />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <div className="empty-saved">
          <Icon name="category/all" />
          <div><strong>아직 찜한 꿀팁이 없어요</strong><p>꿀팁에서 ‘저장’을 누르면 여기에 모여요.</p></div>
        </div>
      )}
    </section>
  );
}

export function Profile() {
  usePage('profile', '내 프로필 · KNUTIPS');
  const { topics, cards } = useLoaderData<typeof loadProfile>();
  const [account, showAccount] = useState(currentAccount);

  function changeAccount(next: Account | null) {
    setAccount(next);
    showAccount(next);
    toast(next ? '로그인했어요' : '로그아웃했어요');
  }

  return (
    <>
      <PageBar back="/" current="프로필" />
      <main className="profile">
        <div className="account">
          {account?.picture
            ? <img src={account.picture} alt="" width={72} height={72} referrerPolicy="no-referrer" />
            : <Icon name="topic/freshman-first-month" />}
          <div>
            <h1>{account ? `${account.name}님의 프로필` : '내 프로필'}</h1>
            <p>{account ? '이 계정의 관심사와 찜은 이 브라우저에만 저장돼요.' : '로그인 없이도 이 브라우저에 관심사와 찜을 저장할 수 있어요.'}</p>
          </div>
          {account ? (
            <button type="button" className="edit" onClick={() => {
              window.google?.accounts.id.disableAutoSelect();
              changeAccount(null);
            }}>로그아웃</button>
          ) : <GoogleLogin onLogin={changeAccount} />}
        </div>
        <Fragment key={account?.sub ?? 'guest'}>
          <Interests topics={topics} />
          <Bookmarks cards={cards} />
        </Fragment>
      </main>
    </>
  );
}
