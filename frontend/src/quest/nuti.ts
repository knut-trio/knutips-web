import type { EndingId } from '../lib/data';

// 누티 그림의 자리. 그림은 public/assets/nuti/자리이름.webp 이고, 파일을 넣거나 바꾸면 그대로 바뀐다.
// size: 화면에서의 크기(px), spare: 파일이 없을 때 쓰는 기존 그림
export const NUTI = {
  home: { size: 120, spare: 'nuti-wave' },
  choose: { size: 200, spare: 'nuti-welcome' },
  guide: { size: 76, spare: 'nuti-map' },
  think: { size: 72, spare: 'nuti-map' },
  correct: { size: 96, spare: 'nuti-wave' },
  cheer: { size: 96, spare: 'nuti-wave' },
  game: { size: 200, spare: 'nuti-wave' },
  explorer: { size: 220, spare: 'nuti-map' },
  freshman: { size: 220, spare: 'nuti-wave' },
  // 튜토리얼의 엔딩. 이름의 뒤쪽은 quest.json 의 엔딩 id 와 같다.
  'ending-legend': { size: 240, spare: 'nuti-wave' },
  'ending-grade': { size: 240, spare: 'nuti-welcome' },
  'ending-people': { size: 240, spare: 'nuti-megaphone' },
  'ending-health': { size: 240, spare: 'nuti-wave' },
  'ending-money': { size: 240, spare: 'nuti-map' },
} as const;
export type Pose = keyof typeof NUTI;
export const endingPose = (id: EndingId) => `ending-${id}` as const;
