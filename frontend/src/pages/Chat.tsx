// 챗봇 화면: 왼쪽은 대화 목록, 오른쪽은 대화창 하나. 답은 백엔드가 모아 둔 꿀팁과 학교 공지에서 찾아 만든다.
import { t, language } from '../lib/i18n';
import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { PageBar } from '../components/PageBar';
import { LineIcon, Svg } from '../components/icons';
import { AGENT, MAX_QUESTION, ask, deleteChat, openChat, readDepartments, readStudent, useChats, writeStudent } from '../lib/chat';
import type { Answer, Blocked, Step, Student, Turn } from '../lib/chat';
import { asset } from '../lib/links';
import { usePage } from '../lib/page';
import { ChatList, EXAMPLES, questionText } from './ChatList';
import { Picks } from './Picks';
import { SourceLink } from './SourceLink';

const STATUSES = { ENROLLED: '재학생', ON_LEAVE: '휴학생', RETURNING: '복학생', NEW: '신입생·편입생', GRADUATING: '졸업예정자' } as const;
const STEPS: [Step, '자료 찾기' | '답 쓰기' | '답 확인하기'][] = [['SEARCH', '자료 찾기'], ['WRITE', '답 쓰기'], ['CHECK', '답 확인하기']];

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
        <button type="button" className="button" onClick={() => onDone(student ?? {})}>{student ? t('취소') : t('건너뛰기')}</button>
        <button type="submit" className="button">{language === 'ko' ? '저장' : t('정보 저장')}</button>
      </div>
    </form>
  );
}

function StudentInfo({ student, onChange }: { student: Student | null; onChange: (student: Student) => void }) {
  const [editing, setEditing] = useState(student === null);

  function done(next: Student) {
    writeStudent(next);
    onChange(next);
    setEditing(false);
  }

  if (editing) return <StudentForm student={student} onDone={done} />;
  const text = student && describe(student);
  return (
    <p className="student-summary">
      <span>{text || t('모든 학생의 공지에서 찾아요')}</span>
      <button type="button" onClick={() => setEditing(true)}>{text ? t('바꾸기') : t('내 정보 넣기')}</button>
    </p>
  );
}

const Reply = ({ answer }: { answer: Answer }) => (
  <>
    <p className="bubble">{language === 'ko' || answer.status === 'ANSWERED' ? answer.answer : answer.status === 'NOT_FOUND'
      ? t('모아 둔 꿀팁과 공지에서 찾지 못했어요.') : t('정확한 답을 확인하지 못해서 관련 있어 보이는 자료를 모았어요.')}</p>
    {answer.sources.length > 0 && (
      <section className="sources">
        <h3>{answer.status === 'ANSWERED' ? t('참고한 자료') : t('관련 있어 보이는 자료')}</h3>
        <ul className="link-list">
          {answer.sources.map((source) => <li key={source.type + source.id}><SourceLink source={source} /></li>)}
        </ul>
      </section>
    )}
    {answer.status === 'ANSWERED' && <p className="ai-note">{t('AI가 쓴 답이라 틀릴 수 있어요. 위 자료에서 꼭 확인해 주세요.')}</p>}
  </>
);

// 답을 기다리는 동안만 보이고, 답이 나오면 사라진다
function Progress({ step }: { step: Step }) {
  const now = STEPS.findIndex(([name]) => name === step);
  return (
    <ol className="progress">
      {STEPS.map(([name, text], index) => (
        <li key={name} className={index < now ? 'done' : undefined} aria-current={index === now ? 'step' : undefined}>
          <Svg>{index < now ? <path d="M5 12.5 10 17.500 19 7" /> : <circle cx="12" cy="12" r="8" />}</Svg>{t(text)}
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
        <NutiFace />
        <div className="reply-body">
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
    </div>
  );
}

const NutiFace = () => <span className="nuti-face"><img src={asset('nuti-wave.webp')} alt="" /></span>;

// 에이전트는 묻기 전에 먼저 오늘 챙길 것을 알려 준다
const Briefing = ({ student, onStudent }: { student: Student | null; onStudent: (student: Student) => void }) => (
  <div className="reply">
    <NutiFace />
    <div className="reply-body">
      <p className="bubble">{t('안녕하세요, 누티예요. 내 정보에 맞춰 오늘 챙길 것을 골랐어요. 궁금한 건 이어서 물어보세요.')}</p>
      <StudentInfo student={student} onChange={onStudent} />
      <Picks student={student} />
    </div>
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

  function send(event: FormEvent) {
    event.preventDefault();
    const question = draft.trim();
    if (!question || waiting) return;
    setDraft('');
    void ask(question);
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
          <form className="composer" onSubmit={send}>
            <input aria-label={t('질문')} placeholder={t('궁금한 것을 물어보세요')} autoComplete="off" enterKeyHint="send"
              value={draft} onChange={(event) => setDraft(event.target.value.slice(0, MAX_QUESTION))} />
            <button type="submit" aria-label={t('보내기')} disabled={waiting || !draft.trim()}><Svg><path d="M12 19V5M5 12l7-7 7 7" /></Svg></button>
            {left !== undefined && left <= FEW_LEFT && <p className="left">{t('오늘 {}번 더 물어볼 수 있어요.', left)}</p>}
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
