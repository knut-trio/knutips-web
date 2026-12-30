// 챗봇 화면: 왼쪽은 대화 목록, 오른쪽은 대화창 하나. 답은 백엔드가 모아 둔 꿀팁과 학교 공지에서 찾아 만든다.
import { t, language } from '../lib/i18n';
import { useEffect, useRef, useState } from 'react';
import type { FormEvent, KeyboardEvent } from 'react';
import { PageBar } from '../components/PageBar';
import { LineIcon, Svg } from '../components/icons';
import { AGENT, MAX_QUESTION, ask, deleteChat, openChat, readDepartments, readStudent, useChats, writeStudent } from '../lib/chat';
import type { Answer, Blocked, Step, Student, Turn } from '../lib/chat';
import { asset } from '../lib/links';
import { usePage } from '../lib/page';
import { toast } from '../lib/toast';
import { AGENT_ASKS, ChatList, EXAMPLES, questionText } from './ChatList';
import { Picks } from './Picks';
import { SourceLink } from './SourceLink';

const STATUSES = { ENROLLED: '재학생', ON_LEAVE: '휴학생', RETURNING: '복학생', NEW: '신입생·편입생', GRADUATING: '졸업예정자' } as const;
const STEPS: [Step, '자료 찾기' | '답 쓰기' | '답 확인하기'][] = [['SEARCH', '자료 찾기'], ['WRITE', '답 쓰기'], ['CHECK', '답 확인하기']];

const SOURCE_TITLES = { ANSWERED: '참고한 자료', NOTICES: '학교 공지', LINKS_ONLY: '관련 있어 보이는 자료', NOT_FOUND: '관련 있어 보이는 자료', TALK: '관련 있어 보이는 자료' } as const;

// 이만큼 남았을 때부터 남은 횟수를 알려 준다
const FEW_LEFT = 5;

function describe({ status, grade, department }: Student) {
  return [status && Object.hasOwn(STATUSES, status) && t(STATUSES[status as keyof typeof STATUSES]), grade && t('{}학년', grade), department].filter(Boolean).join(' · ');
}

function StudentForm({ student, onDone }: { student: Student | null; onDone: (student: Student) => void }) {
  // 학과 이름이 학교 게시판과 같아야 학과 공지가 나온다. 목록을 못 받으면 직접 쓴다
  const [departments, setDepartments] = useState<string[]>([]);
  useEffect(() => {
    let active = true;
    readDepartments().catch(() => []).then((next) => { if (active) setDepartments(next); });
    return () => { active = false; };
  }, []);

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    onDone({
      status: String(form.get('status')) || undefined,
      grade: Number(form.get('grade')) || undefined,
      department: String(form.get('department')).trim() || undefined,
    });
  }

  return (
    <form className="student" onSubmit={save}>
      <h2>{t('나에게 맞는 공지만 볼까요?')}</h2>
      <p>{t('대상이 아닌 공지를 빼고 찾아요. 아는 것만 넣어도 돼요. 이 탭을 닫으면 지워져요.')}</p>
      <div className="fields">
        <label>{t('학생 상태')}
          <select name="status" defaultValue={student?.status ?? ''}>
            <option value="">{t('선택 안 함')}</option>
            {Object.entries(STATUSES).map(([value, name]) => <option key={value} value={value}>{t(name)}</option>)}
          </select>
        </label>
        <label>{t('학년')}
          <select name="grade" defaultValue={student?.grade ?? ''}>
            <option value="">{t('선택 안 함')}</option>
            {[1, 2, 3, 4].map((grade) => <option key={grade} value={grade}>{t('{}학년', grade)}</option>)}
          </select>
        </label>
        <label>{t('학과·학부')}
          <input name="department" defaultValue={student?.department} maxLength={30} placeholder={t('예: 컴퓨터공학과')} list="departments" autoComplete="off" />
          <datalist id="departments">{departments.map((name) => <option key={name} value={name} />)}</datalist>
        </label>
      </div>
      <div className="student-actions">
        <button type="button" className="button" onClick={() => onDone(student ?? {})}>{t('취소')}</button>
        <button type="submit" className="button primary">{language === 'ko' ? '저장' : t('정보 저장')}</button>
      </div>
    </form>
  );
}

function StudentInfo({ student, onChange }: { student: Student | null; onChange: (student: Student) => void }) {
  const [editing, setEditing] = useState(false);

  function done(next: Student) {
    writeStudent(next);
    onChange(next);
    setEditing(false);
  }

  if (editing) return <StudentForm student={student} onDone={done} />;
  const text = student && describe(student);
  return (
    <button type="button" className="student-summary" onClick={() => setEditing(true)}>
      <Svg><circle cx="12" cy="8" r="4" /><path d="M4.5 20c1-4 4-6 7.5-6s6.5 2 7.5 6" /></Svg>
      {text || t('내 정보 넣기')}
      {text && <small>{t('바꾸기')}</small>}
    </button>
  );
}

// 서버가 정해 둔 문구는 한국어라서, 다른 언어에서는 번역한 문구로 바꾼다
function answerText({ status, answer, sources }: Answer) {
  if (language === 'ko' || status === 'ANSWERED' || status === 'TALK') return answer;
  if (status === 'NOT_FOUND') return t('모아 둔 꿀팁과 공지에서 찾지 못했어요. 다른 말로 물어보거나 학교 홈페이지에서 확인해 주세요.');
  if (status === 'NOTICES') return sources.length ? t('가장 최근에 올라온 공지예요.') : t('아직 모아 둔 공지가 없어요.');
  return t('정확한 답을 확인하지 못해서 관련 있어 보이는 자료를 모았어요.');
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);
  const copy = () => navigator.clipboard.writeText(text).then(() => setCopied(true), () => toast(t('복사하지 못했어요')));
  return (
    <button type="button" className="copy" onClick={copy}>
      <Svg>{copied ? <path d="M5 12.5 10 17.5 19 7" /> : <><rect x="9" y="9" width="11" height="11" rx="2.5" /><path d="M5.5 15H5a1.5 1.5 0 0 1-1.5-1.5V5A1.5 1.5 0 0 1 5 3.5h8.5A1.5 1.5 0 0 1 15 5v.5" /></>}</Svg>
      {copied ? t('복사했어요') : t('복사')}
    </button>
  );
}

const Reply = ({ answer }: { answer: Answer }) => (
  <>
    <p className="bubble">{answerText(answer)}</p>
    {answer.sources.length > 0 && (
      <section className="sources">
        <h3>{t(SOURCE_TITLES[answer.status])}</h3>
        <ul className="link-list">
          {answer.sources.map((source) => <li key={source.type + source.id}><SourceLink source={source} /></li>)}
        </ul>
      </section>
    )}
    {navigator.clipboard && <CopyButton text={answerText(answer)} />}
  </>
);

// 지금까지 한 일을 한 줄씩 쌓는다. 답을 기다리는 동안만 보이고, 답이 나오면 사라진다
function Progress({ step }: { step: Step }) {
  const now = STEPS.findIndex(([name]) => name === step);
  return (
    <ol className="progress">
      {STEPS.slice(0, now + 1).map(([name, text], index) => (
        <li key={name} className={index < now ? 'done' : undefined} aria-current={index === now ? 'step' : undefined}>
          <Svg>{index < now ? <path d="M5 12.5 10 17.5 19 7" /> : <circle cx="12" cy="12" r="8" />}</Svg>{t(text)}
        </li>
      ))}
    </ol>
  );
}

function blockedText({ limit, value }: Blocked) {
  if (limit === 'MINUTE') return t('질문이 조금 빨라요. {}초 뒤에 다시 물어봐 주세요.', value);
  if (limit === 'DAY') return t('오늘 물어볼 수 있는 {}번을 모두 썼어요. 내일 다시 만나요. 꿀팁은 계속 볼 수 있어요.', value);
  return t('지금 질문이 많아요. 잠시 뒤에 다시 물어봐 주세요.');
}

function TurnView({ turn: { id, question, answer }, step, waiting }: { turn: Turn; step?: Step; waiting: boolean }) {
  const blocked = typeof answer === 'object' && 'limit' in answer ? answer : undefined;
  const failed = answer === 'failed' || (!answer && !step);
  return (
    <div className="turn">
      <p className="question"><span className="sr-only">{t('내 질문:')} </span>{questionText(question)}</p>
      <div className="reply">
        <span className="sr-only">{t('누티의 답:')} </span>
        {step && <Progress step={step} />}
        {(failed || blocked) && (
          <>
            <p className="bubble">{blocked ? blockedText(blocked) : t('지금은 답할 수 없어요. 잠시 뒤에 다시 물어봐 주세요.')}</p>
            {blocked?.limit !== 'DAY' && <button type="button" className="button" disabled={waiting} onClick={() => ask(question, id)}><LineIcon name="rotate-cw" />{t('다시 묻기')}</button>}
          </>
        )}
        {typeof answer === 'object' && 'status' in answer && <Reply answer={answer} />}
      </div>
    </div>
  );
}

// 에이전트는 묻기 전에 먼저 오늘 챙길 것을 알려 준다
const Briefing = ({ student, onStudent }: { student: Student | null; onStudent: (student: Student) => void }) => (
  <div className="briefing">
    <header>
      <img src={asset('nuti-wave.webp')} alt="" width={360} height={360} />
      <div>
        <p>{new Date().toLocaleDateString(language, { month: 'long', day: 'numeric', weekday: 'long' })}</p>
        <h2>{t('오늘 챙길 것을 알려 드려요')}</h2>
      </div>
    </header>
    <StudentInfo student={student} onChange={onStudent} />
    <Picks student={student} />
  </div>
);

export function Chat() {
  const { chats, current, pending, left } = useChats();
  const [student, setStudent] = useState(readStudent);
  const [draft, setDraft] = useState('');
  const log = useRef<HTMLDivElement>(null);
  const drawer = useRef<HTMLDialogElement>(null);
  const agent = current === AGENT;
  const chat = chats.find(({ id }) => id === current);
  const turns = chat?.turns ?? [];
  const fresh = !agent && turns.length === 0;
  const waiting = pending !== null;
  const last = turns.at(-1)?.id;
  const seen = useRef({ current, last });
  const title = agent ? t('누티 에이전트') : turns[0] ? questionText(turns[0].question) : t('새 대화');
  usePage('chat', t('챗봇 · KNUTIPS'));

  // 새로 물으면 그 질문이 맨 위에 오게 옮긴다. 다른 화면에서 돌아왔을 때는 옮기지 않는다.
  useEffect(() => {
    if (seen.current.current !== current) window.scrollTo(0, 0);
    else if (last && seen.current.last !== last) log.current!.lastElementChild!.scrollIntoView({ block: 'start' });
    seen.current = { current, last };
  }, [current, last]);

  function send(event?: FormEvent) {
    event?.preventDefault();
    const question = draft.trim();
    if (!question || waiting) return;
    setDraft('');
    void ask(question);
  }

  // Enter 는 보내기, Shift+Enter 는 줄바꿈. 한글을 조합하는 중의 Enter 는 글자를 끝내는 것이다
  function pressKey(event: KeyboardEvent) {
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing || event.keyCode === 229) return;
    event.preventDefault();
    send();
  }

  function open(id: string | null) {
    drawer.current?.close();
    setDraft('');
    openChat(id);
  }

  const list = <ChatList chats={chats} current={current} onOpen={open} />;
  return (
    <>
      <PageBar back="/" current="챗봇" />
      <div className="chat-layout">
        <aside className="chat-side">{list}</aside>
        <dialog className="chat-drawer" ref={drawer} aria-label={t('대화 목록')} onClick={(event) => { if (event.target === drawer.current) drawer.current.close(); }}>
          <button type="button" className="icon-button" aria-label={t('닫기')} onClick={() => drawer.current!.close()}><LineIcon name="x" /></button>
          {list}
        </dialog>
        <main className={fresh ? 'chat fresh' : 'chat'}>
          <div className="chat-bar">
            <button type="button" className="icon-button" aria-label={t('대화 목록 열기')} onClick={() => drawer.current!.showModal()}><Svg><path d="M4 7h16M4 12h16M4 17h10" /></Svg></button>
            <h1>{title}</h1>
            {agent && turns.length > 0 && <button type="button" className="clear" disabled={waiting} onClick={() => { if (confirm(t('나눈 대화를 모두 지울까요?'))) deleteChat(AGENT); }}>{t('비우기')}</button>}
          </div>
          {fresh && (
            <div className="hello">
              <img src={asset('nuti-wave.webp')} alt="" width={360} height={360} />
              <h2>{t('무엇을 도와줄까요?')}</h2>
              <p>{t('모아 둔 꿀팁과 학교 공지에서 찾아 답해요.')}</p>
            </div>
          )}
          {agent && <Briefing student={student} onStudent={setStudent} />}
          <div className="log" role="log" ref={log}>
            {turns.map((turn) => <TurnView key={turn.id} turn={turn} step={pending?.turn === turn.id ? pending.step : undefined} waiting={waiting} />)}
          </div>
          {agent && turns.length === 0 && (
            <ul className="asks" aria-label={t('예시 질문')}>
              {AGENT_ASKS.map((example) => <li key={example}><button type="button" disabled={waiting} onClick={() => ask(example)}>{t(example)}</button></li>)}
            </ul>
          )}
          <form className="composer" onSubmit={send}>
            <div className="composer-box">
              <textarea aria-label={t('질문')} placeholder={t('궁금한 것을 물어보세요')} rows={1} autoComplete="off" enterKeyHint="send"
                value={draft} onChange={(event) => setDraft(event.target.value.slice(0, MAX_QUESTION))} onKeyDown={pressKey} />
              <button type="submit" aria-label={t('보내기')} disabled={waiting || !draft.trim()}><Svg><path d="M12 19V5M5 12l7-7 7 7" /></Svg></button>
            </div>
            {left !== undefined && left <= FEW_LEFT && <p className="left">{t('오늘 {}번 더 물어볼 수 있어요.', left)}</p>}
            <p className="ai-note">{t('누티는 틀릴 수 있어요. 중요한 내용은 원문에서 확인해 주세요.')}</p>
          </form>
          {fresh && (
            <ul className="examples" aria-label={t('예시 질문')}>
              {EXAMPLES.map((example) => <li key={example}><button type="button" disabled={waiting} onClick={() => ask(example)}>{t(example)}</button></li>)}
            </ul>
          )}
        </main>
      </div>
    </>
  );
}
