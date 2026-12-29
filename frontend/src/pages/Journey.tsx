import { useEffect, useRef, useState } from 'react';
import { asset } from '../lib/links';

export function Journey({ leaving, onDone }: { leaving: boolean; onDone: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [muted, setMuted] = useState(true);

  useEffect(() => {
    const player = video.current!;
    if (leaving) {
      player.pause();
      return;
    }
    // 영상 요청이 멈추거나 자동 재생이 차단돼도 관심사를 고를 수 있게 해요.
    const timeout = window.setTimeout(onDone, 15000);
    let active = true;
    player.play().catch(() => { if (active) onDone(); });
    return () => {
      active = false;
      window.clearTimeout(timeout);
    };
  }, [leaving, onDone]);

  return (
    <main className={leaving ? 'welcome journey leaving' : 'welcome journey'}>
      <video ref={video} muted={muted} playsInline onEnded={onDone} onError={onDone}
        aria-label="누티와 함께 하늘 철도를 달려 벚꽃 핀 한국교통대학교 충주캠퍼스에 도착해요">
        <source src={asset('knutips-spring.mp4')} type='video/mp4; codecs="avc1.64001f, mp4a.40.2"' />
        <source src={asset('knutips-spring.webm')} type="video/webm" />
      </video>
      <div className="journey-actions">
        <button type="button" disabled={leaving} onClick={() => setMuted(!muted)}>{muted ? '소리 켜기' : '소리 끄기'}</button>
        <button type="button" disabled={leaving} onClick={onDone}>건너뛰기</button>
      </div>
    </main>
  );
}
