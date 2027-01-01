import { asset } from '../lib/links';

const image = (color: string, className?: string) =>
  <img className={className} src={asset(`logo-${color}.webp`)} alt="KNUTIPS" width={960} height={216} fetchPriority="high" />;

// 로고 그림. 버건디 바탕에는 cream, 크림색이나 흰 바탕에는 burgundy 를 쓴다.
// burgundy 는 어두운 화면에서 잘 보이도록 크림색으로 바뀐다.
export const Logo = ({ color }: { color: 'burgundy' | 'cream' }) => color === 'cream'
  ? image('cream')
  : <>{image('burgundy', 'logo-light')}{image('cream', 'logo-dark')}</>;
