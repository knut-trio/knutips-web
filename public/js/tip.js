// 상세 화면: tip.html?id=카드 이름. 내용은 tips.json 에서 읽는다.
import { $, categoryUrl, el, lineIcon, load, renderNav, savedTips, setupBack, setupTheme, tipUrl, toast, toggleSaved } from './common.js';

const outside = (url, props, ...children) => el('a', { href: url, target: '_blank', rel: 'noopener', ...props }, ...children);

// 2026-10-06 → 2026년 10월 6일. 날짜 없이 달까지만 아는 것도 있다.
function dateText(date) {
  if (!date) return '적혀 있지 않아요';
  const [year, month, day] = date.split('-').map(Number);
  return `${year}년 ${month}월${day ? ` ${day}일` : ''}`;
}

function fact(iconName, name, value) {
  return el('div', { className: 'fact' }, lineIcon(iconName), el('dt', { textContent: name }), el('dd', {}, value));
}

function renderFacts(tip) {
  const facts = el('dl', { className: 'facts' });
  if (tip.place) facts.append(fact('map-pin', tip.map ? '위치' : '어디서', tip.place));
  if (tip.time) facts.append(fact('clock', '시간', tip.time));
  if (tip.contact) facts.append(fact('phone', '문의', el('a', { href: `tel:${tip.contact.tel}`, textContent: `${tip.contact.name} ${tip.contact.tel}` })));
  facts.append(fact('calendar-check', '확인한 날', dateText(tip.checked)));
  return facts;
}

const renderContent = ({ title, items }) => el('section', {},
  ...(title ? [el('h2', { textContent: title })] : []),
  el('ul', { className: 'tip-list' }, ...items.map((item) => el('li', { textContent: item }))));

const renderLinks = (title, links) => el('section', {},
  el('h2', { textContent: title }),
  el('ul', { className: 'link-list' }, ...links.map((link) => el('li', {}, link))));

function saveButton(id) {
  const button = el('button', { type: 'button', className: 'button' });
  const show = (saved) => {
    button.replaceChildren(lineIcon(saved ? 'bookmark-check' : 'bookmark'), saved ? '저장함' : '저장');
    button.setAttribute('aria-pressed', saved);
  };
  button.addEventListener('click', () => {
    const saved = toggleSaved(id);
    show(saved);
    toast(saved ? '저장했어요. 꿀팁 전체보기에서 볼 수 있어요' : '저장을 풀었어요');
  });
  show(savedTips().includes(id));
  return button;
}

function renderTip(id, tip, title, category, topic) {
  document.title = `${title} · KNUTIPS`;
  $('#back').href = categoryUrl(category.id);
  $('.crumb').append(el('a', { href: categoryUrl(category.id), textContent: category.name }), ...(topic.name ? [` › ${topic.name}`] : []));
  $('#tip-title').textContent = title;
  $('.tip-image').src = `assets/cards/${id}.webp`;

  const body = $('.tip-body');
  body.append(renderFacts(tip), ...tip.content.map(renderContent));
  if (tip.places) body.append(renderLinks('지도에서 보기', tip.places.map(({ name, map }) => outside(map, {}, lineIcon('map-pin'), name))));
  if (tip.caution) body.append(el('p', { className: 'caution' }, lineIcon('circle-alert'), el('span', { textContent: tip.caution })));
  if (tip.related) body.append(renderLinks('같이 보면 좋아요', tip.related.map(({ name, id: other }) => el('a', { href: tipUrl(other) }, lineIcon('lightbulb'), name))));
  if (tip.links) body.append(renderLinks('바로가기', tip.links.map(({ name, url }) => outside(url, {}, lineIcon('external-link'), name))));

  const actions = el('div', { className: 'actions' });
  if (tip.map) actions.append(outside(tip.map, { className: 'button primary' }, lineIcon('map-pin'), '지도에서 보기'));
  actions.append(saveButton(id));
  body.append(actions);
}

function renderMissing() {
  $('#back').href = 'category.html';
  $('#tip-title').textContent = '꿀팁을 찾지 못했어요';
  $('.tip-image').remove();
  $('.tip-body').append(el('a', { href: 'category.html', className: 'button primary', textContent: '꿀팁 전체보기' }));
}

renderNav('홈');
setupTheme();
setupBack();

try {
  const [categories, tips] = await Promise.all([load('categories'), load('tips')]);
  const id = new URLSearchParams(location.search).get('id');
  const category = categories.find((c) => c.topics.some((topic) => topic.cards.some((card) => card.image === id)));
  if (category) {
    const topic = category.topics.find((t) => t.cards.some((card) => card.image === id));
    renderTip(id, tips[id], topic.cards.find((card) => card.image === id).title, category, topic);
  } else renderMissing();
} catch (error) {
  console.error(error);
  toast('꿀팁을 불러오지 못했어요');
}
