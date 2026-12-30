// 사과마을을 그리고 움직인다: 카메라, 낮과 밤, 누티 걷기, 사과 떨어뜨리기, 누른 칸 찾기
import {
  AdditiveBlending, Box3, CanvasTexture, CircleGeometry, DirectionalLight, Group, HemisphereLight, InstancedMesh, Matrix4, Mesh,
  MeshBasicMaterial, Object3D, PCFShadowMap, PerspectiveCamera, Plane, PlaneGeometry, PointLight, Raycaster, RingGeometry, Scene, SphereGeometry, Timer, Vector2, Vector3,
  WebGLRenderer,
} from 'three';
import { APPLES_PER_TREE, COLS, HOME, ROWS, TREES, canWalk, itemIds, land } from '../lib/village';
import type { ItemId, Season, Village } from '../lib/village';
import { APPLE_SPOTS, SEASONS, apple, appleTree, house, island, itemModels, lightMaterial, nuti, placeOf } from './models';

export type VillageScene = ReturnType<typeof createScene>;
export type Pictures = Record<ItemId | 'apple', string>;

const FLAKES = 36;
const WALK_SPEED = 2.8; // 1초에 가는 칸 수
const VIEW = new Vector3(0, 1.12, 1).normalize(); // 카메라가 내려다보는 방향

// calm: 움직임을 줄인 기기. 누티가 바로 옮겨 가고 눈과 꽃잎이 날리지 않는다
export function createScene(host: HTMLElement, { season, calm }: { season: Season; calm: boolean }) {
  const renderer = new WebGLRenderer({ antialias: true, alpha: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;

  const world = new Scene();
  const sky = new HemisphereLight();
  const sun = new DirectionalLight();
  sun.position.set(-5, 9, 6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.radius = 4;
  sun.shadow.normalBias = 0.03;
  Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 24 });
  const doorLight = new PointLight('#ffb45c', 0, 5);
  doorLight.position.set(-1.5, 1.1, -1.9);
  world.add(sky, sun, doorLight);

  // 등불 아래의 둥근 빛
  const dot = document.createElement('canvas');
  dot.width = dot.height = 64;
  const ink = dot.getContext('2d')!;
  const fade = ink.createRadialGradient(32, 32, 0, 32, 32, 32);
  fade.addColorStop(0, '#ffb95a');
  fade.addColorStop(1, '#000000');
  ink.fillStyle = fade;
  ink.fillRect(0, 0, 64, 64);
  const glowMaterial = new MeshBasicMaterial({ map: new CanvasTexture(dot), blending: AdditiveBlending, transparent: true, depthWrite: false });
  const glowShape = new CircleGeometry(0.95, 32).rotateX(-Math.PI / 2);

  function setNight(night: boolean) {
    sky.color.set(night ? '#8c9be0' : '#fff8f2');
    sky.groundColor.set(night ? '#4b3f63' : '#f2d9c4');
    sky.intensity = night ? 1.35 : 1.95;
    sun.color.set(night ? '#b4c2ff' : '#ffedd2');
    sun.intensity = night ? 0.9 : 1.95;
    doorLight.intensity = night ? 7 : 0;
    lightMaterial.color.set(night ? '#ffffff' : '#e9e2d2');
    glowMaterial.opacity = night ? 0.3 : 0;
  }

  // ── 마을 ──
  const touchable = new Group(); // 누르면 땅보다 먼저 잡히는 것
  const cottage = house(season);
  cottage.position.set(placeOf(HOME)[0], 0, placeOf(HOME)[2] - 1.5);
  cottage.userData.tile = HOME - COLS;
  const appleModel = apple();
  const treeModel = appleTree(season);
  const trees = TREES.map((tile) => {
    const tree = new Group();
    const fruits = APPLE_SPOTS.slice(0, APPLES_PER_TREE).map((spot) => {
      const fruit = appleModel.clone();
      fruit.position.set(...spot);
      return fruit;
    });
    tree.add(treeModel.clone(), ...fruits);
    tree.position.set(...placeOf(tile));
    tree.userData.tile = tile;
    return { tree, fruits };
  });
  touchable.add(cottage, ...trees.map(({ tree }) => tree));
  world.add(island(season), touchable);

  const models = Object.fromEntries(itemIds.map((id) => [id, itemModels[id](season)])) as Record<ItemId, Group>;
  for (const model of Object.values(models)) model.scale.setScalar(1.15);
  const glow = new Mesh(glowShape, glowMaterial);
  glow.position.y = 0.06;
  glow.raycast = () => {};
  models.lamp.add(glow);
  const placed = new Map<number, { id: ItemId; model: Object3D }>();

  // 꾸밀 때 놓을 수 있는 칸
  const spots = new InstancedMesh(new PlaneGeometry(0.86, 0.86).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: '#7a2430', transparent: true, opacity: 0.16, depthWrite: false }), land.length);
  spots.visible = false;
  const cursor = new Mesh(new RingGeometry(0.4, 0.5, 32).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: '#c8324a' }));
  cursor.visible = false;
  world.add(spots, cursor);

  // ── 누티 ──
  const hero = nuti();
  let tile = HOME;
  let path: number[] = [];
  let pace = 0; // 걷기 시작하고 멈출 때 팔다리가 부드럽게 바뀐다
  hero.group.position.set(...placeOf(tile));
  world.add(hero.group);

  function jumpTo(next: number) {
    tile = next;
    path = [];
    hero.group.position.set(...placeOf(next));
  }

  function moveNuti(seconds: number, time: number) {
    let heading = 0;
    if (path.length) {
      const goal = new Vector3(...placeOf(path[0]));
      const way = goal.clone().sub(hero.group.position);
      heading = Math.atan2(way.x, way.z);
      const step = seconds * WALK_SPEED;
      if (way.length() <= step) {
        hero.group.position.copy(goal);
        tile = path.shift()!;
      } else hero.group.position.add(way.setLength(step));
    }
    pace += ((path.length ? 1 : 0) - pace) * Math.min(1, seconds * 12);
    const turn = Math.atan2(Math.sin(heading - hero.group.rotation.y), Math.cos(heading - hero.group.rotation.y));
    hero.group.rotation.y += turn * Math.min(1, seconds * 10);
    const swing = Math.sin(time * 13) * 0.7 * pace;
    hero.legs[0].rotation.x = hero.arms[1].rotation.x = swing;
    hero.legs[1].rotation.x = hero.arms[0].rotation.x = -swing;
    hero.group.position.y = Math.abs(Math.sin(time * 13)) * 0.05 * pace;
    if (!calm) hero.head.rotation.z = Math.sin(time * 1.6) * 0.05;
  }

  // ── 날리는 것 ── 봄 꽃잎, 여름 반딧불, 가을 낙엽, 겨울 눈
  const flakes = new InstancedMesh(new SphereGeometry(season === 'winter' ? 0.035 : 0.045, 8, 6), new MeshBasicMaterial({ color: SEASONS[season].falling }), FLAKES);
  flakes.frustumCulled = false;
  flakes.visible = !calm;
  const flake = new Matrix4();
  function moveFlakes(time: number) {
    for (let i = 0; i < FLAKES; i++) {
      const x = ((i * 2.37) % 1) * 9 - 4.5 + Math.sin(time * 0.7 + i) * 0.35;
      const fall = (i * 0.618 + time * (season === 'summer' ? 0.02 : 0.09)) % 1;
      const y = season === 'summer' ? 0.4 + Math.sin(time * 0.6 + i * 2) * 0.35 + ((i * 0.37) % 1) : 4.6 * (1 - fall);
      flakes.setMatrixAt(i, flake.makeTranslation(x, y, ((i * 0.731) % 1) * 9.4 - 4.7 + (season === 'summer' ? Math.cos(time * 0.4 + i) * 0.5 : 0)));
    }
    flakes.instanceMatrix.needsUpdate = true;
  }
  world.add(flakes);

  // 잠깐 하는 움직임. 끝나면 false 를 준다
  let motions: ((seconds: number) => boolean)[] = [];

  function dropApple(index: number) {
    if (calm) return;
    const { tree } = trees[index];
    const falling = appleModel.clone();
    let age = 0;
    world.add(falling);
    motions.push((seconds) => {
      age += seconds;
      tree.rotation.z = Math.sin(age * 34) * 0.07 * Math.max(0, 1 - age * 2);
      const bounce = age < 0.4 ? 1.2 - 1.08 * (age / 0.4) ** 2 : 0.12 + 0.3 * Math.max(0, Math.sin(((age - 0.4) / 0.35) * Math.PI));
      falling.position.set(tree.position.x, bounce, tree.position.z + 0.62);
      falling.scale.setScalar(Math.min(1, Math.max(0, (0.95 - age) * 5)));
      if (age < 0.95) return true;
      world.remove(falling);
      tree.rotation.z = 0;
      return false;
    });
  }

  // ── 카메라 ──
  const camera = new PerspectiveCamera(22, 1, 1, 100);
  // 화면 안에 다 들어와야 하는 곳: 섬의 네 귀퉁이, 지붕, 나무 꼭대기
  const edges = [[-4.5, -0.9, 5], [4.5, -0.9, 5], [-4.5, 0, -5], [4.5, 0, -5], [-1.5, 2.6, -4.5], [-0.7, 2.8, -4], [2.5, 1.95, -4]].map((at) => new Vector3(...at as [number, number, number]));

  function fit() {
    const { clientWidth: width, clientHeight: height } = host;
    if (!width || !height) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(width, height);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    // 위쪽의 사과 개수와 안내에 가리지 않을 만큼 비운다
    const ceiling = 1 - 128 / height;
    const floor = -0.95;
    const target = new Vector3();
    let distance = 20;
    // 꽉 차는 거리와 가운데를 번갈아 맞춘다. 되풀이할수록 맞는 값에 가까워진다
    for (let round = 0; round < 16; round++) {
      camera.position.copy(target).addScaledVector(VIEW, distance);
      camera.lookAt(target);
      camera.updateMatrixWorld();
      const seen = edges.map((edge) => edge.clone().project(camera));
      const top = Math.max(...seen.map(({ y }) => y));
      const bottom = Math.min(...seen.map(({ y }) => y));
      const wide = Math.max(...seen.map(({ x }) => Math.abs(x)));
      target.z -= ((top + bottom - ceiling - floor) / 2) * distance * Math.tan((camera.fov * Math.PI) / 360) / VIEW.y;
      distance *= Math.max(wide / 0.97, (top - bottom) / (ceiling - floor));
    }
  }

  // ── 물건 그림 ── 꾸미기 상자에 보여 줄 그림을 같은 모양으로 한 번 찍는다
  function takePictures() {
    const studio = new Scene();
    const front = new DirectionalLight('#fff0da', 2.2);
    front.position.set(-2, 4, 4);
    studio.add(new HemisphereLight('#ffffff', '#f2d9c4', 2.2), front);
    const lens = new PerspectiveCamera(20, 1, 0.1, 20);
    renderer.setPixelRatio(1);
    renderer.setSize(144, 144);
    const shots: Partial<Pictures> = {};
    for (const [id, model] of [...itemIds.map((id) => [id, models[id]] as const), ['apple', appleModel] as const]) {
      studio.add(model);
      glow.visible = false; // 바닥의 빛은 물건 크기에 넣지 않는다
      const box = new Box3().setFromObject(model.children[0]);
      const middle = box.getCenter(new Vector3());
      const away = box.getSize(new Vector3()).length() * 2.9;
      lens.position.set(0, middle.y + away * 0.42, away);
      lens.lookAt(0, middle.y, 0);
      renderer.render(studio, lens);
      shots[id] = renderer.domElement.toDataURL();
      studio.remove(model);
    }
    glow.visible = true;
    return shots as Pictures;
  }

  setNight(false);
  const pictures = takePictures();
  fit();
  renderer.domElement.setAttribute('aria-hidden', 'true');
  host.append(renderer.domElement);
  const resized = new ResizeObserver(fit);
  resized.observe(host);

  const timer = new Timer();
  renderer.setAnimationLoop(() => {
    timer.update();
    const seconds = Math.min(timer.getDelta(), 0.05); // 다른 탭에 다녀와도 건너뛰지 않는다
    const time = timer.getElapsed();
    moveNuti(seconds, time);
    motions = motions.filter((motion) => motion(seconds));
    if (!calm) moveFlakes(time);
    renderer.render(world, camera);
  });

  const ray = new Raycaster();
  const ground = new Plane(new Vector3(0, 1, 0));

  return {
    pictures,
    setNight,
    dropApple,
    nutiTile: () => path[0] ?? tile, // 걷는 중이면 곧 밟을 칸

    // 화면의 한 점에 있는 칸. 마을 밖이면 null
    tileAt(clientX: number, clientY: number): number | null {
      const box = renderer.domElement.getBoundingClientRect();
      ray.setFromCamera(new Vector2(((clientX - box.left) / box.width) * 2 - 1, 1 - ((clientY - box.top) / box.height) * 2), camera);
      let hit: Object3D | null = ray.intersectObject(touchable)[0]?.object ?? null;
      while (hit && hit.userData.tile === undefined) hit = hit.parent;
      if (hit) return hit.userData.tile;
      const point = ray.ray.intersectPlane(ground, new Vector3());
      if (!point) return null;
      const col = Math.floor(point.x + COLS / 2);
      const row = Math.floor(point.z + ROWS / 2);
      return col >= 0 && col < COLS && row >= 0 && row < ROWS ? row * COLS + col : null;
    },

    // 저장한 마을과 그림을 맞춘다
    sync({ items, left }: Village) {
      trees.forEach(({ fruits }, index) => fruits.forEach((fruit, order) => { fruit.visible = order < left[index]; }));
      for (const [at, { id, model }] of placed) {
        if (items[at] === id) continue;
        touchable.remove(model);
        placed.delete(at);
      }
      for (const [key, id] of Object.entries(items)) {
        const at = Number(key);
        if (placed.has(at)) continue;
        const model = models[id].clone();
        model.position.set(...placeOf(at));
        model.userData.tile = at;
        touchable.add(model);
        placed.set(at, { id, model });
      }
      const flat = new Matrix4();
      [...land].forEach((kind, at) => {
        const [x, , z] = placeOf(at);
        spots.setMatrixAt(at, kind === '.' && !items[at] ? flat.makeTranslation(x, 0.045, z) : flat.makeScale(0, 0, 0));
      });
      spots.instanceMatrix.needsUpdate = true;
      // 누티가 서 있거나 가려던 자리에 물건을 놓으면 집 앞으로 비켜 준다
      if (!canWalk(items, tile) || path.some((step) => !canWalk(items, step))) jumpTo(HOME);
    },

    walk(steps: number[]) {
      if (calm && steps.length) jumpTo(steps.at(-1)!);
      else path = [...path.slice(0, 1), ...steps];
    },

    showSpots(visible: boolean) { spots.visible = visible; },

    setCursor(at: number | null) {
      cursor.visible = at !== null;
      if (at !== null) cursor.position.set(placeOf(at)[0], 0.09, placeOf(at)[2]);
    },

    dispose() {
      renderer.setAnimationLoop(null);
      resized.disconnect();
      const used = new Set<{ dispose(): void }>([glowMaterial, glowMaterial.map!, glowShape, spots, flakes]);
      for (const root of [world, ...Object.values(models), appleModel]) root.traverse((node) => { if (node instanceof Mesh) used.add(node.geometry); });
      for (const thing of used) thing.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    },
  };
}
