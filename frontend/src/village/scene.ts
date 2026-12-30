// 사과마을과 집 안을 그리고 움직인다: 카메라, 낮과 밤, 누티 걷기와 옷, 우체통 울리기, 사과 떨어뜨리기, 누른 칸 찾기
import {
  AdditiveBlending, Box3, CanvasTexture, CircleGeometry, DirectionalLight, Group, HemisphereLight, InstancedMesh, Matrix4, Mesh,
  MeshBasicMaterial, Object3D, PCFShadowMap, PerspectiveCamera, Plane, PlaneGeometry, PointLight, Raycaster, RingGeometry, Scene, SphereGeometry, Timer, Vector2, Vector3,
  WebGLRenderer,
} from 'three';
import { APPLES_PER_TREE, HOME, OUTFITS, ROOM, RUG, TREES, YARD, canWalk, itemIds, land, outfitIds } from '../lib/village';
import type { ItemId, OutfitId, Place, Season, Spot, Village, Wear } from '../lib/village';
import { APPLE_SPOTS, SEASONS, apple, appleTree, bed, chest, house, island, itemModels, lightMaterial, mailbox, nuti, placeOf, room, studyDesk, wardrobe } from './models';

export type VillageScene = ReturnType<typeof createScene>;
export type Pictures = Record<ItemId | 'apple' | 'chest' | 'mail' | 'wardrobe', string>;
export type Labels = Record<Spot, { x: number; y: number }>;
type Point = [number, number, number];

const FLAKES = 36;
const WALK_SPEED = 3.6; // 1초에 가는 칸 수
const RING_EVERY = 2.4; // 우체통이 다시 뛰기까지의 초

// 곳마다 카메라가 내려다보는 방향과, 화면 안에 다 들어와야 하는 곳
const VIEWS = {
  yard: { ground: YARD, start: HOME, from: new Vector3(0, 1.12, 1).normalize(), edges: [[-4.5, -0.9, 5], [4.5, -0.9, 5], [-4.5, 0, -5], [4.5, 0, -5], [-1.5, 2.6, -4.5], [-0.7, 2.8, -4], [2.5, 1.95, -4]] as Point[] },
  room: { ground: ROOM, start: RUG, from: new Vector3(0, 0.95, 1).normalize(), edges: [[-3.55, -0.5, 3.6], [3.55, -0.5, 3.6], [-3.5, 3.2, -3.4], [3.5, 3.2, -3.4]] as Point[] },
};
// 무언가를 열었을 때 카메라가 다가가서 보는 곳
const CLOSE: Partial<Record<Spot, Point[]>> = {
  chest: [[-3.4, 0, 0.2], [1.2, 0, 0.2], [-3.4, 2.6, -3.4], [1.2, 2.6, -3.4]],
  desk: [[-0.2, 0, 0.9], [3.5, 0, 0.9], [-0.2, 2.2, -3], [3.5, 2.2, -3]],
  wardrobe: [[-0.3, 0, -0.9], [3.3, 0, -0.9], [-0.3, 2.7, -3.2], [3.3, 2.7, -3.2]],
  mail: [[-3.2, 0, -0.6], [3.2, 0, -0.6], [-3.2, 2.4, -4.4], [3.2, 2.4, -4.4]],
};
// 이름표를 띄울 자리
const LABELS: Record<Spot, Point> = { chest: [-2.25, 1.55, -2.3], desk: [2.2, 1.62, -1], wardrobe: [2.42, 2.6, -2.8], exit: [0, 0.35, 2.9], home: [-1.9, 1.62, -2.55], mail: [0.75, 1.75, -2] };

// calm: 움직임을 줄인 기기. 누티가 바로 옮겨 가고 눈과 꽃잎이 날리지 않는다
// onLabels: 카메라가 바뀔 때마다 이름표를 띄울 화면 속 자리를 알려 준다
export function createScene(host: HTMLElement, { season, calm, onLabels }: { season: Season; calm: boolean; onLabels: (labels: Labels) => void }) {
  // 그래픽 카드가 없거나 느린 기기에서는 가볍게 그린다: 그림자와 날리는 것을 빼고, 달라진 것이 있을 때만 그린다
  const probe = document.createElement('canvas').getContext('webgl2');
  const drawer = probe?.getParameter(probe.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL ?? probe.RENDERER);
  probe?.getExtension('WEBGL_lose_context')?.loseContext();
  let light = /swiftshader|llvmpipe|basic render/i.test(String(drawer));
  let frames = 0;
  let average = 1 / 60; // 한 장면을 그리는 데 걸린 시간(초)의 평균
  let restless = 0; // 가볍게 그릴 때 더 그려야 하는 장면 수
  const stir = () => { restless = 3; };

  const renderer = new WebGLRenderer({ antialias: !light, alpha: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;

  const world = new Scene();
  const sky = new HemisphereLight();
  const sun = new DirectionalLight();
  sun.position.set(-5, 9, 6);
  sun.castShadow = !light;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.radius = 4;
  sun.shadow.normalBias = 0.03;
  Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 24 });
  const lampLight = new PointLight('#ffb45c', 0, 7); // 마을에서는 문 앞, 집에서는 책상 등
  world.add(sky, sun, lampLight);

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

  let night = false;
  function paintLight() {
    const indoors = place === 'room';
    sky.color.set(night ? (indoors ? '#c3adca' : '#8c9be0') : '#fff8f2');
    sky.groundColor.set(night ? '#4b3f63' : '#f2d9c4');
    sky.intensity = night ? 1.35 : 1.95;
    sun.color.set(night ? '#b4c2ff' : '#ffedd2');
    sun.intensity = night ? (indoors ? 0.4 : 0.9) : (indoors ? 1.6 : 1.95);
    lampLight.intensity = night ? 8 : 0;
    lampLight.position.set(...(indoors ? [2.4, 1.75, -0.6] : [-1.5, 1.1, -1.9]) as Point);
    lightMaterial.color.set(night ? '#ffffff' : '#e9e2d2');
    glowMaterial.opacity = night ? 0.3 : 0;
    home.glass.material.color.set(night ? '#34406e' : '#bfe3f2');
  }

  // ── 집 안 ──
  let place: Place = 'room';
  const home = room();
  const furniture = new Group();
  const treasure = chest();
  const roomLamp = new Mesh(glowShape, glowMaterial);
  roomLamp.position.set(2.45, 0.86, -0.85);
  for (const [model, at, turn, tile, size] of [
    [treasure.group, [-2.25, 0, -2.38], 0.08, 0, 1.12], [bed(), [-2.25, 0, 1.62], 0, 28, 1], [studyDesk(), [2.3, 0, -0.95], -0.05, 19, 1.05], [wardrobe(), [2.42, 0, -2.86], 0, 5, 1],
  ] as [Group, Point, number, number, number][]) {
    model.position.set(...at);
    model.rotation.y = turn;
    model.scale.setScalar(size);
    model.userData.tile = tile;
    furniture.add(model);
  }
  const indoors = new Group().add(home.group, furniture, roomLamp);

  // ── 마을 ──
  const outdoors = new Group();
  const touchable = new Group(); // 누르면 땅보다 먼저 잡히는 것
  world.add(indoors, outdoors);
  const cottage = house(season);
  cottage.position.set(placeOf(HOME)[0], 0, placeOf(HOME)[2] - 1.5);
  cottage.userData.tile = HOME - YARD.cols;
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
  const post = mailbox();
  const postTile = land.indexOf('M');
  post.group.position.set(...placeOf(postTile));
  post.group.userData.tile = postTile;
  touchable.add(cottage, post.group, ...trees.map(({ tree }) => tree));
  outdoors.add(island(season), touchable);

  // 읽을 편지가 있으면 우체통이 두 번 뛰고 찌르르 울리기를 되풀이한다
  let ringing = false;
  function ring(on: boolean) {
    stir();
    ringing = on;
    post.letters.visible = on;
    post.waves.visible = on && (calm || light);
    post.group.rotation.z = post.group.position.y = 0;
  }
  function moveMailbox(time: number) {
    if (!ringing || calm || light) return;
    const at = time % RING_EVERY;
    const shake = at > 0.7 && at < 1.7 ? Math.sin(((at - 0.7) / 1) * Math.PI) : 0;
    post.group.position.y = at < 0.7 ? Math.abs(Math.sin((at / 0.35) * Math.PI)) * 0.42 : 0;
    post.group.rotation.z = Math.sin(at * 62) * 0.13 * shake;
    post.waves.visible = shake > 0.15;
    post.waves.scale.setScalar(1 + Math.sin(at * 40) * 0.06);
  }

  const models = Object.fromEntries(itemIds.map((id) => [id, itemModels[id](season)])) as Record<ItemId, Group>;
  for (const model of Object.values(models)) model.scale.setScalar(1.15);
  const glow = new Mesh(glowShape, glowMaterial);
  glow.position.y = 0.06;
  glow.raycast = () => {};
  const placed = new Map<number, { id: ItemId; model: Object3D }>();

  // 꾸밀 때 놓을 수 있는 칸
  const spots = new InstancedMesh(new PlaneGeometry(0.86, 0.86).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: '#7a2430', transparent: true, opacity: 0.16, depthWrite: false }), land.length);
  spots.visible = false;
  const cursor = new Mesh(new RingGeometry(0.4, 0.5, 32).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: '#c8324a' }));
  cursor.visible = false;
  outdoors.add(spots);
  world.add(cursor);

  // ── 누티 ──
  let hero = nuti();
  let worn = '{}';
  let tile = RUG;
  let path: number[] = [];
  let arrive: (() => void) | undefined; // 다 걸어가면 할 일
  let pace = 0; // 걷기 시작하고 멈출 때 팔다리가 부드럽게 바뀐다
  const spotFor = (at: number) => placeOf(at, VIEWS[place].ground);
  world.add(hero.group);

  function jumpTo(next: number) {
    tile = next;
    path = [];
    hero.group.position.set(...spotFor(next));
  }

  const discard = (root: Object3D) => root.traverse((node) => { if (node instanceof Mesh) node.geometry.dispose(); });

  function dress(wear: Wear) {
    stir();
    const next = JSON.stringify(wear);
    if (next === worn) return;
    worn = next;
    const { group } = hero;
    hero = nuti(wear);
    hero.group.position.copy(group.position);
    hero.group.rotation.copy(group.rotation);
    world.remove(group);
    discard(group);
    world.add(hero.group);
  }

  function moveNuti(seconds: number, time: number) {
    let heading = 0;
    if (path.length) {
      const goal = new Vector3(...spotFor(path[0]));
      const way = goal.clone().sub(hero.group.position);
      heading = Math.atan2(way.x, way.z);
      const step = seconds * WALK_SPEED;
      if (way.length() <= step) {
        hero.group.position.copy(goal);
        tile = path.shift()!;
        if (!path.length) {
          const next = arrive;
          arrive = undefined;
          next?.();
        }
      } else hero.group.position.add(way.setLength(step));
    }
    pace += ((path.length ? 1 : 0) - pace) * Math.min(1, seconds * 12);
    if (pace > 0.02) stir();
    const turn = Math.atan2(Math.sin(heading - hero.group.rotation.y), Math.cos(heading - hero.group.rotation.y));
    hero.group.rotation.y += turn * Math.min(1, seconds * 10);
    if (Math.abs(turn) > 0.02) stir();
    const swing = Math.sin(time * 13) * 0.7 * pace;
    hero.legs[0].rotation.x = hero.arms[1].rotation.x = swing;
    hero.legs[1].rotation.x = hero.arms[0].rotation.x = -swing;
    hero.group.position.y = Math.abs(Math.sin(time * 13)) * 0.05 * pace;
    if (!calm) hero.head.rotation.z = Math.sin(time * 1.6) * 0.05;
  }

  // ── 날리는 것 ── 봄 꽃잎, 여름 반딧불, 가을 낙엽, 겨울 눈
  const flakes = new InstancedMesh(new SphereGeometry(season === 'winter' ? 0.035 : 0.045, 8, 6), new MeshBasicMaterial({ color: SEASONS[season].falling }), FLAKES);
  flakes.frustumCulled = false;
  flakes.visible = !calm && !light;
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
  outdoors.add(flakes);

  // 잠깐 하는 움직임. 끝나면 false 를 준다
  let motions: ((seconds: number) => boolean)[] = [];

  function dropApple(index: number) {
    if (calm) return;
    const { tree } = trees[index];
    const falling = appleModel.clone();
    let age = 0;
    outdoors.add(falling);
    motions.push((seconds) => {
      age += seconds;
      tree.rotation.z = Math.sin(age * 34) * 0.07 * Math.max(0, 1 - age * 2);
      const bounce = age < 0.4 ? 1.2 - 1.08 * (age / 0.4) ** 2 : 0.12 + 0.3 * Math.max(0, Math.sin(((age - 0.4) / 0.35) * Math.PI));
      falling.position.set(tree.position.x, bounce, tree.position.z + 0.62);
      falling.scale.setScalar(Math.min(1, Math.max(0, (0.95 - age) * 5)));
      if (age < 0.95) return true;
      outdoors.remove(falling);
      tree.rotation.z = 0;
      return false;
    });
  }

  // ── 카메라 ── goal 이 있어야 할 자리, eye 가 지금 자리. 다가갈 때는 eye 가 부드럽게 따라간다
  const camera = new PerspectiveCamera(22, 1, 1, 100);
  let close: Spot | 'nuti' | null = null;
  let gliding = false;
  let glideSpeed = 9; // 문을 드나들 때는 누티에게 천천히 다가간다
  const goal = { target: new Vector3(), distance: 20 };
  const eye = { target: new Vector3(), distance: 20 };

  function look({ target, distance }: typeof eye) {
    camera.position.copy(target).addScaledVector(VIEWS[place].from, distance);
    camera.lookAt(target);
    camera.updateMatrixWorld();
  }

  function aim() {
    const { clientWidth: width, clientHeight: height } = host;
    if (!width || !height) return;
    const { from, edges } = VIEWS[place];
    const { x, z } = hero.group.position;
    const portrait = close === 'nuti' && ([[x - 0.75, -0.08, z], [x + 0.75, -0.08, z], [x, 1.32, z]] as Point[]);
    const near = portrait || (close && close !== 'nuti' && CLOSE[close]);
    const corners = (near || edges).map((at) => new Vector3(...at));
    // 위쪽의 사과 개수와 안내에 가리지 않을 만큼 비운다
    const ceiling = portrait ? 0.6 : near ? 1 - 80 / height : 1 - (height < 320 ? 120 : 236) / height;
    const floor = portrait ? -0.6 : near ? -1 : -0.95;
    goal.target.set((corners[0].x + corners[1].x) / 2, 0, 0);
    goal.distance = 20;
    // 꽉 차는 거리와 가운데를 번갈아 맞춘다. 되풀이할수록 맞는 값에 가까워진다
    for (let round = 0; round < 24; round++) {
      look(goal);
      const seen = corners.map((corner) => corner.clone().project(camera));
      const top = Math.max(...seen.map(({ y }) => y));
      const bottom = Math.min(...seen.map(({ y }) => y));
      const wide = Math.max(...seen.map(({ x }) => Math.abs(x))) / 0.97;
      const tall = (top - bottom) / (ceiling - floor);
      goal.target.z -= ((top + bottom - ceiling - floor) / 2) * goal.distance * Math.tan((camera.fov * Math.PI) / 360) / from.y;
      goal.distance *= Math.sqrt(near && !portrait ? Math.min(wide, tall) : Math.max(wide, tall));
    }
    look(goal);
    onLabels(Object.fromEntries(Object.entries(LABELS).map(([spot, at]) => {
      const { x, y } = new Vector3(...at).project(camera);
      return [spot, { x: ((x + 1) * width) / 2, y: ((1 - y) * height) / 2 }];
    })) as Labels);
    if (!gliding) settle();
    look(eye);
  }

  function settle() {
    gliding = false;
    eye.target.copy(goal.target);
    eye.distance = goal.distance;
  }

  function glide(seconds: number) {
    if (!gliding) return;
    if (!close) glideSpeed = Math.min(9, glideSpeed + seconds * 8);
    const step = 1 - Math.exp(-seconds * glideSpeed);
    eye.target.lerp(goal.target, step);
    eye.distance += (goal.distance - eye.distance) * step;
    if (eye.target.distanceTo(goal.target) + Math.abs(goal.distance - eye.distance) < 0.02) settle();
    look(eye);
  }

  function fit() {
    const { clientWidth: width, clientHeight: height } = host;
    if (!width || !height) return;
    stir();
    // 가볍게 그릴 때는 큰 화면도 50만 점까지만 그리고 늘려서 보여 준다
    renderer.setPixelRatio(Math.min(devicePixelRatio, light ? Math.min(1, Math.sqrt(500_000 / (width * height))) : 2));
    renderer.setSize(width, height);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    aim();
    renderer.render(world, camera); // 크기를 바꾸면 그림이 지워진다. 깜빡이지 않게 바로 다시 그린다
  }

  // ── 물건 그림 ── 단추와 꾸미기 상자, 옷장에 보여 줄 그림을 같은 모양으로 한 번 찍는다
  function takePictures<Id extends string>(subjects: (readonly [Id, () => Object3D, { zoom?: number; up?: number; lift?: number }?])[]) {
    const studio = new Scene();
    const front = new DirectionalLight('#fff0da', 2.2);
    front.position.set(-2, 4, 4);
    studio.add(new HemisphereLight('#ffffff', '#f2d9c4', 2.2), front);
    const lens = new PerspectiveCamera(20, 1, 0.1, 40);
    renderer.setPixelRatio(1);
    renderer.setSize(144, 144);
    const shots = subjects.map(([id, make, { zoom = 2.9, up = 0.42, lift = 0 } = {}]) => {
      const model = make();
      studio.add(model);
      const box = new Box3().setFromObject(model);
      const middle = box.getCenter(new Vector3()).add(new Vector3(0, lift, 0));
      const away = box.getSize(new Vector3()).length() * zoom;
      lens.position.set(0, middle.y + away * up, away);
      lens.lookAt(0, middle.y, 0);
      renderer.render(studio, lens);
      studio.remove(model);
      return [id, renderer.domElement.toDataURL()];
    });
    return Object.fromEntries(shots) as Record<Id, string>;
  }

  // 옷장에 보여 줄 그림. 처음 열 때 한 번만 찍는다
  let outfits: Record<OutfitId, string> | undefined;
  function outfitPictures() {
    if (outfits) return outfits;
    const models: Object3D[] = [];
    outfits = takePictures(outfitIds.map((id) => {
      const { slot } = OUTFITS[id];
      return [id, () => {
        const { group } = nuti({ [slot]: id });
        models.push(group);
        return group;
      }, slot === 'top' ? { zoom: 2.2, up: 0.12 } : { zoom: 1.75, up: 0.2, lift: 0.33 }] as const;
    }));
    models.forEach(discard);
    fit();
    return outfits;
  }

  ring(false);
  treasure.inside.visible = false;
  // 찍는 동안만 원래 자리에서 꺼낸다
  const pose = (make: () => { group: Group }) => () => make().group;
  const samples = { chest: chest(), mail: mailbox(), wardrobe: { group: wardrobe() } };
  samples.chest.group.remove(samples.chest.inside);
  samples.mail.group.remove(samples.mail.waves);
  const pictures: Pictures = takePictures<keyof Pictures>([
    ...itemIds.map((id) => [id, () => models[id]] as const), ['apple', () => appleModel],
    ['chest', pose(() => samples.chest)], ['mail', pose(() => samples.mail)], ['wardrobe', pose(() => samples.wardrobe), { up: 0.25, zoom: 2.7 }],
  ]);
  for (const root of [samples.chest.group, samples.chest.inside, samples.mail.group, samples.mail.waves, samples.wardrobe.group]) discard(root);
  models.lamp.add(glow); // 바닥의 빛은 물건 그림에 넣지 않는다

  // 집과 마을을 오간다. at 은 누티가 설 칸
  function goTo(next: Place, at = VIEWS[next].start) {
    stir();
    const moved = next !== place;
    place = next;
    indoors.visible = place === 'room';
    outdoors.visible = place === 'yard';
    arrive = undefined;
    close = null;
    hero.group.rotation.y = 0;
    jumpTo(at);
    paintLight();
    gliding = false;
    aim();
    if (moved && !calm) renderer.domElement.animate([{ opacity: 0 }, { opacity: 1 }], 350);
  }
  goTo('room');
  fit();
  renderer.domElement.setAttribute('aria-hidden', 'true');
  host.append(renderer.domElement);
  const resized = new ResizeObserver(fit);
  resized.observe(host);

  function lighten() {
    light = true;
    sun.castShadow = flakes.visible = false;
    ring(ringing);
    fit();
  }

  const timer = new Timer();
  renderer.setAnimationLoop(() => {
    timer.update();
    const passed = Math.min(timer.getDelta(), 0.25); // 다른 탭에 다녀와도 건너뛰지 않는다
    const seconds = light ? passed : Math.min(passed, 0.05);
    const time = timer.getElapsed();
    if (light) {
      if (path.length || gliding || motions.length) stir();
      if (restless <= 0) return;
      restless -= 1;
    } else {
      average += (passed - average) * 0.08;
      frames += 1;
      // 1초에 20장면도 못 그린다. 아주 느리면 더 일찍 알아챈다
      if (average > (frames > 30 ? 0.05 : 0.1)) lighten();
    }
    moveNuti(seconds, time);
    if (place === 'yard') moveMailbox(time);
    glide(seconds);
    const lid = close === 'chest' ? -1.15 : 0;
    treasure.lid.rotation.x += (lid - treasure.lid.rotation.x) * (calm || light ? 1 : Math.min(1, seconds * 9));
    treasure.inside.visible = treasure.lid.rotation.x < -0.35;
    motions = motions.filter((motion) => motion(seconds));
    if (flakes.visible && place === 'yard') moveFlakes(time);
    renderer.render(world, camera);
  });

  const ray = new Raycaster();
  const ground = new Plane(new Vector3(0, 1, 0));

  return {
    pictures,
    outfitPictures,
    dress,
    ring,
    goTo,
    setNight(next: boolean) {
      night = next;
      paintLight();
      stir();
    },
    dropApple,
    nutiTile: () => path[0] ?? tile, // 걷는 중이면 곧 밟을 칸

    // 상자나 우체통을 열면 카메라가 다가가고, null 이면 다시 물러난다
    focus(spot: Spot | null) {
      if (spot === close) return;
      stir();
      close = spot;
      gliding = !calm && !light;
      glideSpeed = 9;
      aim();
    },

    // 문을 드나들 때 누티를 크게 잡는다. now 면 다가가지 않고 바로 잡는다
    focusNuti(now = false) {
      stir();
      close = 'nuti';
      gliding = !now;
      glideSpeed = 5;
      flakes.visible = false; // 카메라 바로 앞을 지나가면 얼굴을 가린다
      aim();
    },
    // 크게 잡은 누티에서 천천히 물러나 전체를 보여 준다
    pullBack() {
      stir();
      close = null;
      gliding = true;
      glideSpeed = 0.2; // 누티가 먼저 보이게 천천히 물러나기 시작한다
      flakes.visible = !light;
      aim();
    },

    // 화면의 한 점에 있는 칸. 마을 밖이면 null
    tileAt(clientX: number, clientY: number): number | null {
      const box = renderer.domElement.getBoundingClientRect();
      ray.setFromCamera(new Vector2(((clientX - box.left) / box.width) * 2 - 1, 1 - ((clientY - box.top) / box.height) * 2), camera);
      let hit: Object3D | null = ray.intersectObject(place === 'room' ? furniture : touchable)[0]?.object ?? null;
      while (hit && hit.userData.tile === undefined) hit = hit.parent;
      if (hit) return hit.userData.tile;
      const point = ray.ray.intersectPlane(ground, new Vector3());
      if (!point) return null;
      const { cols, rows } = VIEWS[place].ground;
      const col = Math.floor(point.x + cols / 2);
      const row = Math.floor(point.z + rows / 2);
      return col >= 0 && col < cols && row >= 0 && row < rows ? row * cols + col : null;
    },

    // 저장한 마을과 그림을 맞춘다
    sync({ items, left }: Village) {
      stir();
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
      if (place === 'yard' && (!canWalk(items, tile) || path.some((step) => !canWalk(items, step)))) jumpTo(HOME);
    },

    // 걸어간 뒤 done 을 한다. 가는 길에 다른 곳을 누르면 앞의 done 은 하지 않는다
    walk(steps: number[], done?: () => void) {
      stir();
      arrive = undefined;
      if (calm && steps.length) jumpTo(steps.at(-1)!);
      else path = [...path.slice(0, 1), ...steps];
      if (path.length) arrive = done;
      else done?.();
    },

    showSpots(visible: boolean) {
      stir();
      spots.visible = visible;
    },

    setCursor(at: number | null) {
      stir();
      cursor.visible = at !== null;
      if (at !== null) cursor.position.set(spotFor(at)[0], 0.12, spotFor(at)[2]);
    },

    dispose() {
      renderer.setAnimationLoop(null);
      resized.disconnect();
      const used = new Set<{ dispose(): void }>([glowMaterial, glowMaterial.map!, glowShape, spots, flakes]);
      used.add(home.glass.material);
      for (const root of [world, ...Object.values(models), appleModel]) root.traverse((node) => { if (node instanceof Mesh) used.add(node.geometry); });
      for (const thing of used) thing.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    },
  };
}
