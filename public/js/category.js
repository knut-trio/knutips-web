// 분류 화면: category.html?id=대분류. id 가 없거나 모르는 값이면 대분류 목록을 보여 준다.
import { $, card, categoryUrl, el, icon, lineIcon, load, renderNav, savedTips, setupBack, setupTheme, toast } from './common.js';

const cardCount = (category) => category.topics.reduce((sum, topic) => sum + topic.cards.length, 0);

function renderHead(title, iconName, count) {
  document.title = `${title} · KNUTIPS`;
  $('#category-title').textContent = title;
  $('.category-count').textContent = count;
  $('.category-head').prepend(icon(iconName));
}

function renderTopic(topic) {
  const row = el('ul', { className: 'card-row' }, ...topic.cards.map(card));
  const section = el('section', { className: 'topic' });

  if (topic.name) {
    const head = el('div', { className: 'topic-head' },
      lineIcon(topic.line),
      el('div', {},
        el('h2', { className: 'topic-title', textContent: topic.name }),
        el('p', { className: 'topic-count', textContent: `꿀팁 ${topic.cards.length}개` })));
    // 휴대폰 한 줄에 세 장까지 들어간다
    if (topic.cards.length > 3) head.append(expandButton(topic, row));
    section.append(head);
  }
  section.append(row);
  return section;
}

function expandButton(topic, row) {
  const button = el('button', { type: 'button', className: 'expand' });
  const show = (open) => {
    row.classList.toggle('open', open);
    button.setAttribute('aria-expanded', open);
    button.innerHTML = `${open ? '접기' : '전체 보기'}<svg class="line-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg>`;
  };
  button.setAttribute('aria-label', `${topic.name} 전체 보기`);
  button.addEventListener('click', () => show(!row.classList.contains('open')));
  show(false);
  return button;
}

function renderCategory(category) {
  const topicCount = category.topics.filter((topic) => topic.name).length;
  renderHead(category.name, category.icon, `${topicCount ? `시리즈 ${topicCount}개 · ` : ''}꿀팁 ${cardCount(category)}개`);
  $('#topics').append(...category.topics.map(renderTopic));
}

function renderAll(categories) {
  const total = categories.reduce((sum, category) => sum + cardCount(category), 0);
  renderHead('꿀팁 전체보기', 'category/all', `대분류 ${categories.length}개 · 꿀팁 ${total}개`);
  const list = el('ul', { className: 'all-categories' }, ...categories.map((category) =>
    el('li', {}, el('a', { href: categoryUrl(category.id), className: 'tile' },
      icon(category.icon),
      el('span', { className: 'tile-label', textContent: category.name }),
      el('span', { className: 'tile-count', textContent: `${cardCount(category)}개` })))));
  const cards = categories.flatMap((category) => category.topics).flatMap((topic) => topic.cards);
  const saved = savedTips().map((id) => cards.find((item) => item.image === id)).filter(Boolean);
  if (saved.length) $('#topics').append(renderTopic({ name: '저장한 꿀팁', line: 'bookmark', cards: saved }));
  $('#topics').append(list);
  // 상세 화면에서 저장을 바꾸고 뒤로 오면 저장한 꿀팁을 다시 그린다
  window.addEventListener('pageshow', (event) => { if (event.persisted) location.reload(); });
}

renderNav('홈');
setupTheme();
setupBack();

try {
  const categories = await load('categories');
  const category = categories.find((c) => c.id === new URLSearchParams(location.search).get('id'));
  if (category) renderCategory(category);
  else renderAll(categories);
} catch (error) {
  console.error(error);
  toast('꿀팁을 불러오지 못했어요');
}
