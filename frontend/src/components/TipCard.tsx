import { Link } from 'react-router';
import type { Card } from '../lib/data';
import { asset, tipUrl } from '../lib/links';

// 카드의 image 는 그림 파일 이름이자 상세 내용(tips.json)의 이름이다
export const TipCard = ({ title, image }: Card) => (
  <li>
    <Link className="card" to={tipUrl(image)}>
      <img className="card-image" loading="lazy" src={asset(`cards/${image}.webp`)} alt="" width={360} height={420} />
      <span className="card-title">{title}</span>
    </Link>
  </li>
);
