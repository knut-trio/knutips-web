import type { ReactNode } from 'react';
import { Svg } from '../components/icons';
import { Nuti } from './NutiImage';
import type { Pose } from './nuti';

// 누티와 말풍선. 말이 바뀌면 화면을 읽어 주는 기기도 읽는다.
export const Says = ({ pose, children }: { pose: Pose; children: ReactNode }) => (
  <div className="says"><Nuti pose={pose} /><p role="status">{children}</p></div>
);

export const Right = () => <Svg><path d="m5 12.5 4.5 4.5L19 7.5" /></Svg>;
export const Wrong = () => <Svg><path d="M6 6l12 12M18 6 6 18" /></Svg>;
