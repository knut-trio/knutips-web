import { useState } from 'react';
import { asset } from '../lib/links';
import { NUTI } from './nuti';
import type { Pose } from './nuti';

// 장식 그림이라 alt 를 비운다. 자리에 맞는 파일이 없으면 기존 그림을 보여 준다.
export function Nuti({ pose }: { pose: Pose }) {
  const [missing, setMissing] = useState<Pose | null>(null);
  const { size, spare } = NUTI[pose];
  return <img key={pose} className="nuti" src={asset(missing === pose ? `${spare}.webp` : `nuti/${pose}.webp`)} alt="" width={size} height={size} onError={() => setMissing(pose)} />;
}
