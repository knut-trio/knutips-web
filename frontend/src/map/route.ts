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
const WEIGHT = { path: 1, steps: 1, lane: 1.05, minor: 1.05, street: 1.05, major: 1.25 };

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

// 가장 빠른 길이 맨 앞에 오고, 그 뒤로 다른 쪽으로 가는 길이 온다. 길이 없으면 빈 목록이다.
export type FindRoutes = (from: Point[][], to: Point[][]) => Route[];

const MOST = 3; // 보여 줄 길의 수
const LONGEST = 1.6; // 가장 빠른 길보다 이만큼 넘게 멀면 보여 주지 않는다
const NEAR = 18; // 이 거리(m) 안에서 나란히 가면 같은 길로 본다
const DIFFERENT = 0.45; // 이만큼은 다른 곳을 지나야 다른 길이다

// 점이 path 가까이에 있는지 알려 주는 함수를 만든다. 아주 많이 불러서, 몇 구간씩 묶은 네모 밖이면 바로 넘어간다.
type Near = (p: Point) => boolean;
function nearTo(path: Point[]): Near {
  const groups: { left: number; right: number; top: number; bottom: number; points: Point[] }[] = [];
  for (let i = 0; i < path.length - 1; i += 6) {
    const points = path.slice(i, i + 7);
    const [xs, ys] = [points.map(([x]) => x), points.map(([, y]) => y)];
    groups.push({ left: Math.min(...xs) - NEAR, right: Math.max(...xs) + NEAR, top: Math.min(...ys) - NEAR, bottom: Math.max(...ys) + NEAR, points });
  }
  return ([x, y]) => {
    for (const { left, right, top, bottom, points } of groups) {
      if (x < left || x > right || y < top || y > bottom) continue;
      for (let i = 1; i < points.length; i++) {
        const [ax, ay] = points[i - 1];
        const [dx, dy] = [points[i][0] - ax, points[i][1] - ay];
        const size = dx * dx + dy * dy;
        const t = size ? Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / size)) : 0;
        const [gx, gy] = [ax + dx * t - x, ay + dy * t - y];
        if (gx * gx + gy * gy < NEAR * NEAR) return true;
      }
    }
    return false;
  };
}

// path 가운데 others 의 어느 길과도 떨어져 있는 부분의 비율. 5m 마다 재어 본다.
function newShare(path: Point[], others: Near[]) {
  let [count, apart] = [0, 0];
  path.forEach((b, i) => {
    if (!i) return;
    const parts = Math.ceil(distance(path[i - 1], b) / 5);
    for (let k = 0; k < parts; k++) {
      const p = mix(path[i - 1], b, (k + 0.5) / parts);
      count++;
      if (!others.some((near) => near(p))) apart++;
    }
  });
  return count ? apart / count : 0;
}

// 값이 가장 작은 것부터 꺼내는 줄
function createQueue() {
  const heap: [number, number][] = [];
  const swap = (i: number, j: number) => { [heap[i], heap[j]] = [heap[j], heap[i]]; };
  return {
    push(cost: number, node: number) {
      let i = heap.push([cost, node]) - 1;
      for (let up = (i - 1) >> 1; i > 0 && heap[i][0] < heap[up][0]; up = (i - 1) >> 1) {
        swap(i, up);
        i = up;
      }
    },
    pop() {
      if (!heap.length) return undefined;
      swap(0, heap.length - 1);
      const [, node] = heap.pop()!;
      for (let i = 0; ;) {
        let least = i;
        for (const child of [2 * i + 1, 2 * i + 2]) if (child < heap.length && heap[child][0] < heap[least][0]) least = child;
        if (least === i) return node;
        swap(i, least);
        i = least;
      }
    },
  };
}

export function createRouteFinder(campus: Campus): FindRoutes {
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

    const placeOf = (node: number): Point | undefined => nodes[node] ?? spots[node - end - 1];
    // 도착 건물까지 아무리 짧아도 이만큼은 남았다. 엉뚱한 쪽을 덜 뒤지게 해 준다.
    const walls = to.flat().map(metre);
    const goal = mix([Math.min(...walls.map(([x]) => x)), Math.min(...walls.map(([, y]) => y))], [Math.max(...walls.map(([x]) => x)), Math.max(...walls.map(([, y]) => y))], 0.5);
    const reach = Math.max(...walls.map((wall) => distance(wall, goal)));
    const remaining = (node: number) => {
      const place = placeOf(node);
      return place ? Math.max(0, distance(place, goal) - reach) : 0;
    };
    // 구간마다 나란한 길이 몇 개인지. 다시 찾을 때는 새로 생긴 길만 더 센다.
    const beside = new Map<Link, { seen: number; count: number }>();
    function countBeside(link: Link, middle: Point, used: Near[]) {
      const known = beside.get(link) ?? { seen: 0, count: 0 };
      for (; known.seen < used.length; known.seen++) if (used[known.seen](middle)) known.count++;
      beside.set(link, known);
      return known.count;
    }
    // used 의 길과 나란한 곳은 멀게 쳐서 다른 쪽으로 돌아가게 한다
    function search(used: Near[]) {
      const cost = new Map([[start, 0]]);
      const back = new Map<number, { from: number; link: Link }>();
      const done = new Set<number>();
      const queue = createQueue();
      queue.push(0, start);
      for (let node = queue.pop(); node !== end; node = queue.pop()) {
        if (node === undefined) return null;
        if (done.has(node)) continue;
        done.add(node);
        const here = placeOf(node);
        for (const link of [...(links[node] ?? []), ...(extra.get(node) ?? [])]) {
          if (done.has(link.to)) continue;
          const there = placeOf(link.to);
          const middle = here && there && mix(here, there, 0.5);
          const times = middle ? countBeside(link, middle, used) : 0;
          const next = cost.get(node)! + link.weight * (1 + times * 0.7);
          if (next >= (cost.get(link.to) ?? Infinity)) continue;
          cost.set(link.to, next);
          back.set(link.to, { from: node, link });
          queue.push(next + remaining(link.to), link.to);
        }
      }
      const found = { path: [] as Point[], metres: 0, steps: false };
      for (let node = end; node !== start;) {
        const { from: previous, link } = back.get(node)!;
        found.metres += link.metres;
        found.steps ||= link.steps && link.metres > 0;
        if (node !== end) found.path.unshift(placeOf(node)!);
        node = previous;
      }
      return found;
    }

    const kept: (NonNullable<ReturnType<typeof search>> & { near: Near })[] = [];
    const used: Near[] = [];
    for (let tries = 0; tries < 6 && kept.length < MOST; tries++) {
      const found = search(used);
      if (!found) break;
      const near = nearTo(found.path);
      used.push(near);
      const fits = !kept.length || (found.metres <= kept[0].metres * LONGEST && newShare(found.path, kept.map((route) => route.near)) >= DIFFERENT);
      if (fits) kept.push({ ...found, near });
    }
    return kept
      .sort((a, b) => a.metres - b.metres)
      .map(({ path, metres, steps }) => ({ points: path.map(([x, y]): Point => [x / campus.width, y / campus.height]), metres, steps }));
  };
}

// 걸으면서 길을 다시 찾았을 때, 아까 고른 길(path)과 가장 비슷한 길의 차례
export function closestRoute(campus: Campus, routes: Route[], path: Point[]) {
  const metre = ([x, y]: Point): Point => [x * campus.width, y * campus.height];
  const near = nearTo(path.map(metre));
  const shares = routes.map(({ points }) => newShare(points.map(metre), [near]));
  return shares.indexOf(Math.min(...shares));
}

// 보통 걸음(시속 4km)으로 걸리는 시간. 오르막은 자료에 없어 넣지 못했다.
export const walkMinutes = (metres: number) => Math.max(1, Math.round(metres / (4000 / 60)));
// 10m 단위로 어림한 거리
export const roundMetres = (metres: number) => Math.max(10, Math.round(metres / 10) * 10);
