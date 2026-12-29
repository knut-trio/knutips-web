// 홈 화면: 구역마다 data/ 의 내용을 채운다
import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { Link, useLoaderData } from 'react-router';
import { Nav } from '../components/Nav';
import { Outside } from '../components/Outside';
import { ThemeButton } from '../components/ThemeButton';
import { Icon, Svg } from '../components/icons';
import { load } from '../lib/data';
import type { Banner, Category, Notices as NoticesData, ScheduleEvent, Shortcut } from '../lib/data';
import { useKept, useKeptScroll } from '../lib/kept';
import { asset, categoryUrl } from '../lib/links';
import { usePage } from '../lib/page';
import { readIds } from '../lib/profile';
import { soon, toast } from '../lib/toast';

// 한 파일을 못 읽어도 나머지 구역은 보이도록 못 읽은 것만 null 로 둔다
const orNull = <T,>(request: Promise<T>) => request.catch((error: unknown) => { console.error(error); return null; });

export async function loadHome() {
  const [banners, categories, shortcuts, schedule, notices] = await Promise.all([
    orNull(load('banners')), orNull(load('categories')), orNull(load('shortcuts')), orNull(load('schedule')), orNull(load('notices')),
  ]);
  return { banners, categories, shortcuts, schedule, notices };
}

// 오늘 0시부터 그날 0시까지 남은 날수
function daysUntil(date: string) {
  const [year, month, day] = date.split('-').map(Number);
  const now = new Date();
  return Math.round((Date.UTC(year, month - 1, day) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / 86400000);
}
const shortDate = (date: string) => date.slice(5).replace('-', '.');

function Search() {
  return (
    <form className="search" id="search" role="search" onSubmit={(event) => { event.preventDefault(); soon('검색은'); }}>
      <input type="search" name="q" placeholder="무엇이 궁금해요?" aria-label="꿀팁 검색" autoComplete="off" />
      <button type="submit" aria-label="검색"><Svg><circle cx="11" cy="11" r="7" /><path d="m16.500 16.500 4.500 4.500" /></Svg></button>
    </form>
  );
}

function Banners({ banners }: { banners: Banner[] }) {
  const track = useRef<HTMLUListElement>(null);
  const live = banners.filter((banner) => !banner.until || daysUntil(banner.until) >= 0);

  // PC 에서는 손으로 밀 수 없어 단추로 넘긴다. 마지막 다음은 처음이다.
  function next() {
    const { scrollLeft, clientWidth } = track.current!;
    track.current!.scrollTo({ left: ((Math.round(scrollLeft / clientWidth) + 1) % live.length) * clientWidth });
  }

  return (
    <section className="banner" aria-label="중요 공지">
      <ul className="banner-track" id="banners" ref={track}>
        {live.map((banner, index) => (
          <li key={banner.title}>
            <Outside href={banner.url}>
              <span className="banner-tag">{`${banner.tag} ${index + 1}/${live.length}`}</span>
              <span className="banner-title">{banner.title}</span>
            </Outside>
          </li>
        ))}
      </ul>
      <button type="button" className="banner-next" id="banner-next" hidden={live.length < 2} onClick={next}>다음 공지 ›</button>
      <img className="banner-nuti" src={asset('nuti-megaphone.webp')} alt="" width={400} height={392} />
    </section>
  );
}

function Categories({ categories }: { categories: Category[] }) {
  const row = useKeptScroll('대분류');
  const [progress, setProgress] = useState(0);
  const tiles = [
    // 홈 타일 폭에 다 안 들어가는 이름만 짧게 쓴다
    ...categories.map(({ id, name, icon }) => ({ label: name === '학생 지원 프로그램' ? '학생 지원' : name, icon, url: categoryUrl(id) })),
    { label: '전체보기', icon: 'category/all', url: '/category.html' },
  ];
  const half = Math.ceil(tiles.length / 2);

  return (
    <section className="section tips" aria-label="꿀팁 분류">
      <ul className="tile-row two-rows" id="categories" ref={row} onScroll={({ currentTarget: node }) => {
        setProgress(Math.min(1, Math.max(0, node.scrollLeft / (node.scrollWidth - node.clientWidth))));
      }}>
        {tiles.map((tile, index) => (
          // 윗줄을 다 채운 뒤 아랫줄로 이어진다
          <li key={tile.url} style={{ gridArea: `${index < half ? 1 : 2} / ${(index % half) + 1}` }}>
            <Link className="tile" to={tile.url}><Icon name={tile.icon} /><span className="tile-label">{tile.label}</span></Link>
          </li>
        ))}
      </ul>
      <div className="scroll-bar" aria-hidden="true"><i style={{ transform: `translateX(${progress * 100}%)` }} /></div>
      <Link className="all-tips" to="/category.html"><b>꿀팁</b> 전체보기 ›</Link>
    </section>
  );
}

function ShortcutRow({ id, items }: { id: string; items: Shortcut[] }) {
  return (
    <ul className="tile-row" id={id} ref={useKeptScroll(id)}>
      {items.map(({ name, icon, url }) => {
        const inside = <><span className="tile-circle"><Icon name={icon} /></span><span className="tile-label">{name}</span></>;
        return (
          <li key={name}>
            {url
              ? <Outside className="tile" href={url}>{inside}</Outside>
              : <button type="button" className="tile" onClick={() => soon(`${name} 바로가기는`)}>{inside}</button>}
          </li>
        );
      })}
    </ul>
  );
}

function Schedule({ events }: { events: ScheduleEvent[] }) {
  const upcoming = events.filter((event) => daysUntil(event.date) >= 0).slice(0, 3);
  if (!upcoming.length) return null;
  return (
    <section className="section schedule" aria-labelledby="schedule-title">
      <div className="section-head">
        <h2 className="section-title" id="schedule-title">다가오는 일정</h2>
        <Outside className="more-link" href="https://www.ut.ac.kr/prog/schedule/kor/sub05_01/1/scheduleList.do">학사일정 ›</Outside>
      </div>
      <ul className="dday">
        {upcoming.map((event) => (
          <li key={event.name}>
            <Outside href={event.source}>
              <span className="dday-name">{event.name}</span>
              <span className="dday-count">{daysUntil(event.date) ? `D-${daysUntil(event.date)}` : 'D-Day'}</span>
              <span className="dday-date">{shortDate(event.date)}</span>
            </Outside>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Notices({ collectedOn, boards }: NoticesData) {
  const [selected, select] = useKept('공지 탭', 0);
  const [, month, day] = collectedOn.split('-').map(Number);

  function moveTab(event: KeyboardEvent<HTMLDivElement>) {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    const next = (selected + step + boards.length) % boards.length;
    select(next);
    (event.currentTarget.children[next] as HTMLElement).focus();
  }

  return (
    <section className="section notices" aria-labelledby="notices-title">
      <div className="section-head">
        <h2 className="section-title" id="notices-title">학교 공지</h2>
        <Outside className="more-link" id="notice-more" href={boards[selected].url}>더보기 ›</Outside>
      </div>
      <div className="tabs" role="tablist" aria-label="공지 분류" onKeyDown={moveTab}>
        {boards.map((board, index) => (
          <button key={board.name} type="button" className="tab" id={`tab-${index}`} role="tab" aria-controls="notice-list"
            aria-selected={index === selected} tabIndex={index === selected ? 0 : -1} onClick={() => select(index)}>{board.name}</button>
        ))}
      </div>
      <div id="notice-list" role="tabpanel" aria-labelledby={`tab-${selected}`}>
        <ul className="list" id="notice-items">
          {boards[selected].items.map((item) => (
            <li key={item.url}>
              <Outside href={item.url}><span className="list-title">{item.title}</span><span className="list-date">{shortDate(item.date)}</span></Outside>
            </li>
          ))}
        </ul>
      </div>
      <p className="note">{`${month}월 ${day}일에 모은 공지예요. 새 공지는 더보기에서 볼 수 있어요.`}</p>
    </section>
  );
}

function Quest() {
  const [closed, setClosed] = useState(() => localStorage.getItem('questClosed') === '1');
  return (
    <aside className="quest" id="quest" aria-label="신입생 퀘스트" hidden={closed}>
      <button type="button" className="quest-start" onClick={() => soon('신입생 퀘스트는')}>
        <Icon name="topic/freshman-first-month" />신입생 퀘스트 <span>시작하기 ›</span>
      </button>
      <button type="button" className="quest-close" id="quest-close" aria-label="퀘스트 줄 닫기" onClick={() => {
        localStorage.setItem('questClosed', '1');
        setClosed(true);
      }}><Svg><path d="M5 5l14 14M19 5 5 19" /></Svg></button>
    </aside>
  );
}

export function Home() {
  const { banners, categories, shortcuts, schedule, notices } = useLoaderData<typeof loadHome>();
  const allLoaded = banners && categories && shortcuts && schedule && notices;
  usePage('home', 'KNUTIPS · 교통대 꿀팁');
  useEffect(() => { if (!allLoaded) toast('일부 내용을 불러오지 못했어요'); }, [allLoaded]);

  return (
    <>
      <header className="hero">
        <div className="hero-inner">
          <div className="topbar">
            <h1 className="logo" aria-label="KNUTIPS"><b>K</b>NUTIPS</h1>
            <div className="topbar-actions">
              {readIds('interests') === null && <Link className="pick-interests" to="/profile.html">관심사 고르기</Link>}
              <button type="button" className="icon-button" aria-label="언어 바꾸기, 지금 한국어" onClick={() => soon('영어 화면은')}>KO</button>
              <ThemeButton />
            </div>
          </div>
          <Nav current="홈" />
          <Search />
          <Banners banners={banners ?? []} />
        </div>
      </header>

      <main className="content">
        <Categories categories={categories ?? []} />
        {shortcuts && (
          <section className="section shortcuts" aria-labelledby="shortcuts-title">
            <div className="section-head">
              <h2 className="section-title" id="shortcuts-title">학교 바로가기</h2>
              <button type="button" className="more-link" onClick={() => soon('바로가기 전체보기는')}>전체보기 ›</button>
            </div>
            <ShortcutRow id="shortcuts" items={shortcuts.school} />
          </section>
        )}
        {schedule && <Schedule events={schedule} />}
        {notices && <Notices {...notices} />}
        {shortcuts && (
          <section className="section ask" aria-labelledby="ask-title">
            <div className="section-head"><h2 className="section-title" id="ask-title">학교에 물어보기</h2></div>
            <ShortcutRow id="ask" items={shortcuts.ask} />
          </section>
        )}
      </main>

      <footer className="footer">학생들이 만든 비공식 앱이에요</footer>
      <Quest />
    </>
  );
}
