// 학생 정보: 프로필과 누티에서 함께 쓴다. 넣은 정보는 챗봇의 답과 오늘의 추천에 쓰인다
import { t, language } from '../lib/i18n';
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Svg } from './icons';
import { readDepartments } from '../lib/chat';
import type { Student } from '../lib/chat';
import { saveStudent } from '../lib/member';
import { currentAccount, hasServer } from '../lib/profile';
import { toast } from '../lib/toast';

const STATUSES = { ENROLLED: '재학생', ON_LEAVE: '휴학생', RETURNING: '복학생', NEW: '신입생·편입생', GRADUATING: '졸업예정자' } as const;
// 고를 수 있는 가장 오래된 학번
const OLDEST = 2000;

const shortYear = (year: number) => String(year % 100).padStart(2, '0');

function describe({ status, grade, department, entryYear }: Student) {
  return [status && Object.hasOwn(STATUSES, status) && t(STATUSES[status as keyof typeof STATUSES]), grade && t('{}학년', grade), entryYear && t('{}학번', shortYear(entryYear)), department].filter(Boolean).join(' · ');
}

export function readFields(form: HTMLFormElement): Student {
  const data = new FormData(form);
  return {
    status: String(data.get('status')) || undefined,
    grade: Number(data.get('grade')) || undefined,
    entryYear: Number(data.get('entryYear')) || undefined,
    department: String(data.get('department')).trim() || undefined,
  };
}

export function StudentFields({ student }: { student: Student | null }) {
  // 학과 이름이 학교 게시판과 같아야 학과 공지가 나온다. 목록을 못 받으면 직접 쓴다
  const [departments, setDepartments] = useState<string[]>([]);
  useEffect(() => {
    let active = true;
    readDepartments().catch(() => []).then((next) => { if (active) setDepartments(next); });
    return () => { active = false; };
  }, []);
  // 겨울에는 다음 해 신입생도 쓴다
  const newest = new Date().getFullYear() + 1;

  return (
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
      <label>{t('학번')}
        <select name="entryYear" defaultValue={student?.entryYear ?? ''}>
          <option value="">{t('선택 안 함')}</option>
          {Array.from({ length: newest - OLDEST + 1 }, (_, index) => newest - index).map((year) => <option key={year} value={year}>{t('{}학번', shortYear(year))}</option>)}
        </select>
      </label>
      <label>{t('학과·학부')}
        <input name="department" defaultValue={student?.department} maxLength={30} placeholder={t('예: 컴퓨터공학과')} list="departments" autoComplete="off" />
        <datalist id="departments">{departments.map((name) => <option key={name} value={name} />)}</datalist>
      </label>
    </div>
  );
}

function StudentForm({ student, onSave, onCancel }: { student: Student | null; onSave: (student: Student) => void; onCancel: () => void }) {
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSave(readFields(event.currentTarget));
  }

  return (
    <form className="student" onSubmit={save}>
      <h2>{t('나에게 맞는 공지만 볼까요?')}</h2>
      <p>{t('대상이 아닌 공지를 빼고 찾아요. 아는 것만 넣어도 돼요.')} {currentAccount() ? hasServer ? t('계정에 저장돼서 다른 기기에서도 보여요.') : t('이 계정의 정보로 이 브라우저에 저장돼요.') : t('이 탭을 닫으면 지워져요.')}</p>
      <StudentFields student={student} />
      <div className="student-actions">
        <button type="button" className="button" onClick={onCancel}>{t('취소')}</button>
        <button type="submit" className="button primary">{language === 'ko' ? '저장' : t('정보 저장')}</button>
      </div>
    </form>
  );
}

export function StudentInfo({ student, onChange }: { student: Student | null; onChange: (student: Student) => void }) {
  const [editing, setEditing] = useState(false);

  function save(next: Student) {
    try {
      saveStudent(next);
      onChange(next);
      setEditing(false);
    } catch {
      toast(t('저장하지 못했어요. 브라우저 저장 공간을 확인해 주세요'));
    }
  }

  if (editing) return <StudentForm student={student} onSave={save} onCancel={() => setEditing(false)} />;
  const text = student && describe(student);
  return (
    <button type="button" className="student-summary" onClick={() => setEditing(true)}>
      <Svg><circle cx="12" cy="8" r="4" /><path d="M4.5 20c1-4 4-6 7.5-6s6.5 2 7.5 6" /></Svg>
      {text || t('내 정보 넣기')}
      {text && <small>{t('바꾸기')}</small>}
    </button>
  );
}
