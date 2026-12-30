// 손으로 움직이는 캠퍼스 지도와 그 위의 단추
import { t } from '../lib/i18n';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent, PointerEvent, ReactNode } from 'react';
import { Outside } from '../components/Outside';
import { LineIcon } from '../components/icons';
import type { Campus, Point } from '../lib/data';
import type { Location } from './location';
import { FLAT_ZOOM, clampZoom, createScene, drawScene, findHit, findPath, fitView, homeView, modeView, pan, prepare, readLook } from './scene';
import type { Drawn, Look, Me, SceneBuilding, View } from './scene';

// 길찾기. from 은 건물이나 'me'(내 위치)다. routes 는 출발과 도착을 모두 골랐을 때 갈 수 있는 길들이고, 길마다 지나는 점들(자료의 0~1 좌표)이다.
export type Trip = { from?: string; to?: string; routes: Point[][] };

// 위치를 점으로 보여 주지 못하거나 많이 어긋날 수 있을 때의 안내
const LOCATION_NOTE = {
  finding: '내 위치를 찾고 있어요. 허용을 묻는 창이 나오면 허용을 눌러요.',
  denied: '위치 권한이 꺼져 있어요. 브라우저 설정에서 이 사이트의 위치를 허용해 주세요.',
  insecure: '이 주소(http)에서는 위치를 쓸 수 없어요. https 주소로 열어 주세요.',
  unavailable: '위치를 찾지 못했어요. 기기의 위치 기능이 켜져 있는지 확인해 주세요.',
} as const;
const ROUGH = 50; // 오차가 이보다 크면(m) 점이 어긋날 수 있다고 알려 준다

type Props = {
  campus: Campus;
  buildings: SceneBuilding[];
  selected: string | null;
  highlighted: Set<string> | null;
  trip: Trip | null;
  chosen: number; // trip.routes 가운데 고른 길의 차례
  location: Location;
  hint: string | null; // 지도 왼쪽 위에 보이는 안내
  onSelect: (id: string) => void;
  onRoute: (index: number) => void;
  onReset: () => void;
  children: ReactNode; // 지도 위쪽 줄에 놓는 단추
};

export function CampusMap({ campus, buildings, selected, highlighted, trip, chosen, location, hint, onSelect, onRoute, onReset, children }: Props) {
  const [mode, setMode] = useState<2 | 3>(3);
  const scene = useMemo(() => createScene(campus, buildings), [campus, buildings]);
  const routes = useMemo(() => trip?.routes.map((points) => points.map(scene.at)) ?? [], [trip, scene]);
  // 길이 나왔을 때 화면에 다 보여야 하는 점들: 길과 두 건물
  const routeArea = useMemo(
    () => (routes.length ? [...routes.flat(), ...scene.buildings.filter(({ id }) => id === trip?.from || id === trip?.to).flatMap(({ rings }) => rings.flat())] : null),
    [routes, scene, trip],
  );
  const marked = useMemo(() => new Map(buildings.flatMap(({ id, name }): [string, string][] => {
    if (id === trip?.from) return [[id, `${t('출발')} · ${name}`]];
    if (id === trip?.to) return [[id, `${t('도착')} · ${name}`]];
    return id === selected ? [[id, name]] : [];
  })), [buildings, trip, selected]);
  const { state, point, away, accuracy, heading, start, stop } = location;
  const here = useMemo(() => point && scene.at(point), [point, scene]);
  const me = useMemo<Me | null>(() => here && { at: here, heading }, [here, heading]);
  const note = state === 'off' ? null
    : state !== 'on' ? t(LOCATION_NOTE[state])
    : away ? t('지금 캠퍼스 밖이에요 · 약 {}km', Math.max(1, Math.round(away / 1000)))
    : accuracy > ROUGH ? t('위치가 약 {}m까지 어긋날 수 있어요', Math.round(accuracy)) : null;
  // 내가 움직이면 지도도 따라간다. 지도를 직접 움직이거나 다른 곳을 보면 멈춘다.
  const following = useRef(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const compass = useRef<HTMLSpanElement>(null);
  const look = useRef<Look>(null);
  const view = useRef<View>(homeView(3));
  const target = useRef<View>(homeView(3));
  const frame = useRef(0);
  const hits = useRef<Drawn>({ buildings: [], routes: [] });
  const pointers = useRef(new Map<number, Point>());
  const drag = useRef<{ start: Point; last: Point; moved: boolean }>(null);
  const pinch = useRef<{ distance: number; zoom: number }>(null);

  const draw = useCallback(() => {
    const tools = canvas.current && prepare(canvas.current);
    if (!tools) return;
    look.current ??= readLook(canvas.current!);
    hits.current = drawScene(tools.ctx, tools.width, tools.height, view.current, scene, { marked, highlighted, routes, chosen, me, look: look.current });
    compass.current!.style.transform = `rotate(${view.current.angle}rad)`;
  }, [scene, marked, highlighted, routes, chosen, me]);
  // 움직이는 도중에 고른 건물이 바뀌어도 늘 최신 내용으로 그린다
  const latest = useRef(draw);
  const area = useRef(routeArea);

  const animate = useCallback((next: Partial<View>) => {
    target.current = { ...target.current, ...next };
    cancelAnimationFrame(frame.current);
    const step = matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 0.18;
    const tick = () => {
      let done = true;
      for (const key of Object.keys(target.current) as (keyof View)[]) {
        const left = target.current[key] - view.current[key];
        if (Math.abs(left) > 0.002 && step < 1) {
          view.current[key] += left * step;
          done = false;
        } else view.current[key] = target.current[key];
      }
      latest.current();
      if (!done) frame.current = requestAnimationFrame(tick);
    };
    tick();
  }, []);
  const zoomBy = useCallback((times: number) => animate({ zoom: clampZoom(target.current.zoom * times) }), [animate]);

  useEffect(() => {
    latest.current = draw;
    area.current = routeArea;
    draw();
  }, [draw, routeArea]);

  // 고른 건물로 가까이 간다
  useEffect(() => {
    const building = scene.buildings.find(({ id }) => id === selected);
    if (!building) return;
    following.current = false;
    animate({ x: building.center[0], y: building.center[1] - 12, zoom: 2 });
  }, [scene, selected, animate]);

  // 길찾기를 시작하면 고르기 쉽게 캠퍼스 전체를, 길이 나오면 그 길이 다 보이게 한다
  // 내가 걸어서 길이 조금씩 바뀔 때마다 지도를 옮기지는 않도록, 출발과 도착이 바뀌었을 때만 한다.
  const plan = trip && [trip.from, trip.to, routes.length > 0].join();
  const fit = useCallback((points: Point[], tilt: Pick<View, 'angle' | 'pitch'>) => {
    animate(fitView(points, tilt, canvas.current!.clientWidth, canvas.current!.clientHeight));
  }, [animate]);
  useEffect(() => {
    if (plan === null) return;
    following.current = false;
    if (area.current) fit(area.current, target.current);
    else animate({ x: 0, y: 0, zoom: target.current.pitch > 0.95 ? FLAT_ZOOM : 1 });
  }, [plan, fit, animate]);

  useEffect(() => {
    if (here && following.current) animate({ x: here[0], y: here[1], zoom: Math.max(1.6, target.current.zoom) });
  }, [here, animate]);

  // 처음 누르면 켜고, 지도를 딴 데로 옮긴 뒤에 누르면 내 위치로 돌아오고, 그대로 다시 누르면 끈다
  function locate() {
    if (state !== 'on' && state !== 'finding') {
      following.current = true;
      start();
    } else if (here && !following.current) {
      following.current = true;
      animate({ x: here[0], y: here[1] });
    } else stop();
  }

  useEffect(() => {
    const element = canvas.current!;
    const refresh = () => { look.current = null; latest.current(); };
    const size = new ResizeObserver(() => latest.current());
    size.observe(element);
    // 어두운 화면으로 바꾸거나 글꼴을 늦게 받으면 다시 그린다
    const theme = new MutationObserver(refresh);
    theme.observe(document.documentElement, { attributeFilter: ['data-theme'] });
    document.fonts.addEventListener('loadingdone', refresh);
    // React 의 onWheel 은 화면이 같이 내려가는 것을 막지 못해 직접 붙인다
    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      zoomBy(Math.exp(-event.deltaY * 0.0011));
    };
    element.addEventListener('wheel', wheel, { passive: false });
    return () => {
      size.disconnect();
      theme.disconnect();
      document.fonts.removeEventListener('loadingdone', refresh);
      element.removeEventListener('wheel', wheel);
      cancelAnimationFrame(frame.current);
    };
  }, [zoomBy]);

  function reset() {
    following.current = false;
    onReset();
    animate(homeView(mode));
  }

  function changeMode(next: 2 | 3) {
    if (next === mode) return;
    setMode(next);
    if (routeArea && !following.current) fit(routeArea, modeView(next));
    else animate({ ...modeView(next), zoom: clampZoom(target.current.zoom * (next === 2 ? FLAT_ZOOM : 1 / FLAT_ZOOM)) });
  }

  const spot = (event: PointerEvent): Point => {
    const box = canvas.current!.getBoundingClientRect();
    return [event.clientX - box.left, event.clientY - box.top];
  };
  const spread = () => {
    const [a, b] = [...pointers.current.values()];
    return Math.hypot(a[0] - b[0], a[1] - b[1]);
  };

  function onPointerDown(event: PointerEvent<HTMLCanvasElement>) {
    event.currentTarget.setPointerCapture(event.pointerId);
    const point = spot(event);
    pointers.current.set(event.pointerId, point);
    if (pointers.current.size === 1) {
      drag.current = { start: point, last: point, moved: false };
      cancelAnimationFrame(frame.current);
      target.current = { ...view.current };
    } else if (pointers.current.size === 2) {
      pinch.current = { distance: spread(), zoom: view.current.zoom };
      if (drag.current) drag.current.moved = true;
    }
  }

  function onPointerMove(event: PointerEvent<HTMLCanvasElement>) {
    if (!pointers.current.has(event.pointerId)) return;
    const point = spot(event);
    pointers.current.set(event.pointerId, point);
    const now = drag.current;
    if (pinch.current && pointers.current.size === 2) {
      view.current.zoom = clampZoom((pinch.current.zoom * spread()) / pinch.current.distance);
    } else if (now) {
      if (Math.hypot(point[0] - now.start[0], point[1] - now.start[1]) > 5) now.moved = true;
      if (now.moved) following.current = false;
      if (now.moved) view.current = pan(view.current, point[0] - now.last[0], point[1] - now.last[1], event.currentTarget.clientWidth, event.currentTarget.clientHeight);
      now.last = point;
    }
    target.current = { ...view.current };
    if (now?.moved) draw();
  }

  function onPointerEnd(event: PointerEvent<HTMLCanvasElement>) {
    pointers.current.delete(event.pointerId);
    pinch.current = null;
    const [rest] = pointers.current.values();
    if (rest) {
      drag.current = { start: rest, last: rest, moved: true };
      return;
    }
    const tapped = event.type === 'pointerup' && drag.current && !drag.current.moved;
    drag.current = null;
    if (!tapped) return;
    const path = findPath(hits.current.routes, spot(event), chosen);
    const id = findHit(hits.current.buildings, spot(event));
    if (path !== null && path !== chosen) onRoute(path);
    else if (id) onSelect(id);
  }

  function onKeyDown(event: KeyboardEvent) {
    const step = { ArrowLeft: [60, 0], ArrowRight: [-60, 0], ArrowUp: [0, 60], ArrowDown: [0, -60] }[event.key];
    if (step) following.current = false;
    if (step) animate(pan(target.current, step[0], step[1], canvas.current!.clientWidth, canvas.current!.clientHeight));
    else if (event.key === '+' || event.key === '=') zoomBy(1.27);
    else if (event.key === '-') zoomBy(1 / 1.27);
    else if (event.key === 'Home') reset();
    else return;
    event.preventDefault();
  }

  return (
    <>
      <div className="map-head">
        <strong>{t('충주캠퍼스')}</strong>
        {children}
        <div className="map-mode" role="group" aria-label={t('지도 보기 방식')}>
          {([3, 2] as const).map((item) => <button key={item} type="button" aria-pressed={mode === item} onClick={() => changeMode(item)}>{item}D</button>)}
        </div>
      </div>
      <div className="map-stage">
        <canvas
          ref={canvas} tabIndex={0} role="application"
          aria-label={t('캠퍼스 지도. 방향키로 움직이고 +와 -로 확대·축소해요. 건물은 건물 목록에서도 고를 수 있어요.')}
          onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerEnd} onPointerCancel={onPointerEnd} onKeyDown={onKeyDown}
        />
        <div className="map-notes">
          {hint && <span className="map-hint">{hint}</span>}
          <span role="status">{note && <span className="map-note">{note}</span>}</span>
        </div>
        <div className="map-controls">
          <button type="button" aria-label={t('지도 확대')} onClick={() => zoomBy(1.27)}><LineIcon name="plus" /></button>
          <button type="button" aria-label={t('지도 축소')} onClick={() => zoomBy(1 / 1.27)}><LineIcon name="minus" /></button>
          <button type="button" aria-label={t('지도 회전')} onClick={() => animate({ angle: target.current.angle + Math.PI / 6 })}><LineIcon name="rotate-cw" /></button>
          <button type="button" aria-label={t('전체 캠퍼스 보기')} onClick={reset}><LineIcon name="house" /></button>
          <button type="button" aria-label={t('내 위치')} aria-pressed={state === 'on' || state === 'finding'} onClick={locate}><LineIcon name="locate-fixed" /></button>
        </div>
        {/* OpenStreetMap 자료를 쓰는 조건이라 지우면 안 된다 */}
        <Outside className="map-source" href="https://www.openstreetmap.org/copyright"><span>{campus.attribution}</span></Outside>
        <span className="map-compass" ref={compass} aria-hidden="true">↑<br />N</span>
      </div>
    </>
  );
}
