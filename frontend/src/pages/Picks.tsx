// 오늘의 추천: 묻지 않아도 마감이 가까운 공지와 오늘의 꿀팁을 보여 준다
import { t } from '../lib/i18n';
import { useEffect, useState } from 'react';
import { readPicks } from '../lib/chat';
import type { Source, Student } from '../lib/chat';
import { load } from '../lib/data';
import { readIds } from '../lib/profile';
import { SourceLink } from './SourceLink';

const DAY = 86_400_000;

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

  const picks = [...notices, ...tips];
  if (!picks.length) return null;
  return (
    <section aria-labelledby="picks-title">
      <h2 id="picks-title">{t('오늘의 추천')}</h2>
      <ul className="link-list">
        {picks.map((source) => <li key={source.type + source.id}><SourceLink source={source} /></li>)}
      </ul>
    </section>
  );
}
