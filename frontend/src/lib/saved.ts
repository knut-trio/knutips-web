import { readIds, writeIds } from './profile';

// 저장한 꿀팁은 이 기기에만 남는다. 최근에 저장한 것이 앞에 온다.
export const savedTips = () => readIds('savedTips') ?? [];

export function removeSaved(id: string) {
  const next = savedTips().filter((item) => item !== id);
  writeIds('savedTips', next);
  return next;
}

export function toggleSaved(id: string) {
  const saved = savedTips();
  const next = saved.includes(id) ? saved.filter((item) => item !== id) : [id, ...saved];
  writeIds('savedTips', next);
  return next.includes(id);
}
