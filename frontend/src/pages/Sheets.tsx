// 마을에서 열리는 상자: 보물상자(찜), 책상(내 정보), 우체통, 옷장, 설정
import { t } from '../lib/i18n';
import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { LanguagePicker } from '../components/LanguagePicker';
import { NicknameForm } from '../components/NicknameForm';
import { Outside } from '../components/Outside';
import { StudentInfo } from '../components/StudentInfo';
import { Icon, LineIcon } from '../components/icons';
import { readStudent } from '../lib/chat';
import type { Card, Interest } from '../lib/data';
import { shortDate } from '../lib/i18n';
import { useKept } from '../lib/kept';
import { asset, tipUrl } from '../lib/links';
import { loadSchoolMail, markRead } from '../lib/mail';
import type { Letter } from '../lib/mail';
import { currentAccount, hasServer, setAccount } from '../lib/profile';
import { removeSaved } from '../lib/saved';
import { toast } from '../lib/toast';
import { OUTFITS, outfitIds } from '../lib/village';
import type { OutfitId, Village } from '../lib/village';
import { FriendList, MyQr, useFriends } from './FriendTab';
import { Interests } from './Interests';

const accountNote = () => hasServer ? t('내 정보, 찜, 챗봇 대화, 마을은 계정에 저장돼서 다른 기기에서도 보여요.') : t('이 계정의 관심사와 찜은 이 브라우저에만 저장돼요.');

function Sheet({ title, count, close = t('닫기'), onClose, children }: { title: string; count?: number; close?: string; onClose: () => void; children: ReactNode }) {
  const box = useRef<HTMLElement>(null);
  // 열면 상자로, 닫으면 마을로 키보드 자리를 옮긴다
  useEffect(() => {
    box.current!.focus({ preventScroll: true });
    return () => document.querySelector<HTMLElement>('.village-stage')?.focus({ preventScroll: true });
  }, []);
  return (
    <section className="sheet" ref={box} tabIndex={-1} aria-labelledby="sheet-title" onKeyDown={(event) => { if (event.key === 'Escape') onClose(); }}>
      <div className="sheet-head">
        <h2 id="sheet-title">{title}{count !== undefined && <span> {count}</span>}</h2>
        <button type="button" className="sheet-close" onClick={onClose}>{close}</button>
      </div>
      <div className="sheet-body">{children}</div>
    </section>
  );
}

export function Chest({ cards, ids, onChange, onClose }: { cards: Card[]; ids: string[]; onChange: (ids: string[]) => void; onClose: () => void }) {
  const saved = ids.flatMap((id) => cards.find((card) => card.image === id) ?? []);

  function remove(id: string) {
    try {
      onChange(removeSaved(id));
      toast(t('찜을 해제했어요'));
    } catch {
      toast(t('찜을 해제하지 못했어요. 다시 시도해 주세요'));
    }
  }

  return (
    <Sheet title={t('찜한 꿀팁')} count={saved.length} onClose={onClose}>
      {saved.length ? (
        <ul className="bookmarks">
          {saved.map(({ image, title }) => (
            <li key={image}>
              <Link className="card" to={tipUrl(image)}>
                <img className="card-image" loading="lazy" src={asset(`cards/${image}.webp`)} alt="" width={360} height={420} />
                <span className="card-title">{title}</span>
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
      <Link to="/category.html" className="edit">{t('꿀팁 전체보기 ›')}</Link>
    </Sheet>
  );
}

export function Desk({ topics, onLogin, onClose }: { topics: Interest[]; onLogin: () => void; onClose: () => void }) {
  const account = currentAccount();
  const [student, setStudent] = useState(readStudent);
  return (
    <Sheet title={t('내 정보')} onClose={onClose}>
      <div className="account">
        {account?.picture
          ? <img src={account.picture} alt="" width={60} height={60} referrerPolicy="no-referrer" />
          : <Icon name="topic/freshman-first-month" />}
        <div>
          <strong>{account ? account.name : t('로그인하고 내 마을을 만들어요')}</strong>
          <p>{account ? accountNote() : t('학교 정보와 관심사를 넣으면 누티가 맞는 공지를 골라 줘요.')}</p>
        </div>
      </div>
      {account ? (
        <>
          <section aria-labelledby="student-title">
            <h3 id="student-title">{t('내 학교 정보')}</h3>
            <p>{t('누티가 이 정보로 답하고 추천해요.')}</p>
            <StudentInfo student={student} onChange={setStudent} />
          </section>
          <Interests topics={topics} />
        </>
      ) : <button type="button" className="button primary" onClick={onLogin}>{t('로그인')}</button>}
    </Sheet>
  );
}

type MailProps = { important: Letter[]; read: string[]; onRead: (urls: string[]) => void; onLogin: () => void; onClose: () => void };

// 우체통: 공지와 친구. 친구는 서버가 있는 주소에서만 보인다
export function Mail({ onLogin, onClose, ...notices }: MailProps) {
  const [tab, setTab] = useKept<'notice' | 'friends'>('우체통 탭', useLocation().state?.friends ? 'friends' : 'notice');
  const [view, setView] = useState<'list' | 'qr' | 'name' | 'name-qr'>('list'); // name-qr: 별명을 정하고 QR 로 간다
  const navigate = useNavigate();
  const account = currentAccount();
  const loggedOut = () => {
    setAccount(null);
    toast(t('로그인이 끝났어요. 다시 로그인해 주세요'));
    navigate('/profile.html', { replace: true, state: { friends: true } });
  };
  const friends = useFriends(tab === 'friends' && account !== null && view === 'list', loggedOut);
  const { mine } = friends;

  if (view === 'qr' && mine?.nickname) return <Sheet key="qr" title={t('내 QR')} close={t('뒤로')} onClose={() => setView('list')}><MyQr nickname={mine.nickname} onLoggedOut={loggedOut} /></Sheet>;
  if (view !== 'list' && mine) return (
    <Sheet key="name" title={t('내 별명')} close={t('뒤로')} onClose={() => setView('list')}>
      <p>{t('구글 이름은 친구에게 보이지 않아요.')}</p>
      <NicknameForm nickname={mine.nickname} showDepartment={mine.showDepartment} onLoggedOut={loggedOut} onSaved={(nickname, showDepartment) => {
        friends.setMine({ ...mine, nickname, showDepartment });
        setView(view === 'name-qr' ? 'qr' : 'list');
      }} />
    </Sheet>
  );

  const tabs = [['notice', t('공지')], ['friends', t('친구')]] as const;
  return (
    <Sheet key="mail" title={t('우체통')} onClose={onClose}>
      {hasServer && (
        <div className="tabs" role="tablist" aria-label={t('우체통')}>
          {tabs.map(([id, name]) => <button key={id} type="button" className="tab" role="tab" id={`mail-${id}`} aria-selected={tab === id} aria-controls="mail-panel" onClick={() => setTab(id)}>{name}</button>)}
        </div>
      )}
      <div id="mail-panel" {...(hasServer && { role: 'tabpanel', 'aria-labelledby': `mail-${tab}` })}>
        {!hasServer || tab === 'notice' ? <Notices {...notices} />
          : account ? <FriendList {...friends} onReload={friends.reload} onQr={() => setView(mine?.nickname ? 'qr' : 'name-qr')} onName={() => setView('name')} onLoggedOut={loggedOut} />
          : <div className="friend-empty"><strong>{t('로그인하면 친구를 만들 수 있어요')}</strong><p>{t('옆자리 친구와 QR로 바로 친구가 돼요.')}</p><button type="button" className="button primary" onClick={onLogin}>{t('로그인')}</button></div>}
      </div>
    </Sheet>
  );
}

function Notices({ important, read, onRead }: Pick<MailProps, 'important' | 'read' | 'onRead'>) {
  const [school, setSchool] = useState<Letter[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    loadSchoolMail().then((letters) => { if (active) setSchool(letters); }, (error: unknown) => {
      console.error(error);
      if (active) setFailed(true);
    });
    return () => { active = false; };
  }, []);
  const unread = important.filter(({ url }) => !read.includes(url)).length;

  function open(url: string) {
    try {
      onRead(markRead(url));
    } catch (error) {
      console.error(error); // 저장하지 못해도 편지는 열린다. 다음에 다시 알린다
    }
  }

  return (
    <>
      {important.length > 0 && (
        <section aria-labelledby="important-title">
          <h3 id="important-title">{t('중요 공지')}</h3>
          <p>{unread ? t('눌러서 다 읽으면 우체통이 조용해져요.') : t('중요한 편지를 모두 읽었어요.')}</p>
          <ul className="letters">
            {important.map(({ url, title }) => (
              <li key={url}>
                <Outside href={url} className={read.includes(url) ? 'letter important' : 'letter important new'} onClick={() => open(url)}>
                  <span className="stamp">{t('중요')}</span>
                  <strong>{title}</strong>
                  <small>{read.includes(url) ? t('읽었어요') : t('안 읽었어요')}</small>
                </Outside>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section aria-labelledby="school-title">
        <h3 id="school-title">{t('학교 공지')}</h3>
        {failed && <p>{t('학교 공지를 불러오지 못했어요.')}</p>}
        <ul className="letters">
          {school?.filter(({ url }) => !important.some((letter) => letter.url === url)).map(({ url, title, board, date }) => (
            <li key={url}>
              <Outside href={url} className="letter">
                <span className="stamp">{board}</span>
                <strong>{title}</strong>
                <small>{shortDate(date!)}</small>
              </Outside>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

const SLOTS = [['top', '옷'], ['hat', '모자'], ['extra', '소품']] as const;

type WardrobeProps = {
  village: Village; picked: OutfitId | null; apple?: string; pictures: () => Record<OutfitId, string> | undefined;
  onChoose: (id: OutfitId) => void; onBuy: (id: OutfitId) => void; onClose: () => void;
};

export function Wardrobe({ village: { closet, wear }, picked, apple, pictures, onChoose, onBuy, onClose }: WardrobeProps) {
  const [shots, setShots] = useState<Record<OutfitId, string>>();
  // 옷 그림은 옷장이 먼저 열린 뒤에 찍는다
  useEffect(() => {
    const later = setTimeout(() => setShots(pictures()), 50);
    return () => clearTimeout(later);
  }, []);
  const price = (id: OutfitId) => <span className="price" aria-label={t('사과 {}개', OUTFITS[id].price)}>{apple && <img src={apple} alt="" width={18} height={18} />}{OUTFITS[id].price}</span>;

  return (
    <Sheet title={t('옷장')} onClose={onClose}>
      <p>{t('눌러서 입어 보고, 마음에 들면 사과로 사요. 산 옷은 언제든 갈아입을 수 있어요.')}</p>
      {SLOTS.map(([slot, name]) => (
        <section key={slot} aria-labelledby={`slot-${slot}`}>
          <h3 id={`slot-${slot}`}>{t(name)}</h3>
          <ul className="outfits">
            {outfitIds.filter((id) => OUTFITS[id].slot === slot).map((id) => {
              const owned = closet.includes(id);
              const worn = wear[slot] === id;
              return (
                <li key={id}>
                  <button type="button" className="outfit" aria-pressed={picked === id || worn} onClick={() => onChoose(id)}>
                    {shots ? <img src={shots[id]} alt="" width={72} height={72} /> : <span className="outfit-blank" />}
                    <span>{t(OUTFITS[id].name)}</span>
                    {owned ? <small>{worn ? t('입는 중') : t('내 옷')}</small> : price(id)}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      {picked && (
        <div className="outfit-buy">
          <button type="button" className="button primary" onClick={() => onBuy(picked)}>{t('{} 사기', t(OUTFITS[picked].name))} {price(picked)}</button>
        </div>
      )}
    </Sheet>
  );
}

export function Settings({ onLogin, onLeave, onClose }: { onLogin: () => void; onLeave: () => void; onClose: () => void }) {
  const account = currentAccount();
  return (
    <Sheet title={t('설정')} onClose={onClose}>
      <section>
        <h3>{t('언어')}</h3>
        <LanguagePicker />
      </section>
      {/* 홈의 퀘스트 카드를 닫은 사람도 여기로 들어간다 */}
      <section>
        <h3>{t('신입생 퀘스트')}</h3>
        <p>{t('짧은 이야기를 고르고 나를 닮은 누티를 만나요')}</p>
        <Link className="button" to="/quest.html">{t('퀘스트 열기')}</Link>
      </section>
      <section>
        <h3>{t('계정')}</h3>
        <p>{account ? accountNote() : t('로그인 없이 찜한 꿀팁은 이 브라우저에만 저장돼요.')} {!(account && hasServer) && t('마을은 이 브라우저에만 저장돼요.')}</p>
        <button type="button" className="button" onClick={onLogin}>{account ? t('로그아웃') : t('로그인')}</button>
        {account && <button type="button" className="leave" onClick={onLeave}>{t('회원 탈퇴')}</button>}
      </section>
      <Link to="/privacy.html" className="edit">{t('개인정보 처리방침')}</Link>
    </Sheet>
  );
}
