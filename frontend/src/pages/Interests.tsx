import { t } from '../lib/i18n';
import { useState } from 'react';
import { LineIcon, Svg } from '../components/icons';
import type { Interest } from '../lib/data';
import { saveInterests } from '../lib/member';
import { readIds } from '../lib/profile';
import { toast } from '../lib/toast';

export function Interests({ topics, onDone }: { topics: Interest[]; onDone?: (skipped: boolean) => void }) {
  const [saved, setSaved] = useState(() => readIds('interests'));
  const [editing, setEditing] = useState(saved === null);
  const [draft, setDraft] = useState(saved ?? []);
  const selected = topics.filter(({ id }) => saved?.includes(id));

  function save(ids: string[], skipped = false) {
    try {
      saveInterests(ids);
      setSaved(ids);
      setEditing(false);
      if (ids.length || saved !== null) toast(t('관심사를 저장했어요'));
      onDone?.(skipped);
    } catch {
      toast(t('저장하지 못했어요. 브라우저 저장 공간을 확인해 주세요'));
    }
  }

  if (!editing) return (
    <section aria-labelledby="interest-title">
      <div className="profile-heading">
        <h2 id="interest-title">{t('내 관심사')}</h2>
        <button type="button" className="edit" onClick={() => {
          setDraft(selected.map(({ id }) => id));
          setEditing(true);
        }}>{t('관심사 설정')} <Svg><path d="m9 5 7 7-7 7" /></Svg></button>
      </div>
      {selected.length ? (
        <ul className="chosen">
          {selected.map(({ id, name, line }) => <li key={id}><LineIcon name={line} />{name}</li>)}
        </ul>
      ) : <p>{t('아직 고른 관심사가 없어요.')}</p>}
    </section>
  );

  return (
    <section aria-labelledby="interest-title">
      {onDone ? <h1 id="interest-title">{t('무엇이 궁금하세요?')}</h1> : <h2 id="interest-title">{t('무엇이 궁금하세요?')}</h2>}
      <p>{t('여러 개를 골라도 돼요. 나중에 설정에서 바꿀 수 있어요.')}</p>
      <div className="choices" role="group" aria-labelledby="interest-title">
        {topics.map(({ id, name, line }) => {
          const checked = draft.includes(id);
          return (
            <label key={id}>
              <input type="checkbox" className="sr-only" checked={checked} onChange={() =>
                setDraft(checked ? draft.filter((item) => item !== id) : [...draft, id])} />
              <LineIcon name={line} />
              <span>{name}</span>
              {checked && <Svg><path d="m5 12 4 4L19 6" /></Svg>}
            </label>
          );
        })}
      </div>
      <div className="interest-actions">
        <span aria-live="polite">{t('{}개 선택', draft.length)}</span>
        {saved === null
          ? <button type="button" onClick={() => save([], true)}>{t('나중에 할게요')}</button>
          : <button type="button" onClick={() => setEditing(false)}>{t('취소')}</button>}
        <button type="button" className="button primary" onClick={() => save(draft)}>{t('관심사 저장')}</button>
      </div>
    </section>
  );
}
