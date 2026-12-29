// 홈 화면: data/ 의 JSON 을 읽어 구역마다 채운다.
const $ = (selector) => document.querySelector(selector);

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

const load = async (name) => {
  const response = await fetch(`data/${name}.json`);
  if (!response.ok) throw new Error(`${name}.json ${response.status}`);
  return response.json();
};

let toastTimer;
function toast(message) {
  const box = $('#toast');
  box.textContent = message;
  box.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => box.classList.remove('show'), 2200);
}
const soon = (name) => toast(`${name} 준비 중이에요`);

const icon = (name) => el('img', { src: `assets/icons/${name}.webp`, alt: '', width: 192, height: 192 });

const externalLink = (url, className) => el('a', { href: url, target: '_blank', rel: 'noopener', className });

// 오늘 0시부터 그날 0시까지 남은 날수
function daysUntil(date) {
  const [year, month, day] = date.split('-').map(Number);
  const now = new Date();
  return Math.round((Date.UTC(year, month - 1, day) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / 86400000);
}
const shortDate = (date) => date.slice(5).replace('-', '.');

function renderCategories(categories) {
  const tiles = [
    // 홈 타일 폭에 다 안 들어가는 이름만 짧게 쓴다
    ...categories.map((c) => ({ label: c.name === '학생 지원 프로그램' ? '학생 지원' : c.name, icon: c.icon })),
    { label: '전체보기', icon: 'category/all' },
  ];
  const half = Math.ceil(tiles.length / 2);
  const row = $('#categories');
  tiles.forEach((tile, i) => {
    const button = el('button', { type: 'button', className: 'tile', onclick: () => soon(`${tile.label} 화면은`) },
      icon(tile.icon), el('span', { className: 'tile-label', textContent: tile.label }));
    const item = el('li', {}, button);
    // 윗줄을 다 채운 뒤 아랫줄로 이어진다
    item.style.gridArea = `${i < half ? 1 : 2} / ${(i % half) + 1}`;
    row.append(item);
  });
  const thumb = $('#categories-bar i');
  row.addEventListener('scroll', () => {
    const progress = row.scrollLeft / (row.scrollWidth - row.clientWidth);
    thumb.style.transform = `translateX(${Math.min(1, Math.max(0, progress)) * 100}%)`;
  }, { passive: true });
}

function renderShortcuts(target, items) {
  $(target).append(...items.map(({ name, icon: iconName, url }) => {
    const tile = url
      ? externalLink(url, 'tile')
      : el('button', { type: 'button', className: 'tile', onclick: () => soon(`${name} 바로가기는`) });
    tile.append(el('span', { className: 'tile-circle' }, icon(iconName)), el('span', { className: 'tile-label', textContent: name }));
    return el('li', {}, tile);
  }));
}

function renderSchedule(events) {
  const upcoming = events.filter((e) => daysUntil(e.date) >= 0).slice(0, 3);
  if (!upcoming.length) { $('.schedule').hidden = true; return; }
  $('#dday').append(...upcoming.map((event) => {
    const left = daysUntil(event.date);
    const link = externalLink(event.source);
    link.append(
      el('span', { className: 'dday-name', textContent: event.name }),
      el('span', { className: 'dday-count', textContent: left ? `D-${left}` : 'D-Day' }),
      el('span', { className: 'dday-date', textContent: shortDate(event.date) }));
    return el('li', {}, link);
  }));
}

function renderBanners(banners) {
  const live = banners.filter((b) => !b.until || daysUntil(b.until) >= 0);
  $('#banners').append(...live.map((banner, i) => {
    const link = externalLink(banner.url);
    link.append(
      el('span', { className: 'banner-tag', textContent: `${banner.tag}  ${i + 1}/${live.length}` }),
      el('span', { className: 'banner-title', textContent: banner.title }));
    return el('li', {}, link);
  }));
  // PC 에서는 손으로 밀 수 없어 단추로 넘긴다. 마지막 다음은 처음이다.
  $('#banner-next').hidden = live.length < 2;
  $('#banner-next').addEventListener('click', () => {
    const track = $('#banners');
    const next = (Math.round(track.scrollLeft / track.clientWidth) + 1) % live.length;
    track.scrollTo({ left: next * track.clientWidth });
  });
}

function renderNotices({ collectedOn, boards }) {
  const tabs = boards.map((board, i) => el('button', { type: 'button', className: 'tab', id: `tab-${i}`, textContent: board.name, onclick: () => select(i) }));
  tabs.forEach((tab) => { tab.setAttribute('role', 'tab'); tab.setAttribute('aria-controls', 'notice-list'); });

  function select(index) {
    tabs.forEach((tab, i) => { tab.setAttribute('aria-selected', i === index); tab.tabIndex = i === index ? 0 : -1; });
    $('#notice-list').setAttribute('aria-labelledby', `tab-${index}`);
    $('#notice-more').href = boards[index].url;
    $('#notice-items').replaceChildren(...boards[index].items.map((item) => {
      const link = externalLink(item.url);
      link.append(el('span', { className: 'list-title', textContent: item.title }), el('span', { className: 'list-date', textContent: shortDate(item.date) }));
      return el('li', {}, link);
    }));
  }

  const [, month, day] = collectedOn.split('-').map(Number);
  $('#notice-note').textContent = `${month}월 ${day}일에 모은 공지예요. 새 공지는 더보기에서 볼 수 있어요.`;
  $('#notice-tabs').append(...tabs);
  $('#notice-tabs').addEventListener('keydown', (event) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    const next = (tabs.indexOf(document.activeElement) + step + tabs.length) % tabs.length;
    select(next);
    tabs[next].focus();
  });
  select(0);
}

function setTheme(theme) {
  document.documentElement.dataset.theme = theme;
  $('#theme').setAttribute('aria-pressed', theme === 'dark');
  $('meta[name="theme-color"]').content = theme === 'dark' ? '#5c1b25' : '#7a2430';
}

setTheme(localStorage.getItem('theme') === 'dark' ? 'dark' : 'light');
$('#theme').addEventListener('click', () => {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  localStorage.setItem('theme', next);
  setTheme(next);
});

$('#search').addEventListener('submit', (event) => { event.preventDefault(); soon('검색은'); });
document.querySelectorAll('[data-soon]').forEach((button) => button.addEventListener('click', () => soon(button.dataset.soon)));
$('#shortcuts-more').addEventListener('click', () => soon('바로가기 전체보기는'));

$('#quest').hidden = localStorage.getItem('questClosed') === '1';
$('#quest-close').addEventListener('click', () => { localStorage.setItem('questClosed', '1'); $('#quest').hidden = true; });

// 한 파일을 못 읽어도 나머지 구역은 보이도록 따로 채운다
const fill = (name, render) => load(name).then(render).catch((error) => { console.error(error); toast('일부 내용을 불러오지 못했어요'); });
fill('banners', renderBanners);
fill('categories', renderCategories);
fill('shortcuts', ({ school, ask }) => { renderShortcuts('#shortcuts', school); renderShortcuts('#ask', ask); });
fill('schedule', renderSchedule);
fill('notices', renderNotices);
