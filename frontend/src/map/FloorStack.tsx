// 실제 윤곽대로 층을 쌓아 올린 건물 그림. 층을 누르면 고른다. 글자로 된 층 단추는 그림 밖에 따로 있다.
import type { Point } from '../lib/data';

const TURN = 0.6; // 비스듬히 내려다보는 각도(라디안)
const FLAT = 0.55;
const [WIDTH, HEIGHT, LABEL] = [312, 240, 226];
// 윤곽을 모르는 건물은 네모로 그린다
const BOX: Point[][] = [[[0, 0], [40, 0], [40, 24], [0, 24]]];

const project = ([x, y]: Point): Point => [x * Math.cos(TURN) - y * Math.sin(TURN), (x * Math.sin(TURN) + y * Math.cos(TURN)) * FLAT];
const path = (points: Point[]) => points.map((p) => p.map((value) => value.toFixed(1)).join()).join(' ');

// 건물 윤곽을 그림 크기에 맞추고, 앞에서 보이는 벽만 먼 것부터 돌려준다
function footprint(outline: Point[][], left: number, maxWidth: number, maxDepth: number) {
  const flat = outline.map((ring) => ring.map(project));
  const [xs, ys] = [flat.flat().map((p) => p[0]), flat.flat().map((p) => p[1])];
  const [x0, y0] = [Math.min(...xs), Math.min(...ys)];
  const [width, depth] = [Math.max(...xs) - x0, Math.max(...ys) - y0];
  const fit = Math.min(maxWidth / width, maxDepth / depth);
  const rings = flat.map((ring) => ring.map(([x, y]): Point => [(x - x0) * fit + left + (maxWidth - width * fit) / 2, (y - y0) * fit]));
  const walls = rings
    .flatMap((ring) => {
      const next = (i: number) => ring[(i + 1) % ring.length];
      const area = ring.reduce((sum, [x, y], i) => sum + x * next(i)[1] - next(i)[0] * y, 0);
      return ring.map((p, i) => (area > 0 ? [next(i), p] : [p, next(i)]));
    })
    .filter(([a, b]) => b[0] - a[0] > 0.1)
    .sort((a, b) => a[0][1] + a[1][1] - b[0][1] - b[1][1]);
  return { rings, walls, right: rings.flat().reduce((a, b) => (b[0] > a[0] ? b : a)), depth: depth * fit };
}

type Props = { outline?: Point[][]; floors: { level: number; count: number }[]; selected: number; onSelect: (level: number) => void };

export function FloorStack({ outline = BOX, floors, selected, onSelect }: Props) {
  const { rings, walls, right, depth } = footprint(outline, 34, 150, floors.length > 8 ? 46 : 74);
  const gap = Math.min(24, (222 - depth) / floors.length);
  const top = (HEIGHT - floors.length * gap - depth) / 2;
  // i 번째 층 바닥의 높이만큼 올린 점
  const up = ([x, y]: Point, i: number): Point => [x, y + top + (floors.length - i) * gap];
  const tag = Math.min(18, gap - 1.4);

  return (
    <svg className="floor-stack" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} aria-hidden="true">
      {rings.map((ring, i) => <polygon key={i} className="floor-shade" points={path(ring.map(([x, y]) => up([x, y + 3], 0)))} />)}
      {floors.map(({ level, count }, i) => {
        const middle = up(right, i + 0.5)[1];
        return (
          <g key={level} className={level === selected ? 'floor on' : count ? 'floor' : 'floor empty'} onClick={() => onSelect(level)}>
            {walls.map(([a, b], j) => <polygon key={j} className={b[1] > a[1] ? 'left' : 'right'} points={path([up(a, i), up(b, i), up(b, i + 0.76), up(a, i + 0.76)])} />)}
            {rings.map((ring, j) => <polygon key={j} className="top" points={path(ring.map((p) => up(p, i + 0.76)))} />)}
            <path d={`M${right[0] + 3} ${middle}H${LABEL - 4}`} />
            <rect x={LABEL} y={middle - tag / 2} width={43} height={tag} rx={Math.min(5, gap / 3)} />
            <text x={LABEL + 21.5} y={middle} dy="0.36em" textAnchor="middle" fontSize={Math.min(12, gap - 2.2)}>{level}F</text>
          </g>
        );
      })}
    </svg>
  );
}
