// 챗봇의 왼쪽 목록: 새 대화, 하나뿐인 에이전트, 지난 대화
import { t } from '../lib/i18n';
import { LineIcon, Svg } from '../components/icons';
import { AGENT, deleteChat } from '../lib/chat';
import type { Chat } from '../lib/chat';
import { currentAccount, hasServer } from '../lib/profile';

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

// 누티 로고: 웃는 사과. 옆의 선 아이콘과 굵기와 색이 같다
const NutiLogo = () => <Svg><path d="M12 7.5c-1.6-1.2-3.4-1.5-5-.7-2.4 1.2-3.3 3.8-2.8 6.9.5 3.4 2.7 6.8 5.1 6.8 1 0 1.7-.5 2.7-.5s1.7.5 2.7.5c2.4 0 4.6-3.4 5.1-6.8.5-3.1-.4-5.7-2.8-6.9-1.6-.8-3.4-.5-5 .7Z" /><path d="M12 7.5c0-2.2 1.2-3.8 3.4-4M9.3 12v1.2M14.7 12v1.2M10 16c1.2 1 2.8 1 4 0" /></Svg>;

// 대화의 지금 상태. 이미 본 대화에는 아무것도 붙지 않는다
function StatusDot({ chat, pending }: { chat?: Chat; pending?: number }) {
  const last = chat?.turns.at(-1);
  if (!last || (last.id !== pending && !chat!.unread)) return null;
  const answered = typeof last.answer === 'object' && 'status' in last.answer;
  const [name, text] = last.id === pending ? ['working', t('답을 쓰는 중')] : answered ? ['answered', t('새 답이 왔어요')] : ['failed', t('답하지 못했어요')];
  return <span className={`chat-dot ${name}`} role="img" aria-label={text} title={text} />;
}

// pending 은 지금 답을 기다리는 질문이다. news 는 누티가 새로 골랐는데 아직 안 본 공지의 개수다
export function ChatList({ chats, current, pending, news, onOpen }: { chats: Chat[]; current: string | null; pending?: number; news: number; onOpen: (id: string | null) => void }) {
  const past = chats.filter(({ id }) => id !== AGENT);
  return (
    <nav className="chat-list" aria-label={t('대화 목록')}>
      <button type="button" className="chat-new" onClick={() => onOpen(null)}><Svg><path d="M12 4.5H6.5A2.5 2.5 0 0 0 4 7v10.5A2.5 2.5 0 0 0 6.5 20H17a2.5 2.5 0 0 0 2.5-2.5V12" /><path d="m18 3.5 2.5 2.5-8.5 8.5-3.5 1 1-3.5z" /></Svg>{t('새 대화')}</button>
      <button type="button" className="chat-agent" aria-current={current === AGENT || undefined} onClick={() => onOpen(AGENT)}>
        <NutiLogo />{t('누티')}
        <StatusDot chat={chats.find(({ id }) => id === AGENT)} pending={pending} />
        {news > 0 && <span className="chat-news"><span aria-hidden="true">{news}</span><span className="sr-only">{t('새로 챙긴 공지 {}개', news)}</span></span>}
      </button>
      {(['오늘', '어제', '이전'] as const).map((name) => {
        const group = past.filter(({ at }) => groupName(at) === name);
        return group.length > 0 && (
          <section key={name}>
            <h2>{t(name)}</h2>
            <ul>
              {group.map((chat) => {
                const { id } = chat;
                const name = questionText(chat.turns[0].question);
                return (
                  <li key={id}>
                    <button type="button" className="chat-name" aria-current={id === current || undefined} onClick={() => onOpen(id)}>{name}</button>
                    <StatusDot chat={chat} pending={pending} />
                    <button type="button" className="icon-button" aria-label={t('{} 대화 지우기', name)} onClick={() => remove(id)}><LineIcon name="x" /></button>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
      <p className="chat-note">{hasServer && currentAccount() ? t('대화는 계정에 저장돼서 다른 기기에서도 보여요. 함께 쓰는 컴퓨터라면 로그아웃하고 나가요.') : t('대화는 이 기기에만 저장돼요. 함께 쓰는 컴퓨터라면 지우고 나가요.')}</p>
    </nav>
  );
}
