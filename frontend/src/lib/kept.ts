// 뒤로 왔을 때 보던 모습(펼친 줄, 고른 탭, 옆으로 민 자리)을 되살린다. 새로고침하면 사라진다.
import { useLayoutEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router';

const kept = new Map<string, unknown>();

export function useKept<T>(name: string, initial: T) {
  const key = `${useLocation().key}/${name}`;
  const [value, setValue] = useState(() => (kept.has(key) ? kept.get(key) as T : initial));
  const keep = (next: T) => { kept.set(key, next); setValue(next); };
  return [value, keep] as const;
}

export function useKeptScroll(name: string) {
  const key = `${useLocation().key}/${name}`;
  const row = useRef<HTMLUListElement>(null);
  useLayoutEffect(() => {
    const node = row.current!;
    node.scrollLeft = (kept.get(key) as number | undefined) ?? 0;
    const save = () => kept.set(key, node.scrollLeft);
    node.addEventListener('scroll', save, { passive: true });
    return () => node.removeEventListener('scroll', save);
  }, [key]);
  return row;
}
