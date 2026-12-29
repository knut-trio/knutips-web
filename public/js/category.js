// 분류 화면: category.html?id=대분류. id 가 없거나 모르는 값이면 대분류 목록을 보여 준다.
import { $, categoryUrl, el, icon, load, renderNav, setupTheme, toast } from './common.js';

const cardCount = (category) => category.topics.reduce((sum, topic) => sum + topic.cards.length, 0);

function renderHead(title, iconName, count) {
  document.title = `${title} · KNUTIPS`;
  $('#category-title').textContent = title;
  $('.category-count').textContent = count;
  $('.category-head').prepend(icon(iconName));
}

// 소분류 아이콘이 아직 없으면 대분류 아이콘을 쓴다
function renderTopic(topic, categoryIcon) {
  const row = el('ul', { className: 'card-row' }, ...topic.cards.map((title) =>
    el('li', { className: 'card' }, el('span', { className: 'card-image' }, icon(topic.icon ?? categoryIcon)), el('span', { className: 'card-title', textContent: title }))));
  const section = el('section', { className: 'section topic' });

  if (topic.name) {
    const head = el('div', { className: 'section-head' },
      el('div', {},
        el('h2', { className: 'section-title', textContent: topic.name }),
        el('p', { className: 'topic-question', textContent: topic.question })));
    // 휴대폰에서 한 줄에 다 안 보일 때만 펼치기 단추를 둔다
    if (topic.cards.length > 2) head.append(expandButton(topic, row));
    section.append(head);
  }
  section.append(row);
  return section;
}

function expandButton(topic, row) {
  const button = el('button', { type: 'button', className: 'more-link expand', textContent: '전체 보기 ›' });
  button.setAttribute('aria-label', `${topic.name} 전체 보기`);
  button.setAttribute('aria-expanded', 'false');
  button.addEventListener('click', () => {
    const open = row.classList.toggle('open');
    button.setAttribute('aria-expanded', open);
    button.textContent = open ? '접기' : '전체 보기 ›';
  });
  return button;
}

function renderCategory(category) {
  const topicCount = category.topics.filter((topic) => topic.name).length;
  renderHead(category.name, category.icon, `${topicCount ? `소분류 ${topicCount}개 · ` : ''}꿀팁 ${cardCount(category)}개`);
  $('#topics').append(...category.topics.map((topic) => renderTopic(topic, category.icon)));
}

function renderAll(categories) {
  const total = categories.reduce((sum, category) => sum + cardCount(category), 0);
  renderHead('꿀팁 전체보기', 'category/all', `대분류 ${categories.length}개 · 꿀팁 ${total}개`);
  const list = el('ul', { className: 'all-categories' }, ...categories.map((category) =>
    el('li', {}, el('a', { href: categoryUrl(category.id), className: 'tile' },
      icon(category.icon),
      el('span', { className: 'tile-label', textContent: category.name }),
      el('span', { className: 'tile-count', textContent: `${cardCount(category)}개` })))));
  $('#topics').append(el('section', { className: 'section' }, list));
}

renderNav('홈');
setupTheme();

// 앱 안에서 들어왔으면 보던 자리로, 링크로 바로 들어왔으면 홈으로 간다
$('#back').addEventListener('click', (event) => {
  if (!document.referrer.startsWith(location.origin)) return;
  event.preventDefault();
  history.back();
});

try {
  const categories = await load('categories');
  const category = categories.find((c) => c.id === new URLSearchParams(location.search).get('id'));
  if (category) renderCategory(category);
  else renderAll(categories);
} catch (error) {
  console.error(error);
  toast('꿀팁을 불러오지 못했어요');
}
