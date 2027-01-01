// 옷 입은 누티 그림. 3D 도구를 받는 동안과 3D 를 못 그리는 기기에서는 기본 누티를 보여 준다
import { useEffect, useState } from 'react';
import { asset } from '../lib/links';
import { readWear } from '../lib/village';
import type { Pose } from '../village/portrait';

export function Nuti({ wear, pose }: { wear?: unknown; pose: Pose }) {
  const [photo, setPhoto] = useState<string>();
  const worn = JSON.stringify(readWear(wear));
  useEffect(() => {
    let active = true;
    import('../village/portrait')
      .then(({ takePortrait }) => takePortrait(JSON.parse(worn), pose))
      .then((next) => { if (active) setPhoto(next); }, console.error);
    return () => { active = false; };
  }, [worn, pose]);
  return <img className={`nuti nuti-${pose}`} src={photo ?? asset(pose === 'face' ? 'nuti-map.webp' : 'nuti-wave.webp')} alt="" />;
}
