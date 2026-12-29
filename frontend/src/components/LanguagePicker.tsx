import { useRevalidator } from 'react-router';
import { language, languages, setLanguage, t } from '../lib/i18n';
import type { Language } from '../lib/i18n';
import { toast } from '../lib/toast';

const options = Object.keys(languages) as Language[];

export function LanguagePicker({ compact, onChange }: { compact?: boolean; onChange?: (next: Language) => void }) {
  const { revalidate } = useRevalidator();
  function choose(next: Language) {
    if (next === language) return;
    try {
      setLanguage(next);
    } catch {
      toast(t('언어를 저장하지 못했어요'));
      return;
    }
    // 로그인은 구글 버튼만 다시 그리고, 나머지는 현재 화면의 데이터만 갱신한다.
    if (onChange) onChange(next);
    else void revalidate();
  }

  if (compact) return (
    <label className="language-menu icon-button">
      {language === 'zh-CN' ? '中' : language.toUpperCase()}
      <select aria-label={t('언어')} value={language} onChange={(e) => choose(e.target.value as Language)}>
        {options.map((id) => <option key={id} value={id} lang={id}>{languages[id]}</option>)}
      </select>
    </label>
  );

  return (
    <div className="language-picker" role="group" aria-label={t('언어')}>
      {options.map((id) => (
        <button key={id} type="button" lang={id} aria-pressed={language === id} onClick={() => choose(id)}>
          {languages[id]}
        </button>
      ))}
    </div>
  );
}
