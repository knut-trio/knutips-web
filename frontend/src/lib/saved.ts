import { readIds, writeIds } from './profile';
import { send } from './server';

// 로그인하면 계정에, 아니면 이 기기에만 저장한다. 최근에 저장한 것이 앞에 온다.
export const savedTips = () => readIds('savedTips') ?? [];

export function removeSaved(id: string) {
  const next = savedTips().filter((item) => item !== id);
  writeIds('savedTips', next);
  send('DELETE', `/me/saved-tips/${id}`);
  return next;
}

export function toggleSaved(id: string) {
  const saved = savedTips();
  const next = saved.includes(id) ? saved.filter((item) => item !== id) : [id, ...saved];
  writeIds('savedTips', next);
  send(next.includes(id) ? 'PUT' : 'DELETE', `/me/saved-tips/${id}`);
  return next.includes(id);
}
