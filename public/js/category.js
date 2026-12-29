// 분류 화면: category.html?id=대분류. id 가 없거나 모르는 값이면 대분류 목록을 보여 준다.
import { $, categoryUrl, el, icon, load, renderNav, setupTheme, toast } from './common.js';

const cardCount = (category) => category.topics.reduce((sum, topic) => sum + topic.cards.length, 0);

function renderHead(title, iconName, count) {
  document.title = `${title} · KNUTIPS`;
  $('#category-title').textContent = title;
  $('.category-count').textContent = count;
  $('.category-head').prepend(icon(iconName));
}

const card = ({ title, image }) => el('li', { className: 'card' },
  el('img', { className: 'card-image', src: `assets/cards/${image}.webp`, alt: '', width: 360, height: 420, loading: 'lazy' }),
  el('span', { className: 'card-title', textContent: title }));

function lineIcon(name) {
  const node = el('span', { className: 'topic-icon' });
  node.style.maskImage = `url("assets/icons/line/${name}.svg")`;
  return node;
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
  $('#topics').append(list);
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
