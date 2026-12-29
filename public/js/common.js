// 모든 화면이 함께 쓰는 것: 요소 만들기, 자료 읽기, 안내, 꿀팁 카드, 저장, 메뉴, 어두운 화면
export const $ = (selector) => document.querySelector(selector);

export function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

export const load = async (name) => {
  const response = await fetch(`data/${name}.json`);
  if (!response.ok) throw new Error(`${name}.json ${response.status}`);
  return response.json();
};

let toastTimer;
export function toast(message) {
  const box = $('#toast');
  box.textContent = message;
  box.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => box.classList.remove('show'), 2200);
}
export const soon = (name) => toast(`${name} 준비 중이에요`);

export const icon = (name) => el('img', { src: `assets/icons/${name}.webp`, alt: '', width: 192, height: 192 });

export const categoryUrl = (id) => `category.html?id=${id}`;
export const tipUrl = (id) => `tip.html?id=${id}`;

// 글자색을 따라가는 선 아이콘
export function lineIcon(name) {
  const node = el('span', { className: 'mask-icon' });
  node.style.maskImage = `url("assets/icons/line/${name}.svg")`;
  return node;
}

// 카드의 image 는 그림 파일 이름이자 상세 내용(tips.json)의 이름이다
export const card = ({ title, image }) => el('li', {}, el('a', { href: tipUrl(image), className: 'card' },
  el('img', { className: 'card-image', src: `assets/cards/${image}.webp`, alt: '', width: 360, height: 420, loading: 'lazy' }),
  el('span', { className: 'card-title', textContent: title })));

// 저장한 꿀팁은 이 기기에만 남는다. 최근에 저장한 것이 앞에 온다.
export const savedTips = () => JSON.parse(localStorage.getItem('savedTips') ?? '[]');
export function toggleSaved(id) {
  const saved = savedTips();
  const next = saved.includes(id) ? saved.filter((item) => item !== id) : [id, ...saved];
  localStorage.setItem('savedTips', JSON.stringify(next));
  return next.includes(id);
}

// 앱 안에서 들어왔으면 보던 자리로, 링크로 바로 들어왔으면 단추에 적힌 주소로 간다
export function setupBack() {
  $('#back').addEventListener('click', (event) => {
    if (!document.referrer.startsWith(location.origin)) return;
    event.preventDefault();
    history.back();
  });
}

// undecided: 무엇을 넣을지 아직 정하지 않은 메뉴. 화면이 생기면 url 로 바꾼다.
const NAV = [
  { name: '홈', url: './', path: '<path d="M3 11 12 3l9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>' },
  { name: 'MOA', undecided: 'MOA는', path: '<circle cx="9" cy="8" r="3.500"/><path d="M2.500 20c0-4 3-6 6.500-6s6.500 2 6.500 6M16 5a3.500 3.500 0 0 1 0 6.500M18 14.500c2.200.8 3.500 2.700 3.500 5.500"/>' },
  { name: '지도', undecided: '지도는', path: '<path d="M12 21s7-6.500 7-11.500A7 7 0 0 0 5 9.500C5 14.500 12 21 12 21z"/><circle cx="12" cy="9.500" r="2.500"/>' },
  { name: '피드', undecided: '피드는', path: '<rect x="3.500" y="4" width="17" height="16" rx="3"/><path d="m4 17 5-5 4 4 2.500-2.500L20 18"/><circle cx="15" cy="9" r="1.300"/>' },
  { name: '프로필', undecided: '프로필은', path: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.500 3.500-7 8-7s8 2.500 8 7"/>' },
];

// current: 지금 있는 메뉴 이름. 분류 화면은 홈 안쪽이라 홈을 켜 둔다.
export function renderNav(current) {
  $('.nav').append(...NAV.map((item) => {
    const node = item.url
      ? el('a', { href: item.url })
      : el('button', { type: 'button', onclick: () => toast(`${item.undecided} 아직 미정이에요`) });
    node.innerHTML = `<svg class="line-icon" viewBox="0 0 24 24" aria-hidden="true">${item.path}</svg>${item.name}${item.undecided ? '<small>미정</small>' : ''}`;
    if (item.name === current) node.setAttribute('aria-current', 'true');
    return node;
  }));
}

// 저장된 값은 화면이 번쩍이지 않게 각 HTML 의 head 에서 먼저 입힌다
export function setupTheme() {
  const root = document.documentElement;
  const button = $('#theme');
  const sync = () => {
    button.setAttribute('aria-pressed', root.dataset.theme === 'dark');
    $('meta[name="theme-color"]').content = getComputedStyle($('header')).backgroundColor;
  };
  button.addEventListener('click', () => {
    root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
    localStorage.setItem('theme', root.dataset.theme);
    sync();
  });
  sync();
}
