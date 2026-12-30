// 챗봇의 답과 오늘의 추천에서 꿀팁이나 공지 원문으로 가는 링크
import { Link } from 'react-router';
import { Outside } from '../components/Outside';
import { LineIcon } from '../components/icons';
import type { Source } from '../lib/chat';
import { tipUrl } from '../lib/links';

function deadlineText(date: string) {
  const [year, month, day] = date.split('-').map(Number);
  return `${year}년 ${month}월 ${day}일 마감`;
}

export function SourceLink({ source }: { source: Source }) {
  const facts = [
    source.type === 'TIP' ? '꿀팁' : '학교 공지 원문',
    source.deadline && deadlineText(source.deadline),
    source.targetUnknown && '대상은 원문에서 확인해요',
  ].filter(Boolean).join(' · ');
  const text = <span>{source.title}<small>{facts}</small></span>;
  return source.url
    ? <Outside href={source.url}><LineIcon name="external-link" />{text}</Outside>
    : <Link to={tipUrl(source.id)}><LineIcon name="lightbulb" />{text}</Link>;
}
