// 옷 입은 누티 사진. 친구 화면처럼 마을이 없는 곳에서 쓴다
import { DirectionalLight, HemisphereLight, Mesh, PerspectiveCamera, Scene, WebGLRenderer } from 'three';
import type { Wear } from '../lib/village';
import { nuti } from './models';

export type Pose = 'wave' | 'stand' | 'face';

// 사진에 담을 가운데 높이와 거리
const FRAMES = { wave: [0.76, 5], stand: [0.76, 5], face: [1.02, 3.1] } as const;
const SIZE = { wave: 560, stand: 560, face: 144 };

const photos = new Map<string, string>();
let studio: { renderer: WebGLRenderer; scene: Scene; lens: PerspectiveCamera } | undefined;

function open() {
  const renderer = new WebGLRenderer({ antialias: true, alpha: true });
  const scene = new Scene();
  const front = new DirectionalLight('#fff0da', 2.2);
  front.position.set(-2, 4, 4);
  scene.add(new HemisphereLight('#ffffff', '#f2d9c4', 2.2), front);
  return { renderer, scene, lens: new PerspectiveCamera(20, 1, 0.1, 40) };
}

function take(wear: Wear, pose: Pose) {
  const { renderer, scene, lens } = studio ??= open();
  const { group, head, arms } = nuti(wear);
  head.rotation.x = -0.12; // 마을에서는 위에서 보지만 여기서는 앞에서 본다
  if (pose === 'wave') arms[0].rotation.z = -1.7;
  const [height, away] = FRAMES[pose];
  renderer.setSize(SIZE[pose], SIZE[pose]);
  lens.position.set(0, height + away * 0.08, away);
  lens.lookAt(0, height, 0);
  scene.add(group);
  renderer.render(scene, lens);
  scene.remove(group);
  group.traverse((node) => { if (node instanceof Mesh) node.geometry.dispose(); });
  return renderer.domElement.toDataURL();
}

// 친구가 많아도 화면이 멈추지 않게 한 장씩 쉬어 가며 찍고, 같은 옷은 다시 찍지 않는다
let queue: Promise<unknown> = Promise.resolve();

export function takePortrait(wear: Wear, pose: Pose): Promise<string> {
  const key = `${pose} ${wear.top} ${wear.hat} ${wear.extra}`;
  const next = queue.then(async () => {
    const taken = photos.get(key);
    if (taken) return taken;
    await new Promise((resolve) => setTimeout(resolve));
    const photo = take(wear, pose);
    photos.set(key, photo);
    return photo;
  });
  queue = next.catch(() => {});
  return next;
}
