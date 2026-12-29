import type { ReactNode } from 'react';
import { asset } from '../lib/links';

// 3D 그림 아이콘: assets/icons 의 category/ 와 topic/
export const Icon = ({ name }: { name: string }) => <img src={asset(`icons/${name}.webp`)} alt="" width={192} height={192} />;

// 글자색을 따라가는 선 아이콘: assets/icons/line
export const LineIcon = ({ name }: { name: string }) => (
  <span className="mask-icon" style={{ maskImage: `url("${asset(`icons/line/${name}.svg`)}")` }} />
);

// 메뉴와 단추에 직접 그리는 선 아이콘
export const Svg = ({ children }: { children: ReactNode }) => <svg className="line-icon" viewBox="0 0 24 24" aria-hidden="true">{children}</svg>;
