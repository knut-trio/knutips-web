// 건물에서 건물까지 걷는 길 찾기. 바깥 지도 서비스를 쓰지 않고 campus.json 의 길(OpenStreetMap)로 계산한다.
// 건물 입구의 위치는 자료에 없어서, 길이 건물에 닿아 있으면 그곳을, 아니면 건물에서 가장 가까운 길을 쓴다.
import type { Campus, Point } from '../lib/data';

// points 는 자료의 0~1 좌표. 처음과 마지막 구간은 건물 벽과 길 사이를 잇는 선이다.
export type Route = { points: Point[]; metres: number; steps: boolean };
type Edge = { a: number; b: number; metres: number; weight: number; steps: boolean };
type Link = { to: number; metres: number; weight: number; steps: boolean };
// 건물에서 길로 나가는 자리
type Exit = { edge: number; t: number; at: Point; wall: Point; gap: number };

const distance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const mix = (a: Point, b: Point, t: number): Point => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
// 차도보다 걷는 길을 조금 더 고른다
const WEIGHT = { path: 1, steps: 1, minor: 1.05, major: 1.25 };

// 점에서 가장 가까운 선분 위의 위치(0~1)
function along(p: Point, a: Point, b: Point) {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const size = dx * dx + dy * dy;
  return size ? Math.min(1, Math.max(0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / size)) : 0;
}

function buildNetwork(campus: Campus) {
  const nodes: Point[] = [];
  const ids = new Map<string, number>();
  const edges: Edge[] = [];
  const idOf = (p: Point) => {
    const key = p.join();
    if (!ids.has(key)) ids.set(key, nodes.push([p[0] * campus.width, p[1] * campus.height]) - 1);
    return ids.get(key)!;
  };
  for (const { kind, points } of campus.roads) {
    for (let i = 1; i < points.length; i++) {
      const [a, b] = [idOf(points[i - 1]), idOf(points[i])];
      const metres = distance(nodes[a], nodes[b]);
      edges.push({ a, b, metres, weight: metres * WEIGHT[kind], steps: kind === 'steps' });
    }
  }
  const links: Link[][] = nodes.map(() => []);
  for (const { a, b, ...rest } of edges) {
    links[a].push({ to: b, ...rest });
    links[b].push({ to: a, ...rest });
  }
  // 다른 길과 이어지지 않은 토막길로 안내하지 않도록 가장 크게 이어진 길만 쓴다
  const group = nodes.map(() => -1);
  const sizes: number[] = [];
  nodes.forEach((_, first) => {
    if (group[first] >= 0) return;
    const id = sizes.push(0) - 1;
    const queue = [first];
    group[first] = id;
    for (let node = queue.pop(); node !== undefined; node = queue.pop()) {
      sizes[id]++;
      for (const { to } of links[node]) {
        if (group[to] >= 0) continue;
        group[to] = id;
        queue.push(to);
      }
    }
  });
  const main = sizes.indexOf(Math.max(...sizes));
  return { nodes, links, edges: edges.filter((edge) => group[edge.a] === main) };
}

export type FindRoute = (from: Point[][], to: Point[][]) => Route | null;

export function createRouteFinder(campus: Campus): FindRoute {
  const { nodes, links, edges } = buildNetwork(campus);
  const metre = (p: Point): Point => [p[0] * campus.width, p[1] * campus.height];

  // 한 번 찾은 건물의 자리는 기억해 둔다
  const known = new WeakMap<Point[][], Exit[]>();
  function exits(outline: Point[][]): Exit[] {
    if (!known.has(outline)) known.set(outline, findExits(outline));
    return known.get(outline)!;
  }

  function findExits(outline: Point[][]): Exit[] {
    const walls = outline.flatMap((ring) => ring.map((p, i) => [metre(p), metre(ring[(i + 1) % ring.length])]));
    const found = edges.map((item, edge) => {
      const [a, b] = [nodes[item.a], nodes[item.b]];
      let best: Exit = { edge, t: 0, at: a, wall: a, gap: Infinity };
      const keep = (t: number, wall: Point) => {
        const at = mix(a, b, t);
        const gap = distance(at, wall);
        if (gap < best.gap) best = { edge, t, at, wall, gap };
      };
      for (const [p, q] of walls) {
        keep(along(p, a, b), p);
        keep(0, mix(p, q, along(a, p, q)));
        keep(1, mix(p, q, along(b, p, q)));
      }
      return best;
    });
    const nearest = Math.min(...found.map(({ gap }) => gap));
    // 건물에 닿은 길이 있으면 그 길만 쓰고, 없으면 비슷하게 가까운 길 가운데 덜 돌아가는 쪽을 고른다
    return found.filter(({ gap }) => gap <= (nearest < 0.5 ? 0.5 : nearest + 10));
  }

  return (from, to) => {
    const [start, end] = [nodes.length, nodes.length + 1];
    const spots: Point[] = [];
    const extra = new Map<number, Link[]>();
    const join = (a: number, b: number, metres: number, weight = metres, steps = false) => {
      for (const [x, y] of [[a, b], [b, a]]) extra.set(x, [...(extra.get(x) ?? []), { to: y, metres, weight, steps }]);
    };
    const onEdge = new Map<number, { id: number; t: number }[]>();
    for (const [side, outline] of [[start, from], [end, to]] as const) {
      for (const exit of exits(outline)) {
        const edge = edges[exit.edge];
        const id = end + spots.push(exit.at, exit.wall) - 1;
        // 벽과 길 사이는 실제로 지나갈 수 있는지 모르므로 짧은 쪽을 더 고른다
        join(side, id + 1, 0);
        join(id + 1, id, exit.gap, exit.gap * 3);
        const others = onEdge.get(exit.edge) ?? [];
        for (const other of [{ id: edge.a, t: 0 }, { id: edge.b, t: 1 }, ...others]) {
          const part = Math.abs(other.t - exit.t);
          join(id, other.id, edge.metres * part, edge.weight * part, edge.steps);
        }
        onEdge.set(exit.edge, [...others, { id, t: exit.t }]);
      }
    }

    const cost = new Map([[start, 0]]);
    const back = new Map<number, { from: number; link: Link }>();
    const done = new Set<number>();
    for (;;) {
      let node = -1;
      for (const [id, value] of cost) if (!done.has(id) && (node < 0 || value < cost.get(node)!)) node = id;
      if (node < 0) return null;
      if (node === end) break;
      done.add(node);
      for (const link of [...(links[node] ?? []), ...(extra.get(node) ?? [])]) {
        const next = cost.get(node)! + link.weight;
        if (next >= (cost.get(link.to) ?? Infinity)) continue;
        cost.set(link.to, next);
        back.set(link.to, { from: node, link });
      }
    }

    const route: Route = { points: [], metres: 0, steps: false };
    for (let node = end; node !== start;) {
      const { from: previous, link } = back.get(node)!;
      route.metres += link.metres;
      route.steps ||= link.steps && link.metres > 0;
      if (node !== end) {
        const [x, y] = nodes[node] ?? spots[node - end - 1];
        route.points.unshift([x / campus.width, y / campus.height]);
      }
      node = previous;
    }
    return route;
  };
}

// 보통 걸음(시속 4km)으로 걸리는 시간. 오르막은 자료에 없어 넣지 못했다.
export const walkMinutes = (metres: number) => Math.max(1, Math.round(metres / (4000 / 60)));
// 10m 단위로 어림한 거리
export const roundMetres = (metres: number) => Math.max(10, Math.round(metres / 10) * 10);
