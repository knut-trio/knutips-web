// 친구에게 보일 별명과 학과 공개를 정하는 칸. 우체통의 친구 탭과 친구 추가 화면이 함께 쓴다
import { t } from '../lib/i18n';
import { useState } from 'react';
import type { FormEvent } from 'react';
import { NICKNAME_MAX, cleanNickname, isNickname, nicknameLength, saveMyNickname, statusOf } from '../lib/friends';

type Props = { nickname?: string | null; showDepartment?: boolean; onSaved: (nickname: string, showDepartment: boolean) => void; onLoggedOut: () => void };

export function NicknameForm({ nickname, showDepartment = false, onSaved, onLoggedOut }: Props) {
  const [name, setName] = useState(nickname ?? '');
  const [open, setOpen] = useState(showDepartment);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!isNickname(name)) return setError(t('별명은 글자와 숫자로 2~10자까지 쓸 수 있어요.'));
    setBusy(true);
    setError('');
    try {
      await saveMyNickname(name, open);
    } catch (failure) {
      setBusy(false);
      if (statusOf(failure) === 401) return onLoggedOut();
      return setError(statusOf(failure) === 400 ? t('별명은 글자와 숫자로 2~10자까지 쓸 수 있어요.') : t('저장하지 못했어요. 인터넷을 확인하고 다시 해 주세요.'));
    }
    onSaved(cleanNickname(name), open);
  }

  return (
    <form className="nickname" onSubmit={save} noValidate>
      <label htmlFor="nickname">{t('별명')}</label>
      <input id="nickname" type="text" autoComplete="off" value={name} aria-invalid={error ? true : undefined} aria-describedby="nickname-note" onChange={(event) => { setName(event.target.value); setError(''); }} />
      <p className="nickname-note" id="nickname-note"><span>{t('2~10자로 정해요. 나중에 바꿀 수 있어요.')}</span><span>{nicknameLength(name)}/{NICKNAME_MAX}</span></p>
      <label className="switch">
        <span><strong>{t('학과도 보여 주기')}</strong><small>{t('꺼 두면 친구에게 학과가 보이지 않아요.')}</small></span>
        <input type="checkbox" role="switch" checked={open} onChange={(event) => setOpen(event.target.checked)} />
      </label>
      {error && <p className="nickname-error" role="alert">{error}</p>}
      <button type="submit" className="button primary" disabled={busy}>{t('이 별명으로 할게요')}</button>
    </form>
  );
}
