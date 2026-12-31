// 사과마을의 3D 모양: 둥근 찰흙 조각을 붙여 만든다. 한 칸의 너비가 1 이고 앞은 +z 다.
import {
  BoxGeometry, BufferAttribute, BufferGeometry, CapsuleGeometry, Color, CylinderGeometry, Euler, ExtrudeGeometry, Group, Matrix4, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, Quaternion, Shape, SphereGeometry, TorusGeometry, Vector2, Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { COLS, ROWS, YARD, land } from '../lib/village';
import type { ItemId, OutfitId, Season, Wear } from '../lib/village';

type Triple = [number, number, number];
type Paint = string | ((x: number, y: number, z: number) => Color);

const RED = '#b3263f';
const BROWN = '#9a6142';
const CREAM = '#ffe9d0';
const WHITE = '#fffaf0';
const YELLOW = '#f2b233';
const WOOD = '#c98f5c';
const WOOD_DARK = '#8a553a';
const TEAL = '#3f8586';
const APPLE = '#dd3f3c';
const LEAF = '#86b84a';
const LIGHT = '#ffd98a';

// 계절마다 바뀌는 색
export const SEASONS = {
  spring: { grass: '#b5d58c', soil: '#c99a72', leaves: ['#f7bccb', '#fbd3dc', '#f2a9bd'], flowers: ['#f7a8bd', '#fff3c4', '#c9a7e0'], falling: '#ffc4d3' },
  summer: { grass: '#9fce7c', soil: '#c4936a', leaves: ['#74ab58', '#8cc069', '#619a4d'], flowers: ['#ff9c8a', '#ffd45e', '#8fc1ec'], falling: '#fff0a0' },
  autumn: { grass: '#d3c47e', soil: '#b98560', leaves: ['#e5974a', '#eeb258', '#d3743f'], flowers: ['#f0a04b', '#e6715c', '#fbe3a1'], falling: '#e8964a' },
  winter: { grass: '#e4ecf3', soil: '#b99a86', leaves: ['#8fb39a', '#a5c4ac', '#7ba38a'], flowers: ['#e3677a', '#ffffff', '#b9d5ea'], falling: '#ffffff' },
} as const satisfies Record<Season, unknown>;

export const clayMaterial = new MeshStandardMaterial({ vertexColors: true, roughness: 0.88 });
// 창문과 등불. 밤에는 scene.ts 가 더 밝게 바꾼다
export const lightMaterial = new MeshBasicMaterial({ vertexColors: true });

// 작은 공일수록 성글게 만든다. 눈으로는 같아 보이고 휴대폰에서 훨씬 가볍다
const ball = new SphereGeometry(1, 22, 15);
const smallBall = new SphereGeometry(1, 12, 9);
const tinyBall = new SphereGeometry(1, 7, 5);

// 조각을 모아 한 덩어리로 굽는다. 그래야 물건이 많아도 휴대폰에서 가볍다
function clay() {
  const solid: BufferGeometry[] = [];
  const lit: BufferGeometry[] = [];

  function add(source: BufferGeometry, paint: Paint, at: Triple, size: Triple = [1, 1, 1], turn: Triple = [0, 0, 0], glows = false) {
    const geometry = source.index ? source.toNonIndexed() : source.clone();
    geometry.deleteAttribute('uv');
    geometry.applyMatrix4(new Matrix4().compose(new Vector3(...at), new Quaternion().setFromEuler(new Euler(...turn)), new Vector3(...size)));
    const { position } = geometry.attributes;
    const colors = new Float32Array(position.count * 3);
    const flat = typeof paint === 'string' ? new Color(paint) : null;
    for (let i = 0; i < position.count; i++) {
      (flat ?? (paint as Exclude<Paint, string>)(position.getX(i), position.getY(i), position.getZ(i))).toArray(colors, i * 3);
    }
    geometry.setAttribute('color', new BufferAttribute(colors, 3));
    (glows ? lit : solid).push(geometry);
  }

  return {
    add,
    ball: (paint: Paint, at: Triple, size: Triple | number, turn?: Triple) => {
      const sizes: Triple = typeof size === 'number' ? [size, size, size] : size;
      const widest = Math.max(...sizes);
      add(widest < 0.09 ? tinyBall : widest < 0.3 ? smallBall : ball, paint, at, sizes, turn);
    },
    box: (paint: Paint, at: Triple, size: Triple, round = 0.04, turn?: Triple, glows?: boolean) => add(new RoundedBoxGeometry(...size, Math.min(...size) < 0.13 ? 1 : 3, round), paint, at, undefined, turn, glows),
    rod: (paint: Paint, at: Triple, radius: number, height: number, turn?: Triple, top = radius) => add(new CylinderGeometry(top, radius, height, radius < 0.05 ? 8 : 16), paint, at, undefined, turn),
    pill: (paint: Paint, at: Triple, radius: number, length: number, turn?: Triple) => add(new CapsuleGeometry(radius, length, 4, 10), paint, at, undefined, turn),
    ring: (paint: Paint, at: Triple, radius: number, tube: number, size?: Triple, turn?: Triple) => add(new TorusGeometry(radius, tube, 8, 24), paint, at, size, turn),
    bake() {
      const group = new Group();
      for (const [parts, material] of [[solid, clayMaterial], [lit, lightMaterial]] as const) {
        if (!parts.length) continue;
        const mesh = new Mesh(mergeGeometries(parts), material);
        mesh.castShadow = mesh.receiveShadow = material === clayMaterial;
        group.add(mesh);
      }
      return group;
    },
  };
}

// 위에서 보면 모서리가 둥근 판. 윗면이 y = 0 이다
function slab(width: number, depth: number, height: number, corner: number, soft: number) {
  const [w, d, r] = [width / 2 - soft, depth / 2 - soft, corner];
  const outline = new Shape().moveTo(-w + r, -d).lineTo(w - r, -d).quadraticCurveTo(w, -d, w, -d + r).lineTo(w, d - r).quadraticCurveTo(w, d, w - r, d)
    .lineTo(-w + r, d).quadraticCurveTo(-w, d, -w, d - r).lineTo(-w, -d + r).quadraticCurveTo(-w, -d, -w + r, -d);
  return new ExtrudeGeometry(outline, { depth: height - soft * 2, bevelSize: soft, bevelThickness: soft, bevelSegments: 5, curveSegments: 10 })
    .rotateX(Math.PI / 2).translate(0, -soft, 0);
}

function appleShape(c: ReturnType<typeof clay>, [x, y, z]: Triple, size: number) {
  c.ball(APPLE, [x, y, z], [size, size * 0.9, size]);
  c.rod(WOOD_DARK, [x, y + size, z], size * 0.1, size * 0.5);
  c.ball(LEAF, [x + size * 0.38, y + size * 1.1, z], [size * 0.4, size * 0.12, size * 0.2], [0, 0, 0.4]);
}

export function apple() {
  const c = clay();
  appleShape(c, [0, 0, 0], 0.13);
  return c.bake();
}

// ── 누티 ── 원화의 비율(키 5.9)로 만든 뒤 한 칸에 맞게 줄인다

// 얼굴에서 갈색 이마와 크림색 볼이 나뉘는 높이
function browLine(x: number) {
  const a = Math.abs(x);
  const edge = Math.max(0, 1 - (x / 1.45) ** 2);
  return -0.31 + (0.346 + 0.124 * Math.exp(-((x / 0.447) ** 2)) - 0.066 * Math.exp(-(((a - 0.562) / 0.179) ** 2))) * edge ** 0.53;
}
const brow = new Color(BROWN);
const muzzle = new Color(CREAM);
const blush = new Color('#ff8f80');
function facePaint(x: number, y: number) {
  const above = Math.min(1, Math.max(0, (y - browLine(x)) / 0.05 + 0.5));
  const cheek = 0.75 * Math.exp(-(((Math.abs(x) - 0.92) / 0.24) ** 2) - (((y + 0.3) / 0.2) ** 2));
  return muzzle.clone().lerp(blush, cheek).lerp(brow, above);
}
const faceDepth = (x: number, y: number) => 0.65 + 1.05 * Math.sqrt(Math.max(0, 1 - (x / 1.45) ** 2 - (y + 0.25) ** 2));

export type Nuti = { group: Group; head: Group; arms: Group[]; legs: Group[] };

// 옷마다 몸통, 밑단, 소매의 색
const stripes: Paint = (_x, y) => new Color(Math.sin(y * 13) > 0 ? '#3f8586' : WHITE);
const TOPS: Partial<Record<OutfitId, [Paint, string, string]>> = {
  stripe: [stripes, WHITE, WHITE],
  overalls: [CREAM, '#5b7fa8', CREAM],
  varsity: ['#34507f', CREAM, CREAM],
  padding: ['#565c6e', '#565c6e', '#565c6e'],
};

export function nuti({ top, hat, extra }: Wear = {}): Nuti {
  const [cloth, hem, sleeve] = (top && TOPS[top]) ?? [RED, RED, RED];
  const group = new Group();
  const inside = new Group();
  inside.scale.setScalar(0.27);
  group.add(inside);
  const part = (c: ReturnType<typeof clay>, at: Triple) => {
    const baked = c.bake();
    baked.position.set(...at);
    inside.add(baked);
    return baked;
  };

  const h = clay();
  h.ball(RED, [0, 0, 0], [1.87, 1.46, 1.5]);
  h.add(new SphereGeometry(1, 72, 48), facePaint, [0, -0.25, 0.65], [1.45, 1, 1.05]);
  for (const side of [-1, 1]) {
    h.ring(RED, [side * 1.5, 0.42, 0.72], 0.2, 0.1, undefined, [0, side * 0.9, 0]);
    const eye = faceDepth(0.613, 0.064);
    h.ball('#2e1712', [side * 0.613, 0.064, eye], [0.17, 0.17, 0.1]);
    h.ball('#ffffff', [side * 0.613 - 0.04, 0.13, eye + 0.09], 0.045);
    for (const [y, tilt] of [[-0.2, 0.16], [-0.38, -0.12]]) h.pill('#4a2519', [side * 1.33, y, faceDepth(1.2, y) + 0.05], 0.03, 0.42, [0, 0, Math.PI / 2 + side * tilt]);
  }
  h.ball('#4a2519', [0, 0.02, faceDepth(0, 0.02) + 0.04], [0.16, 0.1, 0.09]);
  h.ball('#7a1c26', [0, -0.36, faceDepth(0, -0.36) - 0.02], [0.27, 0.27, 0.06]);
  h.ball('#ff8b86', [0, -0.45, faceDepth(0, -0.45) + 0.02], [0.18, 0.15, 0.05]);
  h.ball(CREAM, [0, -0.1, faceDepth(0, -0.1) - 0.02], [0.34, 0.11, 0.08]); // 입 위를 덮어 웃는 모양으로 만든다
  if (hat !== 'beret' && hat !== 'beanie') {
    h.pill('#6e3a22', [0.02, 1.62, 0], 0.17, 0.32, [0, 0, 0.22]);
    h.ball('#8cc63f', [0.68, 1.72, 0.08], [0.58, 0.14, 0.3], [0.2, 0, 0.38]);
  }
  if (hat === 'beret') {
    h.ball('#3d6b5c', [0.3, 1.24, 0.05], [1.62, 0.46, 1.42], [0.12, 0, -0.2]);
    h.ball('#345c4f', [0.1, 1.02, 0.08], [1.4, 0.34, 1.24], [0.12, 0, -0.12]);
    h.pill('#345c4f', [0.42, 1.72, 0.02], 0.09, 0.16);
  }
  if (hat === 'beanie') {
    h.ball('#f3dfb8', [0, 0.62, -0.02], [1.8, 1.16, 1.46]);
    h.ring('#e6c78f', [0, 0.62, 0.02], 1, 0.13, [1.8, 1.46, 1.6], [Math.PI / 2 - 0.08, 0, 0]);
    h.ball(WHITE, [0, 1.86, -0.04], 0.42);
  }
  if (hat === 'flower') for (let k = 0; k < 12; k++) {
    const angle = (k / 12) * Math.PI * 2;
    const [x, y, z] = [Math.cos(angle) * 1.52, 0.96 + Math.sin(angle) * -0.06, Math.sin(angle) * 1.24];
    h.ball('#7bb661', [x, y - 0.08, z], [0.3, 0.1, 0.28]);
    h.ball(['#ffc1d0', '#fff3c4', '#d9b8ea'][k % 3], [x * 1.03, y + 0.06, z * 1.03], [0.27, 0.2, 0.27]);
    h.ball(YELLOW, [x * 1.13, y + 0.14, z * 1.13], 0.1);
  }
  if (hat === 'headphones') {
    h.add(new TorusGeometry(1, 0.075, 8, 28, Math.PI), '#4d4a58', [0, 0.1, 0.05], [1.95, 1.62, 1.6]);
    for (const side of [-1, 1]) {
      h.ball('#4d4a58', [side * 1.9, 0, 0.1], [0.24, 0.52, 0.5]);
      h.ball(YELLOW, [side * 2.04, 0, 0.1], [0.17, 0.34, 0.33]);
    }
  }
  if (extra === 'glasses') {
    for (const side of [-1, 1]) h.ring('#5a3420', [side * 0.613, 0.05, faceDepth(0.613, 0.064) + 0.14], 0.34, 0.05, undefined, [0, side * 0.28, 0]);
    h.pill('#5a3420', [0, 0.1, faceDepth(0, 0.1) + 0.1], 0.045, 0.42, [0, 0, Math.PI / 2]);
  }
  if (extra === 'ribbon') {
    for (const side of [-1, 1]) h.ball('#ff8fa6', [-1.12 + side * 0.33, 1.02 - side * 0.12, 1.02], [0.36, 0.27, 0.16], [0, -0.5, side * -0.35]);
    h.ball('#e56a86', [-1.12, 1.02, 1.12], [0.16, 0.17, 0.14]);
  }
  const head = part(h, [0, 3.955, 0.06]);
  head.rotation.x = -0.34; // 위에서 내려다봐도 얼굴이 보이게 고개를 든다

  const b = clay();
  b.ball(BROWN, [0, 1.16, -0.07], [1.12, 0.6, 0.8]);
  b.add(top === 'stripe' ? new SphereGeometry(1, 24, 40) : ball, cloth, [0, 1.98, 0], [1.24, 1.06, 0.95]);
  b.ring(hem, [0, 1.22, 0], 1.02, 0.17, [1, 0.8, 1], [Math.PI / 2, 0, 0]);
  if (top === 'overalls') {
    b.ball(hem, [0, 1.46, 0], [1.24, 0.68, 0.98]);
    b.box(hem, [0, 2.06, 0.82], [0.96, 0.7, 0.3], 0.1, [-0.2, 0, 0]);
    b.box('#4c6d93', [0, 2.02, 0.99], [0.44, 0.3, 0.08], 0.03, [-0.2, 0, 0]);
    for (const side of [-1, 1]) b.ball(YELLOW, [side * 0.36, 2.32, 0.9], 0.08);
  }
  if (top === 'varsity') {
    b.box(CREAM, [0, 1.92, 0.92], [0.16, 1.1, 0.12], 0.05, [-0.05, 0, 0]);
    for (const y of [1.55, 1.9, 2.25]) b.ball('#34507f', [0, y, 1.0], 0.07);
    b.ring(CREAM, [0, 2.78, 0], 0.72, 0.14, [1, 0.85, 1], [Math.PI / 2, 0, 0]);
  }
  if (top === 'padding') for (const [y, wide] of [[1.12, 1.2], [1.52, 1.34], [1.94, 1.35], [2.36, 1.2]]) b.ball(cloth, [0, y, 0], [wide, 0.3, wide * 0.79]);
  if (extra === 'scarf') {
    b.ring('#f2b233', [0, 2.72, 0.12], 1.02, 0.24, [1, 0.95, 1], [Math.PI / 2 + 0.12, 0, 0]);
    b.box('#f2b233', [0.42, 2.12, 1.06], [0.4, 0.95, 0.16], 0.07, [-0.12, 0, 0.1]);
    b.box(WHITE, [0.38, 1.82, 1.12], [0.41, 0.12, 0.17], 0.04, [-0.12, 0, 0.1]);
  }
  b.ball(BROWN, [0, 0.95, -1.35], [0.32, 0.3, 0.85], [0.35, 0, 0]);
  b.box(YELLOW, [0, 2.05, -1.05], [1.75, 1.4, 0.75], 0.32);
  b.box(YELLOW, [0, 1.85, -1.45], [1.15, 0.7, 0.3], 0.14);
  for (const side of [-1, 1]) {
    b.ring(YELLOW, [side * 0.78, 2.02, -0.12], 0.86, 0.13, undefined, [0, Math.PI / 2, 0]);
    if (top) continue;
    b.pill(WHITE, [side * 0.22, 2.3, 0.98], 0.06, 0.42, [-0.25, 0, 0]);
    b.ball(WHITE, [side * 0.22, 2.05, 1.02], 0.11);
  }
  if (!top) {
    b.box(WHITE, [0.5, 1.98, 0.86], [0.3, 0.34, 0.08], 0.05, [0, 0.4, 0]);
    b.box(RED, [0.51, 1.99, 0.89], [0.2, 0.24, 0.08], 0.04, [0, 0.4, 0]);
  }
  part(b, [0, 0, 0]);

  const arms = [-1, 1].map((side) => {
    const c = clay();
    c.ball(sleeve, [side * 0.24, -0.38, 0], [0.4, 0.66, 0.42], [0, 0, side * 0.45]);
    c.ball(BROWN, [side * 0.52, -0.92, 0.08], 0.32);
    return part(c, [side * 0.95, 2.55, 0]);
  });
  const legs = [-1, 1].map((side) => {
    const c = clay();
    c.ball(BROWN, [0, -0.3, 0], [0.52, 0.66, 0.54]);
    c.ball(BROWN, [0, -0.72, 0.24], [0.46, 0.25, 0.58]);
    return part(c, [side * 0.6, 0.96, 0]);
  });
  return { group, head, arms, legs };
}

// ── 마을 ──

export function island(season: Season) {
  const { grass, soil, flowers } = SEASONS[season];
  const c = clay();
  c.add(slab(COLS + 0.9, ROWS + 0.9, 0.42, 1, 0.18), grass, [0, 0, 0]);
  c.add(slab(COLS + 0.6, ROWS + 0.6, 0.75, 1, 0.3), soil, [0, -0.3, 0]);
  // 흔들려 보이지 않게 자리마다 정해진 값으로 모양을 조금씩 바꾼다
  const vary = (seed: number) => ((Math.sin(seed * 12.9898) * 43758.5453) % 1 + 1) % 1;
  [...land].forEach((kind, tile) => {
    const [x, , z] = placeOf(tile);
    if (kind === '#') {
      for (const [dx, dz, size] of [[-0.24, -0.22, 0.24], [0.22, -0.12, 0.27], [-0.1, 0.25, 0.26]]) {
        const near = vary(tile * 7 + dx * 31);
        c.ball(['#ead9c0', '#dcc6aa', '#f3e7d3'][Math.floor(near * 3)], [x + dx + near * 0.06, 0, z + dz], [size, 0.035, size * 0.86]);
      }
    }
    if (kind === '.' && vary(tile) > 0.45) {
      const dx = vary(tile + 50) * 0.6 - 0.3;
      const dz = vary(tile + 90) * 0.6 - 0.3;
      if (season === 'winter') c.ball('#ffffff', [x + dx, 0, z + dz], [0.2, 0.05, 0.15]);
      else c.ball(flowers[tile % 3], [x + dx, 0.03, z + dz], 0.045);
    }
  });
  const pond = land.indexOf('W');
  const [px, , pz] = placeOf(pond);
  c.add(slab(1.96, 1.96, 0.1, 0.7, 0.04), '#e9dcc6', [px + 0.5, 0.05, pz + 0.5]);
  c.add(slab(1.66, 1.66, 0.1, 0.6, 0.01), season === 'winter' ? '#b9dcee' : '#8fcbe0', [px + 0.5, 0.07, pz + 0.5]);
  if (season !== 'winter') for (const [dx, dz] of [[0.1, 0.8], [0.9, 0.25]]) c.ball('#7fb56a', [px + dx, 0.075, pz + dz], [0.2, 0.012, 0.17]);
  // 뒤쪽 울타리
  for (let x = -COLS / 2; x <= COLS / 2; x += 0.5) c.pill(WOOD, [x, 0.16, -ROWS / 2 - 0.22], 0.055, 0.3);
  for (const [x, size] of [[-3.9, 1], [0.7, 0.8], [1.5, 1.1], [4.05, 0.9]]) {
    for (const [y, radius] of [[0.34, 0.36], [0.68, 0.28], [0.96, 0.18]]) c.add(new SphereGeometry(1, 16, 12), season === 'winter' ? '#7da58c' : '#6fa262', [x, y * size, -ROWS / 2 - 0.44], [radius * size, radius * size * 0.8, radius * size]);
    if (season === 'winter') c.ball('#ffffff', [x, 1.1 * size, -ROWS / 2 - 0.44], [0.13 * size, 0.09 * size, 0.13 * size]);
  }
  for (const y of [0.16, 0.3]) c.box(WOOD, [0, y, -ROWS / 2 - 0.22], [COLS, 0.05, 0.05], 0.02);
  return c.bake();
}

export function house(season: Season) {
  const c = clay();
  const wall = '#ffeccb';
  c.box('#b9a293', [0, 0.08, 0], [2.66, 0.2, 1.66], 0.06);
  c.box(wall, [0, 0.72, 0], [2.5, 1.36, 1.5], 0.08);
  const gable = new Shape([[-1.25, 0], [1.25, 0], [0, 1.06]].map(([x, y]) => new Vector2(x, y)));
  c.add(new ExtrudeGeometry(gable, { depth: 1.46, bevelEnabled: false }), wall, [0, 1.36, -0.73]);
  const slope = Math.atan2(1.06, 1.25);
  for (const side of [-1, 1]) {
    c.box('#b8404a', [side * 0.74, 1.86, 0], [1.98, 0.16, 1.96], 0.07, [0, 0, -side * slope]);
    if (season === 'winter') c.box('#ffffff', [side * 0.7, 1.97, -0.03], [1.7, 0.12, 1.8], 0.055, [0, 0, -side * slope]);
    else for (const row of [0.35, 0.75, 1.15]) c.box('#a4333f', [side * row, 2.42 - row * 0.85 - 0.13, 0], [0.05, 0.05, 1.98], 0.02, [0, 0, -side * slope]);
    c.box(WOOD, [side * 0.66, 1.76, 0.79], [1.7, 0.1, 0.08], 0.03, [0, 0, -side * slope]);
    c.box(WOOD, [side * 1.2, 0.72, 0.76], [0.1, 1.3, 0.08], 0.03);
    c.box(WOOD, [side * 0.8, 0.82, 0.76], [0.56, 0.62, 0.06], 0.03);
    c.box(LIGHT, [side * 0.8, 0.82, 0.785], [0.44, 0.5, 0.05], 0.02, undefined, true);
    c.box(WOOD, [side * 0.8, 0.82, 0.81], [0.04, 0.5, 0.03], 0.01);
    c.box(WOOD, [side * 0.8, 0.82, 0.81], [0.44, 0.04, 0.03], 0.01);
    c.box(WOOD_DARK, [side * 0.8, 0.44, 0.86], [0.58, 0.13, 0.18], 0.04);
    for (const dx of [-0.18, 0, 0.18]) c.ball(SEASONS[season].flowers[dx === 0 ? 1 : 0], [side * 0.8 + dx, 0.55, 0.88], 0.08);
  }
  c.box(WOOD, [0, 1.36, 0.76], [2.5, 0.1, 0.08], 0.03);
  c.box(WOOD_DARK, [0, 0.58, 0.76], [0.78, 1.1, 0.08], 0.03);
  c.box(TEAL, [0, 0.56, 0.79], [0.62, 1.0, 0.08], 0.03);
  c.add(new CylinderGeometry(0.13, 0.13, 0.05, 20), LIGHT, [0, 0.82, 0.83], undefined, [Math.PI / 2, 0, 0], true);
  c.ring(WOOD, [0, 0.82, 0.84], 0.14, 0.028);
  c.ball(YELLOW, [0.22, 0.5, 0.85], 0.045);
  c.box('#cbb19b', [0, 0.05, 1.0], [0.9, 0.12, 0.36], 0.05);
  appleShape(c, [0, 1.76, 0.82], 0.2);
  c.box('#b98a78', [0.78, 2.3, -0.4], [0.32, 0.8, 0.32], 0.05);
  c.box(season === 'winter' ? '#ffffff' : '#9d6f60', [0.78, 2.72, -0.4], [0.42, 0.12, 0.42], 0.05);
  return c.bake();
}

// 나무에 열린 사과의 자리. 앞쪽에 있어야 보인다
export const APPLE_SPOTS: Triple[] = [[-0.3, 1.02, 0.44], [0.32, 1.1, 0.42], [0.02, 1.34, 0.46], [-0.42, 1.42, 0.22], [0.38, 1.5, 0.22]];

export function appleTree(season: Season) {
  const { leaves } = SEASONS[season];
  const c = clay();
  c.rod(WOOD_DARK, [0, 0.4, 0], 0.15, 0.8, undefined, 0.1);
  c.ball(WOOD_DARK, [0, 0.03, 0], [0.24, 0.08, 0.24]);
  c.ball(leaves[0], [-0.26, 1.12, 0.04], 0.38);
  c.ball(leaves[1], [0.28, 1.16, 0], 0.38);
  c.ball(leaves[2], [0, 1.1, -0.2], 0.4);
  c.ball(leaves[1], [0, 1.48, 0], 0.42);
  c.ball(leaves[0], [0, 1.18, 0.2], 0.33);
  if (season === 'winter') {
    c.ball('#ffffff', [0, 1.68, -0.02], [0.34, 0.24, 0.34]);
    c.ball('#ffffff', [-0.36, 1.38, 0], [0.24, 0.14, 0.26]);
    c.ball('#ffffff', [0.4, 1.42, -0.04], [0.23, 0.13, 0.26]);
  }
  return c.bake();
}

export const itemModels: Record<ItemId, (season: Season) => Group> = {
  flowers(season) {
    const c = clay();
    const { flowers } = SEASONS[season];
    c.ball('#9b6b4c', [0, 0, 0], [0.42, 0.09, 0.36]);
    [[-0.22, 0.05], [0, -0.14], [0.22, 0.03], [-0.08, 0.18], [0.14, 0.2]].forEach(([x, z], index) => {
      const y = 0.26 + (index % 2) * 0.07;
      c.rod('#6fa04c', [x, y / 2, z], 0.018, y);
      for (let k = 0; k < 5; k++) c.ball(flowers[index % 3], [x + Math.cos(k * 1.2566) * 0.065, y, z + Math.sin(k * 1.2566) * 0.065], [0.05, 0.03, 0.05]);
      c.ball(YELLOW, [x, y + 0.02, z], 0.035);
    });
    return c.bake();
  },
  crate() {
    const c = clay();
    c.box('#a8734a', [0, 0.2, 0], [0.62, 0.34, 0.48], 0.03);
    for (const y of [0.1, 0.22, 0.34]) {
      for (const z of [-0.25, 0.25]) c.box(WOOD, [0, y, z], [0.68, 0.09, 0.05], 0.02);
      for (const x of [-0.32, 0.32]) c.box(WOOD, [x, y, 0], [0.05, 0.09, 0.5], 0.02);
    }
    for (const [x, z] of [[-0.18, -0.08], [0.02, -0.1], [0.2, -0.06], [-0.1, 0.1], [0.12, 0.11]]) appleShape(c, [x, 0.41, z], 0.11);
    appleShape(c, [0.01, 0.55, 0.01], 0.11);
    return c.bake();
  },
  bush(season) {
    const c = clay();
    const { leaves } = SEASONS[season];
    c.rod(WOOD_DARK, [0, 0.12, 0], 0.07, 0.26);
    c.ball(leaves[2], [0, 0.44, 0], 0.32);
    c.ball(leaves[1], [0, 0.8, 0], 0.22);
    if (season === 'winter') {
      c.ball('#ffffff', [0, 0.92, 0], [0.17, 0.12, 0.17]);
      c.ball('#ffffff', [0, 0.64, 0.02], [0.24, 0.07, 0.24]);
    }
    return c.bake();
  },
  bench() {
    const c = clay();
    for (const z of [-0.1, 0.04, 0.18]) c.box(WOOD, [0, 0.27, z], [0.84, 0.06, 0.11], 0.025);
    for (const y of [0.42, 0.55]) c.box(WOOD, [0, y, -0.2], [0.84, 0.1, 0.05], 0.025);
    for (const x of [-0.32, 0.32]) {
      c.box(TEAL, [x, 0.13, 0.04], [0.07, 0.26, 0.36], 0.03);
      c.box(TEAL, [x, 0.36, -0.23], [0.07, 0.5, 0.06], 0.025);
    }
    return c.bake();
  },
  picnic() {
    const c = clay();
    for (let i = 0; i < 16; i++) c.add(new BoxGeometry(0.21, 0.03, 0.21), (i + Math.floor(i / 4)) % 2 ? '#fff5e6' : '#e0777b', [(i % 4) * 0.21 - 0.315, 0.025, Math.floor(i / 4) * 0.21 - 0.315]);
    c.box('#b98350', [-0.12, 0.14, -0.12], [0.34, 0.2, 0.24], 0.05);
    c.ring('#8a5a36', [-0.12, 0.22, -0.12], 0.14, 0.022);
    c.rod(WHITE, [0.2, 0.06, 0.14], 0.11, 0.03);
    appleShape(c, [0.2, 0.14, 0.14], 0.075);
    return c.bake();
  },
  lamp() {
    const c = clay();
    c.rod('#4d4a58', [0, 0.05, 0], 0.15, 0.1, undefined, 0.12);
    c.rod('#4d4a58', [0, 0.62, 0], 0.04, 1.15);
    c.rod('#4d4a58', [0, 1.2, 0], 0.13, 0.05);
    c.add(new CylinderGeometry(0.14, 0.1, 0.24, 16), LIGHT, [0, 1.34, 0], undefined, undefined, true);
    c.add(new CylinderGeometry(0.02, 0.2, 0.13, 16), '#4d4a58', [0, 1.52, 0]);
    c.ball(YELLOW, [0, 1.6, 0], 0.04);
    return c.bake();
  },
  desk() {
    const c = clay();
    c.box(WOOD, [0, 0.4, -0.02], [0.86, 0.07, 0.5], 0.03);
    for (const x of [-0.36, 0.36]) for (const z of [-0.2, 0.16]) c.rod(WOOD_DARK, [x, 0.19, z], 0.035, 0.38);
    c.box('#6f93b5', [-0.24, 0.47, -0.08], [0.24, 0.06, 0.18], 0.02, [0, 0.2, 0]);
    c.box(YELLOW, [-0.23, 0.53, -0.08], [0.22, 0.05, 0.17], 0.02, [0, -0.15, 0]);
    c.box(WHITE, [0.06, 0.45, 0.06], [0.14, 0.025, 0.2], 0.01, [0, 0, 0.12]);
    c.box(WHITE, [0.2, 0.45, 0.06], [0.14, 0.025, 0.2], 0.01, [0, 0, -0.12]);
    c.rod(TEAL, [0.3, 0.55, -0.16], 0.02, 0.26);
    c.ball(TEAL, [0.26, 0.68, -0.13], [0.11, 0.07, 0.11], [0.3, 0, 0.3]);
    c.add(ball, LIGHT, [0.255, 0.65, -0.12], [0.075, 0.05, 0.075], [0.3, 0, 0.3], true);
    return c.bake();
  },
};

// 우체통. letters 는 읽을 편지가 있을 때만 보이는 편지, 올라간 깃발, 울림 표시다
export function mailbox() {
  const group = new Group();
  const c = clay();
  c.rod(WOOD, [0, 0.36, 0], 0.075, 0.72);
  c.box('#d2505a', [0, 0.92, 0], [0.62, 0.48, 0.6], 0.19);
  c.box('#8f2a38', [0, 0.92, 0.29], [0.42, 0.3, 0.05], 0.04);
  const l = clay();
  l.box(WHITE, [-0.04, 0.97, 0.36], [0.34, 0.22, 0.04], 0.015, [-0.35, 0, 0.12]);
  l.box('#fff3cf', [0.07, 0.92, 0.41], [0.32, 0.21, 0.04], 0.015, [-0.35, 0, -0.1]);
  l.ball(APPLE, [0.07, 0.93, 0.445], [0.045, 0.045, 0.02]);
  l.rod(WOOD_DARK, [0.35, 1.12, 0.05], 0.025, 0.56);
  l.box(YELLOW, [0.35, 1.33, 0.15], [0.05, 0.2, 0.26], 0.02);
  const m = clay();
  for (const side of [-1, 1]) for (const radius of [0.4, 0.55]) {
    m.add(new TorusGeometry(radius, 0.035, 6, 12, 1), YELLOW, [0, 1.02, 0.1], undefined, [0, 0, side < 0 ? Math.PI - 0.5 : -0.5]);
  }
  const [letters, waves] = [l.bake(), m.bake()];
  group.add(c.bake(), letters, waves);
  return { group, letters, waves };
}

// ── 집 안 ── 앞이 트인 인형의 집. glass 는 창밖 하늘이라 밤에 색을 바꾼다
export function room() {
  const c = clay();
  c.add(slab(6.9, 7.1, 0.5, 0.5, 0.16), '#a9744d', [0, -0.03, 0]);
  const planks = ['#dfae7c', '#d9a673', '#e4b586', '#d6a26e'];
  for (let i = 0; i < 11; i++) for (const side of [0, 1]) c.box(planks[(i * 3 + side * 2) % 4], [-2.95 + i * 0.59, -0.01, side * 3.24 - 1.62], [0.575, 0.06, 3.22], 0.02);
  // 뒷벽과 낮은 옆벽
  c.box('#ffeccb', [0, 1.5, -3.36], [6.7, 3.1, 0.22], 0.08);
  c.box('#f3d3a8', [0, 0.45, -3.23], [6.46, 0.95, 0.08], 0.03);
  for (let i = 0; i < 13; i++) c.box('#e3bd8d', [i * 0.5 - 3, 0.45, -3.18], [0.035, 0.86, 0.03], 0.01);
  c.box(WOOD, [0, 0.95, -3.2], [6.46, 0.1, 0.12], 0.03);
  c.box('#b8404a', [0, 3.08, -3.36], [6.96, 0.18, 0.36], 0.07);
  for (const side of [-1, 1]) {
    c.box('#ffe6c0', [side * 3.36, 0.45, 0.02], [0.2, 0.95, 6.7], 0.07);
    c.box('#b8404a', [side * 3.36, 0.96, 0.02], [0.32, 0.13, 6.8], 0.05);
    c.box('#b8404a', [side * 3.36, 0.45, 3.4], [0.32, 1.1, 0.24], 0.07);
    c.box(WOOD, [side * 3.3, 1.55, -3.2], [0.16, 3, 0.14], 0.04);
    // 커튼과 깃발
    for (let k = 0; k < 4; k++) c.pill('#d2505a', [side * (0.66 + k * 0.12), 2.04, -3.05 + (k % 2) * 0.03], 0.075, 1.2, [0, 0, side * 0.03]);
    c.ball(YELLOW, [side * 1.16, 2.75, -3.06], 0.075);
    ['#b3263f', '#f2b233', '#3f8586'].forEach((color, k) => {
      const flag = new Shape([[-0.17, 0], [0.17, 0], [0, -0.34]].map(([x, y]) => new Vector2(x, y)));
      c.add(new ExtrudeGeometry(flag, { depth: 0.03, bevelEnabled: false }), color, [side * (3 - k * 0.72), 2.86, -3.18]);
    });
  }
  // 창문
  c.box(WOOD, [0, 1.95, -3.22], [1.62, 1.34, 0.1], 0.05);
  c.box(WOOD, [0, 1.95, -3.12], [0.07, 1.12, 0.05], 0.02);
  c.box(WOOD, [0, 1.95, -3.12], [1.4, 0.07, 0.05], 0.02);
  c.rod(WOOD_DARK, [0, 2.75, -3.06], 0.035, 2.3, [0, 0, Math.PI / 2]);
  c.box(WOOD, [0, 1.24, -3.05], [1.7, 0.08, 0.3], 0.03);
  c.rod('#d98a62', [-0.3, 1.38, -3], 0.09, 0.2, undefined, 0.12);
  for (const [x, y] of [[-0.35, 1.58], [-0.25, 1.6], [-0.3, 1.68]]) c.ball('#f7a8bd', [x, y, -3], 0.075);
  appleShape(c, [0.37, 1.39, -3], 0.12);
  // 창문 아래 책장
  for (const y of [0.06, 0.52, 0.98]) c.box(WOOD_DARK, [0, y, -2.92], [1.4, 0.07, 0.42], 0.03);
  for (const x of [-0.68, 0.68]) c.box(WOOD_DARK, [x, 0.52, -2.92], [0.08, 0.98, 0.42], 0.03);
  const books = ['#c8414f', '#f2b233', '#6f93b5', '#86b84a', '#fff3e0', '#b48ac0', '#e98a5b', '#3f8586'];
  [[0.1, 9], [0.56, 6]].forEach(([y, count], row) => {
    for (let k = 0; k < count; k++) {
      const tall = 0.29 + ((k * 7 + row * 3) % 4) * 0.025;
      c.box(books[(k * 3 + row * 2) % 8], [k * 0.135 - 0.56, y + tall / 2, -2.86], [0.115, tall, 0.28], 0.02);
    }
  });
  appleShape(c, [0.45, 0.68, -2.84], 0.12);
  // 깔개와 문 앞 매트
  [['#fff3e0', 1.28], ['#d2606a', 1.16], ['#fff3e0', 0.86], ['#e58a8d', 0.76]].forEach(([color, radius], k) => {
    c.add(new CylinderGeometry(Number(radius), Number(radius), 0.05, 48), String(color), [0, 0.035 + k * 0.009, 1]);
  });
  c.box(TEAL, [0, 0.05, 2.93], [1.5, 0.06, 0.62], 0.03);
  c.box('#8fc0b5', [0, 0.075, 2.93], [1.28, 0.04, 0.42], 0.02);
  // 화분
  c.rod('#d98a62', [2.75, 0.2, 2.75], 0.22, 0.42, undefined, 0.29);
  for (const [x, y, z, size] of [[0, 0.78, 0, 0.36], [-0.2, 0.62, 0.12, 0.25], [0.2, 0.66, 0.1, 0.25], [0, 1.05, -0.03, 0.24]]) c.ball(size > 0.3 ? '#74ab58' : '#8cc069', [2.75 + x, y, 2.75 + z], size);

  const glass = new Mesh(new BoxGeometry(1.4, 1.12, 0.06), new MeshBasicMaterial());
  glass.position.set(0, 1.95, -3.17);
  const group = c.bake();
  group.add(glass);
  return { group, glass };
}

export function bed() {
  const c = clay();
  c.box(WOOD, [0, 0.24, 0], [1.62, 0.3, 2.6], 0.08);
  c.box(WOOD, [0, 0.55, -1.28], [1.7, 1, 0.16], 0.08);
  c.box(WOOD, [0, 0.34, 1.28], [1.7, 0.52, 0.14], 0.07);
  c.box(WHITE, [0, 0.46, 0], [1.5, 0.28, 2.42], 0.12);
  c.box('#c8414f', [0, 0.54, 0.42], [1.6, 0.28, 1.6], 0.13);
  c.box('#fff3e0', [0, 0.575, -0.36], [1.61, 0.25, 0.28], 0.1);
  for (const [x, z] of [[-0.45, 0.2], [0.35, 0.35], [-0.2, 0.85], [0.5, 0.95]]) c.ball('#f6c9c4', [x, 0.685, z], [0.1, 0.02, 0.1]);
  c.box(WHITE, [0, 0.7, -0.86], [1.05, 0.24, 0.5], 0.12, [0.25, 0, 0]);
  return c.bake();
}

export function studyDesk() {
  const c = clay();
  c.box(WOOD, [0, 0.74, 0], [1.7, 0.12, 0.92], 0.05);
  c.box('#b97f4f', [0.52, 0.4, 0], [0.54, 0.62, 0.8], 0.05);
  for (const y of [0.54, 0.28]) { c.box(WOOD, [0.52, y, 0.41], [0.44, 0.22, 0.05], 0.03); c.ball(YELLOW, [0.52, y, 0.45], 0.04); }
  for (const z of [-0.34, 0.34]) c.rod(WOOD_DARK, [-0.72, 0.36, z], 0.055, 0.72);
  c.box('#6f93b5', [-0.55, 0.85, -0.2], [0.44, 0.1, 0.32], 0.03, [0, 0.15, 0]);
  c.box(YELLOW, [-0.54, 0.94, -0.2], [0.4, 0.09, 0.3], 0.03, [0, -0.12, 0]);
  c.box(WHITE, [-0.13, 0.83, 0.12], [0.3, 0.04, 0.42], 0.015, [0, 0, 0.12]);
  c.box(WHITE, [0.17, 0.83, 0.12], [0.3, 0.04, 0.42], 0.015, [0, 0, -0.12]);
  // 학생증
  c.box('#b3263f', [0.56, 0.83, 0.2], [0.36, 0.03, 0.24], 0.012, [0.2, -0.25, 0]);
  c.box(WHITE, [0.5, 0.855, 0.21], [0.12, 0.02, 0.15], 0.008, [0.2, -0.25, 0]);
  c.rod(TEAL, [0.6, 0.82, -0.24], 0.13, 0.04);
  c.rod(TEAL, [0.6, 1.08, -0.24], 0.028, 0.5);
  c.ball(TEAL, [0.5, 1.34, -0.18], [0.2, 0.13, 0.2], [0.3, 0, 0.3]);
  c.add(ball, LIGHT, [0.49, 1.29, -0.16], [0.14, 0.09, 0.14], [0.3, 0, 0.3], true);
  // 의자
  c.box(WOOD, [-0.12, 0.42, 0.88], [0.6, 0.1, 0.54], 0.05);
  c.box('#d2606a', [-0.12, 0.49, 0.88], [0.5, 0.08, 0.44], 0.04);
  for (const x of [-0.36, 0.12]) for (const z of [0.68, 1.08]) c.rod(WOOD_DARK, [x, 0.2, z], 0.04, 0.4);
  return c.bake();
}

export function wardrobe() {
  const c = clay();
  c.box('#a2683f', [0, 1.05, -0.27], [1.5, 2, 0.08], 0.03);
  for (const x of [-0.75, 0.75]) c.box(WOOD, [x, 1.05, 0], [0.11, 2.1, 0.64], 0.04);
  for (const y of [0.08, 0.5, 2.08]) c.box(WOOD, [0, y, 0], [1.56, 0.1, 0.66], 0.04);
  for (const x of [-0.36, 0.36]) {
    c.box('#dba56f', [x, 0.29, 0.28], [0.66, 0.32, 0.08], 0.04);
    c.ball(YELLOW, [x, 0.29, 0.34], 0.05);
  }
  c.rod(YELLOW, [0, 1.84, 0], 0.03, 1.44, [0, 0, Math.PI / 2]);
  ['#b3263f', '#34507f', '#fff3d6', '#3f8586', '#565c6e'].forEach((color, k) => {
    const x = k * 0.27 - 0.54;
    c.box(color, [x, 1.32, 0.02], [0.2, 0.74, 0.46], 0.08);
    c.ball(color, [x, 1.64, 0.02], [0.12, 0.14, 0.2]);
  });
  // 위에 올려 둔 모자 상자와 털모자
  c.rod('#f6b7b0', [-0.4, 2.27, 0], 0.26, 0.28);
  c.rod('#e58a8d', [-0.4, 2.42, 0], 0.28, 0.07);
  c.ball('#f3dfb8', [0.36, 2.24, 0], [0.28, 0.24, 0.28]);
  c.ball(WHITE, [0.36, 2.5, 0], 0.085);
  return c.bake();
}

// 보물상자. lid 를 뒤로 젖히고 inside 를 보여 주면 열린 모습이다
export function chest() {
  const wood = '#b5733f';
  const group = new Group();
  const c = clay();
  c.box(wood, [0, 0.36, 0], [1.5, 0.66, 0.96], 0.07);
  for (const y of [0.18, 0.36, 0.54]) c.box('#a26434', [0, y, 0.475], [1.4, 0.025, 0.02], 0.008);
  for (const x of [-0.62, 0.62]) c.box(YELLOW, [x, 0.36, 0], [0.14, 0.7, 1.02], 0.04);
  c.box(YELLOW, [0, 0.06, 0], [1.54, 0.1, 1], 0.04);
  c.box(YELLOW, [0, 0.67, 0.47], [1.52, 0.09, 0.08], 0.03);

  const i = clay();
  i.box('#ffdf8a', [0, 0.7, 0], [1.3, 0.05, 0.8], 0.02, undefined, true);
  ['#f6b7b0', '#bfe0d2', '#ffe08f', '#bcd3ec', '#e2c8ea'].forEach((color, k) => {
    const [x, y, z] = [k * 0.22 - 0.44, 0.95 + (k % 2) * 0.09, 0.1 - (k % 2) * 0.18];
    i.box(WHITE, [x, y, z], [0.34, 0.46, 0.04], 0.02, [-0.15, 0, 0.2 - k * 0.1]);
    i.box(color, [x, y + 0.04, z + 0.025], [0.27, 0.27, 0.03], 0.012, [-0.15, 0, 0.2 - k * 0.1]);
  });
  appleShape(i, [0.38, 0.86, 0.28], 0.13);
  appleShape(i, [-0.32, 0.84, 0.3], 0.12);

  const l = clay();
  const dome = (radius: number, length: number) => new CylinderGeometry(radius, radius, length, 28, 1, false, 0, Math.PI);
  l.add(dome(0.48, 1.5), wood, [0, 0, 0.48], undefined, [0, 0, Math.PI / 2]);
  for (const x of [-0.62, 0.62]) l.add(dome(0.51, 0.14), YELLOW, [x, 0, 0.48], undefined, [0, 0, Math.PI / 2]);
  l.box('#7a4727', [0, 0, 0.48], [1.44, 0.04, 0.9], 0.015);
  l.box(YELLOW, [0, 0.03, 0.97], [1.52, 0.09, 0.07], 0.03);
  appleShape(l, [0, -0.04, 1.02], 0.15);

  const [inside, lid] = [i.bake(), l.bake()];
  lid.position.set(0, 0.7, -0.48);
  group.add(c.bake(), inside, lid);
  return { group, inside, lid };
}

// 칸 한가운데의 자리
export function placeOf(tile: number, { cols, rows } = YARD): Triple {
  return [(tile % cols) - (cols - 1) / 2, 0, Math.floor(tile / cols) - (rows - 1) / 2];
}
