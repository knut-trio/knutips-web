import { sendSavedTip } from './member';
import { readIds, writeIds } from './profile';

// 로그인하면 계정에, 아니면 이 기기에만 저장한다. 최근에 저장한 것이 앞에 온다.
export const savedTips = () => readIds('savedTips') ?? [];

export function removeSaved(id: string) {
  const next = savedTips().filter((item) => item !== id);
  writeIds('savedTips', next);
  sendSavedTip(id, false);
  return next;
}

export function toggleSaved(id: string) {
  const saved = savedTips();
  const next = saved.includes(id) ? saved.filter((item) => item !== id) : [id, ...saved];
  writeIds('savedTips', next);
  sendSavedTip(id, next.includes(id));
  return next.includes(id);
}
