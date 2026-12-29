// 켜 둔 동안 바뀌는 내 위치와 바라보는 방향. 이 화면에서만 쓰고 저장하거나 서버로 보내지 않는다.
// 브라우저는 https 주소와 localhost 에서만 위치를 알려 준다.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Campus, Point } from '../lib/data';

export type Position = { lat: number; lon: number; accuracy: number };
export type LocationState = 'off' | 'finding' | 'on' | 'denied' | 'insecure' | 'unavailable';

// iOS 의 나침반 값, 그리고 iOS 에서 나침반을 허용받는 함수
type CompassEvent = DeviceOrientationEvent & { webkitCompassHeading?: number };
type AskCompass = { requestPermission?: () => Promise<PermissionState> };

// 휴대폰 위쪽이 가리키는 방향. 북쪽이 0, 동쪽이 90이다. 나침반이 없는 기기에서는 null
export function headingOf(event: Pick<CompassEvent, 'alpha' | 'absolute' | 'webkitCompassHeading'>, screenAngle: number) {
  const north = event.webkitCompassHeading ?? (event.absolute && event.alpha !== null ? 360 - event.alpha : null);
  return north === null ? null : (north + screenAngle + 360) % 360;
}

// 자료의 0~1 좌표로 바꾼다
export function pointOf({ bounds: { north, south, west, east } }: Campus, { lat, lon }: Position): Point {
  return [(lon - west) / (east - west), (north - lat) / (north - south)];
}

// 지도에 그린 범위를 벗어났으면 캠퍼스 가운데까지의 거리(m), 안이면 0
export function awayFromCampus(campus: Campus, [x, y]: Point) {
  const near = x > -0.15 && x < 1.15 && y > -0.15 && y < 1.15;
  return near ? 0 : Math.hypot((x - 0.5) * campus.width, (y - 0.5) * campus.height);
}

export type Location = ReturnType<typeof useLocation>;

export function useLocation(campus: Campus) {
  const [state, setState] = useState<LocationState>('off');
  const [position, setPosition] = useState<Position | null>(null);
  const [heading, setHeading] = useState<number | null>(null);
  const watch = useRef<number>(null);

  const turn = useCallback((event: Event) => {
    const next = headingOf(event as CompassEvent, screen.orientation?.angle ?? 0);
    // 손떨림마다 다시 그리지 않도록 3도 넘게 돌았을 때만 바꾼다
    if (next !== null) setHeading((now) => (now !== null && Math.abs(((next - now + 540) % 360) - 180) < 3 ? now : next));
  }, []);
  const listen = useCallback((on: boolean) => {
    // 안드로이드는 북쪽 기준 값을 따로 보내고, iOS 는 deviceorientation 에 넣어 보낸다
    for (const name of ['deviceorientationabsolute', 'deviceorientation']) {
      if (on) window.addEventListener(name, turn);
      else window.removeEventListener(name, turn);
    }
  }, [turn]);
  const clear = useCallback(() => {
    listen(false);
    setHeading(null);
    if (watch.current !== null) navigator.geolocation.clearWatch(watch.current);
    watch.current = null;
  }, [listen]);
  useEffect(() => clear, [clear]);

  function stop() {
    clear();
    setPosition(null);
    setState('off');
  }

  function start() {
    clear();
    if (!window.isSecureContext) return setState('insecure');
    if (!navigator.geolocation) return setState('unavailable');
    setState('finding');
    // 단추를 누른 바로 그때만 나침반을 허용할지 물을 수 있다. 거절해도 위치는 나온다.
    const compass = window.DeviceOrientationEvent as (typeof DeviceOrientationEvent & AskCompass) | undefined;
    if (compass?.requestPermission) {
      compass.requestPermission().then((answer) => { if (answer === 'granted' && watch.current !== null) listen(true); }, () => {});
    } else listen(true);
    watch.current = navigator.geolocation.watchPosition(
      ({ coords }) => {
        setPosition({ lat: coords.latitude, lon: coords.longitude, accuracy: coords.accuracy });
        setState('on');
      },
      (error) => {
        // 잠깐 놓친 것이면 다시 잡힐 때 위의 함수가 불린다. 그동안 옛 자리에 점을 남기지 않는다.
        setPosition(null);
        if (error.code !== error.PERMISSION_DENIED) return setState('unavailable');
        clear();
        setState('denied');
      },
      { enableHighAccuracy: true, maximumAge: 5_000, timeout: 20_000 },
    );
  }

  // away: 캠퍼스 밖이면 떨어진 거리(m). 그때 point 는 null 이다.
  const { point, away } = useMemo(() => {
    const at = position && pointOf(campus, position);
    const far = at ? awayFromCampus(campus, at) : 0;
    return { point: far ? null : at, away: far };
  }, [campus, position]);
  return { state, point, away, accuracy: position?.accuracy ?? 0, heading, start, stop };
}
