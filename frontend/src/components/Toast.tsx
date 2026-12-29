import { useLayoutEffect, useRef, useState } from 'react';
import { onToast } from '../lib/toast';

export function Toast() {
  const [message, setMessage] = useState('');
  const [open, setOpen] = useState(false);
  const timer = useRef<number>(undefined);

  useLayoutEffect(() => {
    onToast((next) => {
      setMessage(next);
      setOpen(true);
      clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setOpen(false), 2200);
    });
    return () => onToast(() => {});
  }, []);

  return <div className={open ? 'toast show' : 'toast'} role="status">{message}</div>;
}
