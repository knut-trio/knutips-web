// 오늘의 추천: 묻지 않아도 마감이 가까운 공지와 오늘의 꿀팁을 보여 준다
import { t } from '../lib/i18n';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { Svg } from '../components/icons';
import { Outside } from '../components/Outside';
import { readPicks } from '../lib/chat';
import type { Source, Student } from '../lib/chat';
import { load } from '../lib/data';
import { asset, tipUrl } from '../lib/links';
import { readIds } from '../lib/profile';
import { deadlineText } from './SourceLink';

const DAY = 86_400_000;
// 이만큼 남았을 때부터 급하다고 표시한다
const SOON = 3;

const Arrow = () => <Svg><path d="m9 6 6 6-6 6" /></Svg>;

// 오늘부터 마감일까지 남은 날
function daysLeft(deadline: string) {
  const now = new Date();
  return Math.round((Date.parse(deadline) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / DAY);
}

// 서버는 마감일을 아는 공지만 준다
function NoticePick({ notice }: { notice: Source }) {
  const left = daysLeft(notice.deadline!);
  return (
    <Outside href={notice.url!}>
      <b className={left <= SOON ? 'left-days soon' : 'left-days'}>{left > 0 ? `D-${left}` : t('오늘')}</b>
      <span>{notice.title}<small>{[deadlineText(notice.deadline!), notice.targetUnknown && t('대상은 원문에서 확인해요')].filter(Boolean).join(' · ')}</small></span>
      <Arrow />
    </Outside>
  );
}

// 관심사의 분류를 하루씩 돌아가며 꿀팁 하나를 고른다. 같은 날에는 같은 꿀팁이 나온다.
async function tipOfToday(): Promise<Source[]> {
  const categories = await load('categories');
  const interests = readIds('interests') ?? [];
  const chosen = categories.filter(({ id }) => interests.includes(id));
  const from = chosen.length ? chosen : categories;
  const now = new Date();
  const day = Math.floor((now.getTime() - now.getTimezoneOffset() * 60_000) / DAY);
  const cards = from[day % from.length].topics.flatMap((topic) => topic.cards);
  const card = cards[Math.floor(day / from.length) % cards.length];
  return [{ type: 'TIP', id: card.image, title: card.title, url: null, deadline: null, targetUnknown: false }];
}

export function Picks({ student }: { student: Student | null }) {
  const [notices, setNotices] = useState<Source[]>([]);
  const [tips, setTips] = useState<Source[]>([]);

  useEffect(() => {
    let active = true;
    // 못 받은 것은 빼고 보여 준다
    readPicks(student).catch(() => []).then((next) => { if (active) setNotices(next); });
    return () => { active = false; };
  }, [student]);

  useEffect(() => {
    let active = true;
    tipOfToday().catch(() => []).then((next) => { if (active) setTips(next); });
    return () => { active = false; };
  }, []);

  if (!notices.length && !tips.length) return null;
  return (
    <section className="picks" aria-label={t('오늘의 추천')}>
      <h2>{notices.length ? t('곧 마감되는 공지 {}개를 챙겨 왔어요', notices.length) : t('오늘의 꿀팁을 챙겨 왔어요')}</h2>
      <ul>
        {notices.map((notice) => <li key={notice.id}><NoticePick notice={notice} /></li>)}
        {tips.map((tip) => (
          <li key={tip.id}>
            <Link to={tipUrl(tip.id)}>
              <img src={asset(`cards/${tip.id}.webp`)} alt="" width={360} height={420} />
              <span><small>{t('오늘의 꿀팁')}</small>{tip.title}</span>
              <Arrow />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
