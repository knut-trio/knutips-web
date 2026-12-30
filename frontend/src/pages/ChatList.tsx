// 챗봇의 왼쪽 목록: 새 대화, 하나뿐인 에이전트, 지난 대화
import { t } from '../lib/i18n';
import { LineIcon, Svg } from '../components/icons';
import { AGENT, deleteChat } from '../lib/chat';
import type { Chat } from '../lib/chat';
import { asset } from '../lib/links';

export const EXAMPLES = ['지금 신청할 수 있는 장학금 알려줘', '복수전공 언제까지 신청해?', '밤새 공부할 곳 있어?', '충주역까지 어떻게 가?'] as const;
// 에이전트에게 바로 물을 수 있는 질문
export const AGENT_ASKS = ['오늘 올라온 공지가 뭐야?', '지금 신청할 수 있는 장학금 알려줘', '최근 기숙사 공지 보여줘'] as const;

// 예시 질문은 고른 언어로 보여 준다
export function questionText(question: string) {
  const example = [...EXAMPLES, ...AGENT_ASKS].find((item) => item === question);
  return example ? t(example) : question;
}

function groupName(at: number) {
  const today = new Date().setHours(0, 0, 0, 0);
  if (at >= today) return '오늘';
  return at >= new Date(today).setDate(new Date(today).getDate() - 1) ? '어제' : '이전';
}

function remove(id: string) {
  if (confirm(t('이 대화를 지울까요?'))) deleteChat(id);
}

export function ChatList({ chats, current, onOpen }: { chats: Chat[]; current: string | null; onOpen: (id: string | null) => void }) {
  const past = chats.filter(({ id }) => id !== AGENT);
  return (
    <nav className="chat-list" aria-label={t('대화 목록')}>
      <button type="button" className="chat-new" onClick={() => onOpen(null)}><Svg><path d="M12 4.5H6.5A2.5 2.5 0 0 0 4 7v10.5A2.5 2.5 0 0 0 6.5 20H17a2.5 2.5 0 0 0 2.5-2.5V12" /><path d="m18 3.5 2.5 2.5-8.5 8.5-3.5 1 1-3.5z" /></Svg>{t('새 대화')}</button>
      <button type="button" className="chat-agent" aria-current={current === AGENT || undefined} onClick={() => onOpen(AGENT)}>
        <span className="nuti-face"><img src={asset('nuti-wave.webp')} alt="" /></span>
        <span>{t('누티 에이전트')}<small>{t('오늘 챙길 것을 먼저 알려 줘요')}</small></span>
      </button>
      {(['오늘', '어제', '이전'] as const).map((name) => {
        const group = past.filter(({ at }) => groupName(at) === name);
        return group.length > 0 && (
          <section key={name}>
            <h2>{t(name)}</h2>
            <ul>
              {group.map(({ id, turns }) => (
                <li key={id}>
                  <button type="button" className="chat-name" aria-current={id === current || undefined} onClick={() => onOpen(id)}>{questionText(turns[0].question)}</button>
                  <button type="button" className="icon-button" aria-label={t('{} 대화 지우기', questionText(turns[0].question))} onClick={() => remove(id)}><LineIcon name="x" /></button>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      <p className="chat-note">{t('대화는 이 기기에만 저장돼요. 함께 쓰는 컴퓨터라면 지우고 나가요.')}</p>
    </nav>
  );
}
