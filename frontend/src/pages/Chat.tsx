// 챗봇 화면: 모아 둔 꿀팁과 학교 공지에서 찾아 답한다. 답은 백엔드가 만든다.
import { t, language } from '../lib/i18n';
import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { PageBar } from '../components/PageBar';
import { LineIcon, Svg } from '../components/icons';
import { MAX_QUESTION, ask, readStudent, useTurns, writeStudent } from '../lib/chat';
import type { Answer, Student, Turn } from '../lib/chat';
import { asset } from '../lib/links';
import { usePage } from '../lib/page';
import { Picks } from './Picks';
import { SourceLink } from './SourceLink';

const STATUSES = { ENROLLED: '재학생', ON_LEAVE: '휴학생', RETURNING: '복학생', NEW: '신입생·편입생', GRADUATING: '졸업예정자' } as const;
const EXAMPLES = ['지금 신청할 수 있는 장학금 알려줘', '복수전공 언제까지 신청해?', '밤새 공부할 곳 있어?', '충주역까지 어떻게 가?'] as const;

function describe({ status, grade, department }: Student) {
  return [status && Object.hasOwn(STATUSES, status) && t(STATUSES[status as keyof typeof STATUSES]), grade && t('{}학년', grade), department].filter(Boolean).join(' · ');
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
          <input name="department" defaultValue={student?.department} maxLength={30} placeholder={t('예: 컴퓨터학부')} autoComplete="off" />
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
      <ul className="link-list">
        {answer.sources.map((source) => <li key={source.type + source.id}><SourceLink source={source} /></li>)}
      </ul>
    )}
    {answer.status === 'ANSWERED' && <p className="ai-note">{t('AI가 쓴 답이라 틀릴 수 있어요. 위 자료에서 꼭 확인해 주세요.')}</p>}
  </>
);

function TurnView({ turn: { id, question, answer }, waiting }: { turn: Turn; waiting: boolean }) {
  const example = EXAMPLES.find((item) => item === question);
  return (
    <div className="turn">
      <p className="question"><span className="sr-only">{t('내 질문:')} </span>{example ? t(example) : question}</p>
      <div className="reply">
        <span className="sr-only">{t('누티의 답:')} </span>
        {!answer && <p className="bubble waiting">{t('자료를 찾고 있어요. 10초쯤 걸려요')}</p>}
        {answer === 'failed' && (
          <>
            <p className="bubble">{t('지금은 답할 수 없어요. 잠시 뒤에 다시 물어봐 주세요.')}</p>
            <button type="button" className="button" disabled={waiting} onClick={() => ask(question, id)}><LineIcon name="rotate-cw" />{t('다시 묻기')}</button>
          </>
        )}
        {answer && answer !== 'failed' && <Reply answer={answer} />}
      </div>
    </div>
  );
}

export function Chat() {
  const turns = useTurns();
  const [student, setStudent] = useState(readStudent);
  const [draft, setDraft] = useState('');
  const log = useRef<HTMLDivElement>(null);
  const waiting = turns.some((turn) => !turn.answer);
  const seen = useRef(turns.length);
  usePage('chat', t('챗봇 · KNUTIPS'));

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
            <h1>{t('누티에게 물어보세요')}</h1>
            <p>{t('모아 둔 꿀팁과 학교 공지에서 찾아 답해요.')}</p>
          </div>
        </div>
        <StudentInfo student={student} onChange={setStudent} />
        {turns.length === 0 && <Picks student={student} />}
        {turns.length === 0 && (
          <ul className="examples" aria-label={t('예시 질문')}>
            {EXAMPLES.map((example) => <li key={example}><button type="button" onClick={() => ask(example)}>{t(example)}</button></li>)}
          </ul>
        )}
        <div className="log" role="log" ref={log}>
          {turns.map((turn) => <TurnView key={turn.id} turn={turn} waiting={waiting} />)}
        </div>
        <form className="composer" onSubmit={send}>
          <input aria-label={t('질문')} placeholder={t('궁금한 것을 물어보세요')} autoComplete="off" enterKeyHint="send"
            value={draft} onChange={(event) => setDraft(event.target.value.slice(0, MAX_QUESTION))} />
          <button type="submit" aria-label={t('보내기')} disabled={waiting || !draft.trim()}><Svg><path d="M12 19V5M5 12l7-7 7 7" /></Svg></button>
        </form>
      </main>
    </>
  );
}
