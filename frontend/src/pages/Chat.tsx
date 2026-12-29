// 챗봇 화면: 모아 둔 꿀팁과 학교 공지에서 찾아 답한다. 답은 백엔드가 만든다.
import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Link } from 'react-router';
import { Outside } from '../components/Outside';
import { PageBar } from '../components/PageBar';
import { LineIcon, Svg } from '../components/icons';
import { MAX_QUESTION, ask, readStudent, useTurns, writeStudent } from '../lib/chat';
import type { Answer, Source, Student, Turn } from '../lib/chat';
import { asset, tipUrl } from '../lib/links';
import { usePage } from '../lib/page';

const STATUSES = { ENROLLED: '재학생', ON_LEAVE: '휴학생', RETURNING: '복학생', NEW: '신입생·편입생', GRADUATING: '졸업예정자' };
const EXAMPLES = ['지금 신청할 수 있는 장학금 알려줘', '복수전공 언제까지 신청해?', '밤새 공부할 곳 있어?', '충주역까지 어떻게 가?'];

function describe({ status, grade, department }: Student) {
  return [status && STATUSES[status as keyof typeof STATUSES], grade && `${grade}학년`, department].filter(Boolean).join(' · ');
}

function StudentForm({ student, onDone }: { student: Student | null; onDone: (student: Student) => void }) {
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
      <h2>나에게 맞는 공지만 볼까요?</h2>
      <p>대상이 아닌 공지를 빼고 찾아요. 아는 것만 넣어도 돼요. 이 탭을 닫으면 지워져요.</p>
      <div className="fields">
        <label>학생 상태
          <select name="status" defaultValue={student?.status ?? ''}>
            <option value="">선택 안 함</option>
            {Object.entries(STATUSES).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
          </select>
        </label>
        <label>학년
          <select name="grade" defaultValue={student?.grade ?? ''}>
            <option value="">선택 안 함</option>
            {[1, 2, 3, 4].map((grade) => <option key={grade} value={grade}>{grade}학년</option>)}
          </select>
        </label>
        <label>학과·학부
          <input name="department" defaultValue={student?.department} maxLength={30} placeholder="예: 컴퓨터학부" autoComplete="off" />
        </label>
      </div>
      <div className="student-actions">
        <button type="button" className="button" onClick={() => onDone(student ?? {})}>{student ? '취소' : '건너뛰기'}</button>
        <button type="submit" className="button">저장</button>
      </div>
    </form>
  );
}

function StudentInfo() {
  const [student, setStudent] = useState(readStudent);
  const [editing, setEditing] = useState(student === null);

  function done(next: Student) {
    writeStudent(next);
    setStudent(next);
    setEditing(false);
  }

  if (editing) return <StudentForm student={student} onDone={done} />;
  const text = student && describe(student);
  return (
    <p className="student-summary">
      <span>{text || '모든 학생의 공지에서 찾아요'}</span>
      <button type="button" onClick={() => setEditing(true)}>{text ? '바꾸기' : '내 정보 넣기'}</button>
    </p>
  );
}

function deadlineText(date: string) {
  const [year, month, day] = date.split('-').map(Number);
  return `${year}년 ${month}월 ${day}일 마감`;
}

function SourceLink({ source }: { source: Source }) {
  const text = (
    <span>{source.title}<small>{source.type === 'TIP' ? '꿀팁' : '학교 공지 원문'}{source.deadline && ` · ${deadlineText(source.deadline)}`}</small></span>
  );
  return source.url
    ? <Outside href={source.url}><LineIcon name="external-link" />{text}</Outside>
    : <Link to={tipUrl(source.id)}><LineIcon name="lightbulb" />{text}</Link>;
}

const Reply = ({ answer }: { answer: Answer }) => (
  <>
    <p className="bubble">{answer.answer}</p>
    {answer.sources.length > 0 && (
      <ul className="link-list">
        {answer.sources.map((source) => <li key={source.type + source.id}><SourceLink source={source} /></li>)}
      </ul>
    )}
    {answer.status === 'ANSWERED' && <p className="ai-note">AI가 쓴 답이라 틀릴 수 있어요. 위 자료에서 꼭 확인해 주세요.</p>}
  </>
);

function TurnView({ turn: { id, question, answer }, waiting }: { turn: Turn; waiting: boolean }) {
  return (
    <div className="turn">
      <p className="question"><span className="sr-only">내 질문: </span>{question}</p>
      <div className="reply">
        <span className="sr-only">누티의 답: </span>
        {!answer && <p className="bubble waiting">자료를 찾고 있어요. 10초쯤 걸려요</p>}
        {answer === 'failed' && (
          <>
            <p className="bubble">지금은 답할 수 없어요. 잠시 뒤에 다시 물어봐 주세요.</p>
            <button type="button" className="button" disabled={waiting} onClick={() => ask(question, id)}><LineIcon name="rotate-cw" />다시 묻기</button>
          </>
        )}
        {answer && answer !== 'failed' && <Reply answer={answer} />}
      </div>
    </div>
  );
}

export function Chat() {
  const turns = useTurns();
  const [draft, setDraft] = useState('');
  const log = useRef<HTMLDivElement>(null);
  const waiting = turns.some((turn) => !turn.answer);
  const seen = useRef(turns.length);
  usePage('chat', '챗봇 · KNUTIPS');

  // 새로 물으면 그 질문이 맨 위에 오게 옮긴다. 다른 화면에서 돌아왔을 때는 옮기지 않는다.
  useEffect(() => {
    if (turns.length > seen.current) log.current!.lastElementChild!.scrollIntoView({ block: 'start' });
    seen.current = turns.length;
  }, [turns.length]);

  function send(event: FormEvent) {
    event.preventDefault();
    const question = draft.trim();
    if (!question || waiting) return;
    setDraft('');
    void ask(question);
  }

  return (
    <>
      <PageBar back="/" current="챗봇" />
      <main className="chat">
        <div className="chat-head">
          <img src={asset('nuti-wave.webp')} alt="" width={88} height={88} />
          <div>
            <h1>누티에게 물어보세요</h1>
            <p>모아 둔 꿀팁과 학교 공지에서 찾아 답해요.</p>
          </div>
        </div>
        <StudentInfo />
        {turns.length === 0 && (
          <ul className="examples" aria-label="예시 질문">
            {EXAMPLES.map((example) => <li key={example}><button type="button" onClick={() => ask(example)}>{example}</button></li>)}
          </ul>
        )}
        <div className="log" role="log" ref={log}>
          {turns.map((turn) => <TurnView key={turn.id} turn={turn} waiting={waiting} />)}
        </div>
        <form className="composer" onSubmit={send}>
          <input aria-label="질문" placeholder="궁금한 것을 물어보세요" autoComplete="off" enterKeyHint="send"
            value={draft} onChange={(event) => setDraft(event.target.value.slice(0, MAX_QUESTION))} />
          <button type="submit" aria-label="보내기" disabled={waiting || !draft.trim()}><Svg><path d="M12 19V5M5 12l7-7 7 7" /></Svg></button>
        </form>
      </main>
    </>
  );
}
