// 분류 화면: /category.html?id=대분류. id 가 없거나 모르는 값이면 대분류 목록을 보여 준다.
import { Link, useLoaderData, useSearchParams } from 'react-router';
import { PageBar } from '../components/PageBar';
import { TipCard } from '../components/TipCard';
import { Icon, LineIcon, Svg } from '../components/icons';
import { load } from '../lib/data';
import type { Category as CategoryData, Topic as TopicData } from '../lib/data';
import { useKept, useKeptScroll } from '../lib/kept';
import { categoryUrl } from '../lib/links';
import { usePage } from '../lib/page';
import { savedTips } from '../lib/saved';

export const loadCategory = () => load('categories');

const cardCount = (category: CategoryData) => category.topics.reduce((sum, topic) => sum + topic.cards.length, 0);

function Head({ title, icon, count }: { title: string; icon: string; count: string }) {
  usePage('category', `${title} · KNUTIPS`);
  return (
    <div className="category-head">
      <Icon name={icon} />
      <div>
        <h1>{title}</h1>
        <p className="category-count">{count}</p>
      </div>
    </div>
  );
}

function Topic({ topic }: { topic: TopicData }) {
  const [open, setOpen] = useKept(`${topic.name} 펼침`, false);
  const row = useKeptScroll(`${topic.name} 줄`);
  return (
    <section className="topic">
      {topic.name && (
        <div className="topic-head">
          <LineIcon name={topic.line!} />
          <div>
            <h2 className="topic-title">{topic.name}</h2>
            <p className="topic-count">{`꿀팁 ${topic.cards.length}개`}</p>
          </div>
          {/* 휴대폰 한 줄에 세 장까지 들어간다 */}
          {topic.cards.length > 3 && (
            <button type="button" className="expand" aria-label={`${topic.name} 전체 보기`} aria-expanded={open} onClick={() => setOpen(!open)}>
              {open ? '접기' : '전체 보기'}<Svg><path d="m9 5 7 7-7 7" /></Svg>
            </button>
          )}
        </div>
      )}
      <ul className={open ? 'card-row open' : 'card-row'} ref={row}>
        {topic.cards.map((card) => <TipCard key={card.image} {...card} />)}
      </ul>
    </section>
  );
}

function OneCategory({ category }: { category: CategoryData }) {
  const topicCount = category.topics.filter((topic) => topic.name).length;
  return (
    <>
      <Head title={category.name} icon={category.icon} count={`${topicCount ? `시리즈 ${topicCount}개 · ` : ''}꿀팁 ${cardCount(category)}개`} />
      {category.topics.map((topic) => <Topic key={topic.name} topic={topic} />)}
    </>
  );
}

function AllCategories({ categories }: { categories: CategoryData[] }) {
  const cards = categories.flatMap((category) => category.topics).flatMap((topic) => topic.cards);
  const saved = savedTips().flatMap((id) => cards.find((card) => card.image === id) ?? []);
  return (
    <>
      <Head title="꿀팁 전체보기" icon="category/all" count={`대분류 ${categories.length}개 · 꿀팁 ${cards.length}개`} />
      {saved.length > 0 && <Topic topic={{ name: '저장한 꿀팁', line: 'bookmark', cards: saved }} />}
      <ul className="all-categories">
        {categories.map((category) => (
          <li key={category.id}>
            <Link className="tile" to={categoryUrl(category.id)}>
              <Icon name={category.icon} />
              <span className="tile-label">{category.name}</span>
              <span className="tile-count">{`${cardCount(category)}개`}</span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}

export function Category() {
  const categories = useLoaderData<typeof loadCategory>();
  const id = useSearchParams()[0].get('id');
  const category = categories.find((item) => item.id === id);
  return (
    <>
      <PageBar back="/" />
      <main className="category">
        {category ? <OneCategory category={category} /> : <AllCategories categories={categories} />}
      </main>
    </>
  );
}
