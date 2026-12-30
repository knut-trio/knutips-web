// 상세 화면: /tip.html?id=카드 이름. 내용은 tips.json 에서 읽는다.
import { t, language } from '../lib/i18n';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { Link, useLoaderData, useSearchParams } from 'react-router';
import { Outside } from '../components/Outside';
import { PageBar } from '../components/PageBar';
import { LineIcon } from '../components/icons';
import { load } from '../lib/data';
import type { TipDetail } from '../lib/data';
import { asset, categoryUrl, tipUrl } from '../lib/links';
import { usePage } from '../lib/page';
import { savedTips, toggleSaved } from '../lib/saved';
import { toast } from '../lib/toast';

export async function loadTip() {
  const [categories, tips] = await Promise.all([load('categories'), load('tips')]);
  return { categories, tips };
}

// 2026-10-06 → 2026년 10월 6일. 날짜 없이 달까지만 아는 것도 있다.
function dateText(date?: string) {
  if (!date) return t('적혀 있지 않아요');
  const [year, month, day] = date.split('-').map(Number);
  if (language !== 'ko') return new Intl.DateTimeFormat(language, {
    year: 'numeric', month: 'long', day: day ? 'numeric' : undefined, timeZone: 'UTC',
  }).format(Date.UTC(year, month - 1, day || 1));
  return `${year}년 ${month}월${day ? ` ${day}일` : ''}`;
}

const Fact = ({ icon, name, children }: { icon: string; name: string; children: ReactNode }) => (
  <div className="fact"><LineIcon name={icon} /><dt>{name}</dt><dd>{children}</dd></div>
);

const Facts = ({ tip }: { tip: TipDetail }) => (
  <dl className="facts">
    {tip.place && <Fact icon="map-pin" name={tip.map ? t('위치') : t('어디서')}>{tip.place}</Fact>}
    {tip.time && <Fact icon="clock" name={t('시간')}>{tip.time}</Fact>}
    {tip.contact && <Fact icon="phone" name={t('문의')}><a href={`tel:${tip.contact.tel}`}>{`${tip.contact.name} ${tip.contact.tel}`}</a></Fact>}
    <Fact icon="calendar-check" name={t('확인한 날')}>{dateText(tip.checked)}</Fact>
  </dl>
);

const LinkList = ({ title, children }: { title: string; children: ReactNode }) => (
  <section><h2>{title}</h2><ul className="link-list">{children}</ul></section>
);

function SaveButton({ id }: { id: string }) {
  const [saved, setSaved] = useState(() => savedTips().includes(id));

  function toggle() {
    const next = toggleSaved(id);
    setSaved(next);
    toast(next ? t('저장했어요. 프로필과 꿀팁 전체보기에서 볼 수 있어요') : t('저장을 풀었어요'));
  }

  return (
    <button type="button" className="button" aria-pressed={saved} onClick={toggle}>
      <LineIcon name={saved ? 'bookmark-check' : 'bookmark'} />{saved ? t('저장함') : t('저장')}
    </button>
  );
}

function Body({ id, tip }: { id: string; tip: TipDetail }) {
  return (
    <div className="tip-body">
      <Facts tip={tip} />
      {tip.content.map(({ title, items }, index) => (
        <section key={index}>
          {title && <h2>{title}</h2>}
          <ul className="tip-list">{items.map((item) => <li key={item}>{item}</li>)}</ul>
        </section>
      ))}
      {tip.places && (
        <LinkList title={t('지도에서 보기')}>
          {tip.places.map(({ name, map }) => <li key={name}><Outside href={map}><LineIcon name="map-pin" />{name}</Outside></li>)}
        </LinkList>
      )}
      {tip.caution && <p className="caution"><LineIcon name="circle-alert" /><span>{tip.caution}</span></p>}
      {tip.related && (
        <LinkList title={t('같이 보면 좋아요')}>
          {tip.related.map(({ name, id: other }) => <li key={other}><Link to={tipUrl(other)}><LineIcon name="lightbulb" />{name}</Link></li>)}
        </LinkList>
      )}
      {tip.links && (
        <LinkList title={t('바로가기')}>
          {tip.links.map(({ name, url }) => <li key={url}><Outside href={url}><LineIcon name="external-link" />{name}</Outside></li>)}
        </LinkList>
      )}
      <div className="actions">
        {tip.map && <Outside href={tip.map} className="button primary"><LineIcon name="map-pin" />{t('지도에서 보기')}</Outside>}
        <SaveButton id={id} />
      </div>
    </div>
  );
}

function Missing() {
  usePage('tip', t('꿀팁 · KNUTIPS'));
  return (
    <>
      <PageBar back="/category.html" />
      <main className="tip">
        <div className="tip-head"><h1>{t('꿀팁을 찾지 못했어요')}</h1></div>
        <div className="tip-body"><Link className="button primary" to="/category.html">{t('꿀팁 전체보기')}</Link></div>
      </main>
    </>
  );
}

function Found({ id, tip, title, category, topicName }: { id: string; tip: TipDetail; title: string; category: { id: string; name: string }; topicName: string | null }) {
  usePage('tip', `${title} · KNUTIPS`);
  return (
    <>
      <PageBar back={categoryUrl(category.id)} />
      <main className="tip">
        <div className="tip-head">
          <p className="crumb"><Link to={categoryUrl(category.id)}>{category.name}</Link>{topicName && ` › ${topicName}`}</p>
          <h1>{title}</h1>
        </div>
        <img className="tip-image" src={asset(`cards/${id}.webp`)} alt="" width={360} height={420} />
        <Body id={id} tip={tip} />
      </main>
    </>
  );
}

export function Tip() {
  const { categories, tips } = useLoaderData<typeof loadTip>();
  const id = useSearchParams()[0].get('id');
  for (const category of categories) {
    for (const topic of category.topics) {
      const card = topic.cards.find((item) => item.image === id);
      if (card) return <Found id={card.image} tip={tips[card.image]} title={card.title} category={category} topicName={topic.name} />;
    }
  }
  return <Missing />;
}
