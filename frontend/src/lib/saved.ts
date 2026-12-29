// 저장한 꿀팁은 이 기기에만 남는다. 최근에 저장한 것이 앞에 온다.
export const savedTips = (): string[] => JSON.parse(localStorage.getItem('savedTips') ?? '[]');

export function toggleSaved(id: string) {
  const saved = savedTips();
  const next = saved.includes(id) ? saved.filter((item) => item !== id) : [id, ...saved];
  localStorage.setItem('savedTips', JSON.stringify(next));
  return next.includes(id);
}
