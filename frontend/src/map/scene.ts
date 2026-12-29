// 캠퍼스 지도를 캔버스에 그린다. 건물은 실제 윤곽(OpenStreetMap)을 층수만큼 세워 그린다.
import type { Campus, Point } from '../lib/data';

export type SceneBuilding = { id: string; code?: string; name: string; floors: number };
export type View = { x: number; y: number; zoom: number; angle: number; pitch: number };
// 화면에 그린 건물. 눌린 곳이 어느 건물인지 찾을 때 쓴다.
export type Hit = { id: string; shapes: Point[][]; label?: [number, number, number, number] };

// 색 값은 tokens.css 의 --map-이름 에 있다
const COLORS = [
  'ground', 'grid', 'water', 'water-line', 'bank', 'land', 'land-line', 'green', 'green-line', 'parking', 'walk', 'road', 'road-line',
  'shade', 'trunk', 'leaf', 'leaf-light', 'wall-line', 'window', 'roof', 'roof-line',
  'dorm-left', 'dorm-right', 'dorm-rim', 'study-left', 'study-right', 'study-rim', 'office-left', 'office-right', 'office-rim',
  'life-left', 'life-right', 'life-rim', 'field', 'field-line', 'field-inside', 'field-mark',
  'on-left', 'on-right', 'on-window', 'on-roof', 'on-rim', 'on-line', 'tag', 'tag-line', 'tag-text', 'route', 'route-edge', 'route-other', 'me', 'me-edge',
] as const;
type Color = (typeof COLORS)[number];
export type Look = { color: Record<Color, string>; tagOn: string; tagOnText: string; font: string };

export function readLook(element: Element): Look {
  const style = getComputedStyle(element);
  const value = (name: string) => style.getPropertyValue(name).trim();
  return {
    color: Object.fromEntries(COLORS.map((name) => [name, value(`--map-${name}`)])) as Record<Color, string>,
    tagOn: value('--color-brand'),
    tagOnText: value('--color-on-brand'),
    font: style.fontFamily,
  };
}

type Kind = 'dorm' | 'study' | 'office' | 'life' | 'field';
const KIND: Record<string, Kind> = {
  w10: 'dorm', w11: 'dorm', w13: 'dorm', e3: 'dorm', e16: 'dorm', e8: 'office', e18: 'office', w20: 'office',
  e6: 'life', w2: 'life', w6: 'life', w15: 'life', w3: 'field', w19: 'field',
};
// 이름표가 겹칠 때 먼저 보여 줄 건물
const IMPORTANT = new Set(['w20', 'e8', 'e6', 'w5', 'e5', 'w10', 'e16', 'w19', 'e17']);

// 자료의 0~1 좌표를 캠퍼스 한가운데가 (0, 0)인 지도 단위로 바꾼다
const UNIT = 0.68;
const MIDDLE = [0.523, 0.455];

export const clampZoom = (zoom: number) => Math.min(3.5, Math.max(0.65, zoom));
export const modeView = (mode: 2 | 3) => (mode === 3 ? { angle: -0.28, pitch: 0.68 } : { angle: 0, pitch: 1 });
// 2D 는 세로로 눌리지 않아 더 길다. 조금 멀리서 봐야 캠퍼스가 다 들어온다.
export const FLAT_ZOOM = 0.8;
export const homeView = (mode: 2 | 3): View => ({ x: 0, y: 0, zoom: mode === 2 ? FLAT_ZOOM : 1, ...modeView(mode) });

const scaleOf = (view: View, width: number, height: number) => Math.min(width / 700, height / 530) * view.zoom;

// 점들이 화면에 다 들어오는 위치와 배율
export function fitView(points: Point[], { angle, pitch }: Pick<View, 'angle' | 'pitch'>, width: number, height: number): View {
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  const xs = points.map(([x, y]) => x * cos - y * sin);
  const ys = points.map(([x, y]) => (x * sin + y * cos) * pitch);
  const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  // 건물 이름표와 지도 단추에 가리지 않게 가장자리를 비운다
  const edge = { left: 45, right: 85, top: 110, bottom: 60 };
  const unit = Math.min(width / 700, height / 530);
  const zoom = clampZoom(Math.min((width - edge.left - edge.right) / (right - left + 1), (height - edge.top - edge.bottom) / (bottom - top + 1)) / unit);
  const x = (left + right) / 2 + (edge.right - edge.left) / 2 / (unit * zoom);
  const y = ((top + bottom) / 2 + (edge.bottom - edge.top) / 2 / (unit * zoom)) / pitch;
  return { x: x * cos + y * sin, y: y * cos - x * sin, zoom, angle, pitch };
}

// 화면에서 끈 거리만큼 보는 위치를 옮긴다
export function pan(view: View, dx: number, dy: number, width: number, height: number): View {
  const scale = scaleOf(view, width, height);
  const [cos, sin] = [Math.cos(view.angle), Math.sin(view.angle)];
  return {
    ...view,
    x: view.x - (dx / scale) * cos - (dy / scale / view.pitch) * sin,
    y: view.y + (dx / scale) * sin - (dy / scale / view.pitch) * cos,
  };
}

function inside([x, y]: Point, ring: Point[]) {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [[xi, yi], [xj, yj]] = [ring[i], ring[j]];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

// 찻길의 너비(지도 단위)
const ROAD_WIDTH = { major: 10.5, street: 7.5, minor: 5, lane: 3.4 };
const TREE_HEIGHT = 6;
type Road = Campus['roads'][number];
type CarRoad = Road & { kind: keyof typeof ROAD_WIDTH };
const isCarRoad = (road: Road): road is CarRoad => road.kind in ROAD_WIDTH;

function gapTo([x, y]: Point, line: Point[]) {
  let least = Infinity;
  for (let i = 1; i < line.length; i++) {
    const [ax, ay] = line[i - 1];
    const [dx, dy] = [line[i][0] - ax, line[i][1] - ay];
    const size = dx * dx + dy * dy;
    const t = size ? Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / size)) : 0;
    least = Math.min(least, Math.hypot(ax + dx * t - x, ay + dy * t - y));
  }
  return least;
}

// 녹지 안에 심는 장식용 나무. 실제 나무 위치가 아니며 늘 같은 자리에 그린다.
// 회전교차로 같은 찻길이 나무에 가리지 않게, 길 위와 길 바로 앞에는 심지 않는다.
function plant(greens: Point[][], roads: CarRoad[]) {
  const { angle, pitch } = modeView(3);
  const hidesRoad = ([x, y]: Point, size: number) => [0, TREE_HEIGHT / pitch].some((up) => {
    const spot: Point = [x - Math.sin(angle) * up, y - Math.cos(angle) * up];
    return roads.some(({ kind, points }) => gapTo(spot, points) < ROAD_WIDTH[kind] / 2 + size + 1);
  });
  let seed = 61;
  const random = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  const trees: [number, number, number][] = [];
  for (const green of greens) {
    const [xs, ys] = [green.map((p) => p[0]), green.map((p) => p[1])];
    const [left, top] = [Math.min(...xs), Math.min(...ys)];
    const [width, height] = [Math.max(...xs) - left, Math.max(...ys) - top];
    for (let i = 0, planted = 0; i < 40 && planted < 8; i++) {
      const spot: Point = [left + random() * width, top + random() * height];
      const size = 3 + random() * 3;
      if (!inside(spot, green) || hidesRoad(spot, size)) continue;
      trees.push([...spot, size]);
      planted++;
    }
  }
  return trees.sort((a, b) => a[1] - b[1]);
}

export type Scene = ReturnType<typeof createScene>;

// 움직일 때마다 다시 계산하지 않도록 좌표를 미리 바꿔 둔다
export function createScene(campus: Campus, buildings: SceneBuilding[]) {
  const at = (p: number[]): Point => [(p[0] - MIDDLE[0]) * campus.width * UNIT, (p[1] - MIDDLE[1]) * campus.height * UNIT];
  const greens = campus.greens.map((ring) => ring.map(at));
  const roads = campus.roads.map((road) => ({ ...road, points: road.points.map(at) }));
  return {
    at,
    land: campus.land.map((ring) => ring.map(at)),
    water: campus.water.map((ring) => ring.map(at)),
    greens,
    parking: campus.parking.map((ring) => ring.map(at)),
    trees: plant(greens, roads.filter(isCarRoad)),
    roads,
    buildings: buildings.flatMap((building) => {
      const shape = campus.buildings[building.id];
      return shape ? [{ ...building, center: at([shape.x, shape.y]), rings: shape.outline.map((ring) => ring.map(at)) }] : [];
    }),
  };
}

// 내 위치(지도 단위의 점)와 바라보는 방향(북쪽이 0, 동쪽이 90). 나침반이 없으면 방향은 null
export type Me = { at: Point; heading: number | null };

// marked: 강조할 건물과 그 위에 적을 말, routes: 걷는 길들(지도 단위의 점), chosen: 그 가운데 고른 길의 차례
type Options = { marked: Map<string, string>; highlighted: Set<string> | null; routes: Point[][]; chosen: number; me: Me | null; look: Look };
// 눌린 곳을 찾을 때 쓰는, 화면에 그린 자리
export type Drawn = { buildings: Hit[]; routes: Point[][] };

export function drawScene(ctx: CanvasRenderingContext2D, width: number, height: number, view: View, scene: Scene, { marked, highlighted, routes, chosen, me, look }: Options): Drawn {
  const { color } = look;
  const scale = scaleOf(view, width, height);
  const [cos, sin] = [Math.cos(view.angle), Math.sin(view.angle)];
  const flat = view.pitch > 0.95;

  // 지도 단위의 점과 높이 z 를 화면의 점으로 바꾼다
  const project = ([x, y]: Point, z = 0): Point => {
    const [dx, dy] = [x - view.x, y - view.y];
    return [width / 2 + (dx * cos - dy * sin) * scale, height / 2 + (dx * sin + dy * cos) * view.pitch * scale - z * scale];
  };
  const flatten = (points: Point[]) => points.map((p) => project(p));
  const trace = (points: Point[], close: boolean) => {
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    if (close) ctx.closePath();
  };
  const stroke = (style: string, lineWidth: number) => {
    ctx.strokeStyle = style;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  };
  const poly = (points: Point[], fill: string, line?: string, lineWidth = 1) => {
    trace(points, true);
    ctx.fillStyle = fill;
    ctx.fill();
    if (line) stroke(line, lineWidth);
  };
  const line = (points: Point[], style: string, lineWidth: number) => {
    trace(points, false);
    stroke(style, lineWidth);
  };
  const disc = (x: number, y: number, rx: number, ry: number, fill: string) => {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
  };
  const tag = (text: string, x: number, y: number, w: number, h: number, radius: number, on: boolean) => {
    ctx.beginPath();
    ctx.roundRect(x - w / 2, y - h / 2, w, h, radius);
    ctx.fillStyle = on ? look.tagOn : color.tag;
    ctx.fill();
    if (!on) stroke(color['tag-line'], 1);
    ctx.fillStyle = on ? look.tagOnText : color['tag-text'];
    ctx.fillText(text, x, y + 0.5);
  };

  function drawGround() {
    ctx.fillStyle = color.ground;
    ctx.fillRect(0, 0, width, height);
    for (let k = -880; k <= 880; k += 44) {
      line([project([k, -880]), project([k, 880])], color.grid, 0.7);
      line([project([-880, k]), project([880, k])], color.grid, 0.7);
    }
    for (const ring of scene.water) {
      const points = flatten(ring);
      trace(points, true);
      stroke(color.bank, 16 * scale);
      poly(points, color.water, color['water-line'], 5 * scale);
    }
    for (const ring of scene.land) poly(flatten(ring), color.land, color['land-line'], 1.3 * scale);
    for (const ring of scene.greens) poly(flatten(ring), color.green, color['green-line'], 0.5 * scale);
    for (const ring of scene.parking) poly(flatten(ring), color.parking, color['green-line'], 0.5 * scale);

    const roads = scene.roads.map((road) => ({ ...road, points: flatten(road.points) }));
    // 회전교차로 가운데 섬
    for (const { round, points } of roads) if (round) poly(points, color.green, color['green-line'], 0.5 * scale);
    const walks = roads.filter(({ kind }) => kind === 'path' || kind === 'steps');
    const cars = roads.filter(isCarRoad);
    for (const { points } of walks) line(points, color.walk, 1.6 * scale);
    for (const { kind, points } of cars) line(points, color['road-line'], (ROAD_WIDTH[kind] + 2.4) * scale);
    for (const { kind, points } of cars) line(points, color.road, ROAD_WIDTH[kind] * scale);
  }

  // 처음과 마지막 구간은 건물과 길 사이라서 점선으로 그린다
  const paths = routes.map((route) => flatten(route));
  function drawRoutes() {
    // 고른 길이 다른 길 위에 오게 마지막에 그린다
    for (const points of [...paths.filter((_, index) => index !== chosen), ...paths.slice(chosen, chosen + 1)]) {
      const tone = points === paths[chosen] ? color.route : color['route-other'];
      line(points.slice(1, -1), color['route-edge'], 9);
      line(points.slice(1, -1), tone, 5);
      ctx.setLineDash([1, 7]);
      line(points.slice(0, 2), tone, 4);
      line(points.slice(-2), tone, 4);
      ctx.setLineDash([]);
    }
  }

  function drawTrees() {
    for (const [x, y, size] of scene.trees) {
      const [base, top] = [project([x, y]), project([x, y], flat ? 0 : TREE_HEIGHT)];
      disc(base[0] + 2 * scale, base[1] + 2 * scale, size * 1.1 * scale, size * 0.55 * scale, color.shade);
      line([base, top], color.trunk, 1.3 * scale);
      disc(top[0], top[1] - scale, size * scale, size * scale, color.leaf);
      disc(top[0] - 1.4 * scale, top[1] - 2 * scale, size * 0.68 * scale, size * 0.68 * scale, color['leaf-light']);
    }
  }

  function drawWindows([a, b]: [Point, Point], tall: number, floors: number, on: boolean) {
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (scale <= 0.45 || length < 5) return;
    const columns = Math.max(1, Math.min(12, Math.round(length / 7)));
    const spot = (t: number, z: number) => project([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], z);
    for (let row = 0; row < floors; row++) {
      const [z1, z2] = [(tall * (row + 0.23)) / floors, (tall * (row + 0.72)) / floors];
      for (let column = 0; column < columns; column++) {
        const [t1, t2] = [(column + 0.17) / columns, (column + 0.78) / columns];
        poly([spot(t1, z1), spot(t2, z1), spot(t2, z2), spot(t1, z2)], on ? color['on-window'] : color.window);
      }
    }
  }

  function drawBuilding({ id, floors, center, rings }: Scene['buildings'][number]) {
    const on = marked.has(id);
    const kind = KIND[id] ?? 'study';
    const tall = flat ? 0 : kind === 'field' ? 2 : (floors || 1) * 2.6 + 3;
    const hit: Hit = { id, shapes: [] };
    ctx.globalAlpha = highlighted && !highlighted.has(id) && !on ? 0.35 : 1;
    for (const ring of rings) {
      const front = flatten(ring);
      const roof = ring.map((p) => project(p, tall));
      hit.shapes.push(front, roof);
      poly(front.map(([x, y]): Point => [x + 5 * scale, y + 4 * scale]), color.shade);
      if (kind === 'field') {
        poly(front, color.field, on ? color['on-line'] : color['field-line'], on ? 2.5 : 1.5);
        poly(ring.map((p) => project([center[0] + (p[0] - center[0]) * 0.74, center[1] + (p[1] - center[1]) * 0.74])), color['field-inside'], color['field-mark']);
        continue;
      }
      // 돌려 보아도 앞에서 보이는 벽만 먼 것부터 그린다
      const next = (i: number) => (i + 1) % front.length;
      const area = front.reduce((sum, [x, y], i) => sum + x * front[next(i)][1] - front[next(i)][0] * y, 0);
      const walls = (flat ? [] : front)
        .map((_, i) => (area > 0 ? [next(i), i] : [i, next(i)]))
        .filter(([i, j]) => front[j][0] - front[i][0] > 0.05)
        .sort((a, b) => front[a[0]][1] + front[a[1]][1] - front[b[0]][1] - front[b[1]][1]);
      for (const [i, j] of walls) {
        const side = front[j][1] > front[i][1] ? 'left' : 'right';
        const wall = [front[i], front[j], roof[j], roof[i]];
        hit.shapes.push(wall);
        poly(wall, color[`${on ? 'on' : kind}-${side}`], color['wall-line'], 0.7 * scale);
        drawWindows([ring[i], ring[j]], tall, Math.max(1, floors), on);
      }
      poly(roof, on ? color['on-roof'] : color.roof);
      // 지붕 안쪽에만 굵은 테두리를 남긴다
      ctx.save();
      trace(roof, true);
      ctx.clip();
      stroke(on ? color['on-rim'] : color[`${kind}-rim`], 9 * scale);
      ctx.restore();
      trace(roof, true);
      stroke(on ? color['on-line'] : color['roof-line'], on ? 1.6 : 1);
    }
    ctx.globalAlpha = 1;
    return { hit, on, top: project(center, tall + 1) };
  }

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  drawGround();
  drawRoutes();
  drawTrees();
  const drawn = [...scene.buildings]
    .sort((a, b) => project(a.center)[1] - project(b.center)[1])
    .map((building) => ({ building, ...drawBuilding(building) }));

  // 건물 뒤로 지나가는 길도 비쳐 보이게 한다
  ctx.globalAlpha = 0.55;
  drawRoutes();
  ctx.globalAlpha = 1;

  // 건물 번호. 겹치면 중요한 건물의 것만 남긴다.
  const size = Math.min(13, Math.max(10, 11 * scale));
  ctx.font = `700 ${size}px ${look.font}`;
  const taken: number[][] = [];
  const rank = ({ building: { id }, on }: (typeof drawn)[number]) => (on ? 4 : 0) + (highlighted?.has(id) ? 2 : 0) + (IMPORTANT.has(id) ? 1 : 0);
  for (const item of [...drawn].sort((a, b) => rank(b) - rank(a))) {
    const { building: { code }, on, top: [x, y], hit } = item;
    if (!code || x < 0 || x > width || y < 0 || y > height) continue;
    const [w, h] = [ctx.measureText(code).width + 10, size + 6];
    const box: [number, number, number, number] = [x - w / 2 - 1, y - h / 2 - 1, w + 2, h + 2];
    if (!on && taken.some((p) => box[0] < p[0] + p[2] && box[0] + box[2] > p[0] && box[1] < p[1] + p[3] && box[1] + box[3] > p[1])) continue;
    taken.push(box);
    hit.label = box;
    tag(code, x, y, w, h, 5, on);
  }

  // 고른 건물의 이름
  ctx.font = `700 14px ${look.font}`;
  const names: { x: number; y: number; w: number }[] = [];
  for (const { building: { id }, top } of drawn) {
    const text = marked.get(id);
    if (!text) continue;
    const w = Math.min(width - 14, ctx.measureText(text).width + 22);
    const x = Math.max(7 + w / 2, Math.min(width - 7 - w / 2, top[0]));
    let y = Math.max(45, top[1] - 27);
    // 가까운 두 건물의 이름이 겹치면 아래쪽 건물의 것을 더 내린다
    if (names.some((other) => Math.abs(other.x - x) < (other.w + w) / 2 && Math.abs(other.y - y) < 29)) y = top[1] + 27;
    names.push({ x, y, w });
    tag(text, x, y, w, 27, 9, true);
  }
  // 내 위치는 이름표에도 가려지지 않게 맨 위에 그린다
  if (me) {
    const [x, y] = project(me.at);
    const shape = (path: () => void) => {
      ctx.beginPath();
      path();
      ctx.closePath();
      ctx.lineWidth = 5;
      ctx.strokeStyle = color['me-edge'];
      ctx.stroke();
      ctx.fillStyle = color.me;
      ctx.fill();
    };
    if (me.heading !== null) {
      // 지도를 돌리거나 눕혀도 땅에서 가리키는 방향이 맞게 한다
      const turn = (me.heading * Math.PI) / 180;
      const [tx, ty] = project([me.at[0] + Math.sin(turn), me.at[1] - Math.cos(turn)]);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.atan2(ty - y, tx - x));
      shape(() => { ctx.moveTo(21, 0); ctx.lineTo(8, -8); ctx.lineTo(8, 8); });
      ctx.restore();
    }
    shape(() => ctx.arc(x, y, 7, 0, Math.PI * 2));
  }
  return { buildings: drawn.map(({ hit }) => hit), routes: paths };
}

// 누른 자리에서 가장 가까운 길의 차례. 손가락으로 누르기 쉽게 선보다 넓게 보고, 겹친 곳은 이미 고른 길로 본다.
export function findPath(paths: Point[][], [x, y]: Point, chosen: number): number | null {
  const gaps = paths.map((path) => Math.min(...path.slice(1).map(([bx, by], i) => {
    const [ax, ay] = path[i];
    const [dx, dy] = [bx - ax, by - ay];
    const size = dx * dx + dy * dy;
    const t = size ? Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / size)) : 0;
    return Math.hypot(ax + dx * t - x, ay + dy * t - y);
  })));
  const least = Math.min(...gaps);
  if (!(least <= 14)) return null;
  return gaps[chosen] < least + 3 ? chosen : gaps.indexOf(least);
}

// 이름표를 먼저 보고, 없으면 앞에 있는 건물부터 찾는다
export function findHit(hits: Hit[], [x, y]: Point): string | null {
  const front = hits.toReversed();
  const label = front.find(({ label: box }) => box && x >= box[0] && x <= box[0] + box[2] && y >= box[1] && y <= box[1] + box[3]);
  return (label ?? front.find(({ shapes }) => shapes.some((ring) => inside([x, y], ring))))?.id ?? null;
}

// 화면 크기와 배율에 맞춘 그리기 도구
export function prepare(canvas: HTMLCanvasElement) {
  const { width, height } = canvas.getBoundingClientRect();
  const ctx = canvas.getContext('2d');
  if (!ctx || width < 2) return null;
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  const [w, h] = [Math.round(width * ratio), Math.round(height * ratio)];
  if (canvas.width !== w || canvas.height !== h) Object.assign(canvas, { width: w, height: h });
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  return { ctx, width, height };
}
