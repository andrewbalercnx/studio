'use client';

import { useEffect, useRef, useState } from 'react';

type Tilt = 'off' | 'asking' | 'on' | 'blocked' | 'unavailable';
type OrientationAPI = typeof DeviceOrientationEvent & { requestPermission?: () => Promise<string> };

const clamp = (n: number) => Math.max(-1, Math.min(1, n));

// Project gravity into screen coordinates so rotation and the Euler angle wrap
// don't flip the scene when a tablet is held nearly upright.
function gravity(beta: number, gamma: number, angle: number) {
  const rad = Math.PI / 180;
  const x = Math.cos(beta * rad) * Math.sin(gamma * rad);
  const y = Math.sin(beta * rad);
  const c = Math.cos(angle * rad),
    s = Math.sin(angle * rad);
  return { x: x * c + y * s, y: y * c - x * s, angle };
}

export function Parallax({ paused }: { paused: boolean }) {
  const anchor = useRef<HTMLSpanElement>(null);
  const [touch, setTouch] = useState(false);
  const [reduce, setReduce] = useState(true);
  const [tilt, setTilt] = useState<Tilt>('off');

  useEffect(() => {
    setTouch(navigator.maxTouchPoints > 0 || matchMedia('(any-pointer: coarse)').matches);
    const media = matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduce(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);

  async function toggle() {
    if (tilt === 'on') {
      setTilt('off');
      return;
    }
    const api = window.DeviceOrientationEvent as OrientationAPI | undefined;
    if (!window.isSecureContext || !api) {
      setTilt('unavailable');
      return;
    }
    setTilt('asking');
    try {
      const allowed = !api.requestPermission || (await api.requestPermission()) === 'granted';
      setTilt(allowed ? 'on' : 'blocked');
    } catch {
      setTilt('blocked');
    }
  }

  useEffect(() => {
    const root = anchor.current?.closest<HTMLElement>('.sp-preview, .sp-play');
    if (!root || paused || reduce) return;
    let frame = 0,
      x = 0,
      y = 0;
    function move(dx: number, dy: number) {
      x = clamp(dx);
      y = clamp(dy);
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        root!.style.setProperty('--view-x', String(x));
        root!.style.setProperty('--view-y', String(y));
      });
    }
    const pointer = (e: PointerEvent) => {
      if (e.pointerType === 'mouse')
        move((2 * e.clientX) / innerWidth - 1, (2 * e.clientY) / innerHeight - 1);
    };
    let origin: ReturnType<typeof gravity> | undefined;
    let timeout: number | undefined;
    const reset = () => {
      origin = undefined;
      move(0, 0);
    };
    const orient = (e: DeviceOrientationEvent) => {
      if (document.hidden || e.beta == null || e.gamma == null || !Number.isFinite(e.beta + e.gamma)) return;
      window.clearTimeout(timeout);
      const point = gravity(e.beta, e.gamma, screen.orientation?.angle ?? window.orientation ?? 0);
      if (!origin || origin.angle !== point.angle) origin = point;
      move((point.x - origin.x) * 4, (point.y - origin.y) * 4);
    };
    function listen() {
      window.clearTimeout(timeout);
      window.removeEventListener('deviceorientation', orient);
      reset();
      if (document.hidden) return;
      window.addEventListener('deviceorientation', orient);
      timeout = window.setTimeout(() => setTilt('unavailable'), 4000);
    }
    if (tilt === 'on') {
      listen();
      document.addEventListener('visibilitychange', listen);
    } else {
      window.addEventListener('pointermove', pointer, { passive: true });
      document.documentElement.addEventListener('pointerleave', reset);
      window.addEventListener('blur', reset);
    }
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(timeout);
      window.removeEventListener('pointermove', pointer);
      window.removeEventListener('blur', reset);
      document.documentElement.removeEventListener('pointerleave', reset);
      window.removeEventListener('deviceorientation', orient);
      document.removeEventListener('visibilitychange', listen);
      root.style.removeProperty('--view-x');
      root.style.removeProperty('--view-y');
    };
  }, [paused, reduce, tilt]);

  return (
    <span ref={anchor} hidden={!touch || reduce || paused}>
      <button type="button" aria-pressed={tilt === 'on'} disabled={tilt === 'asking'} onClick={toggle}>
        {tilt === 'on' ? 'Turn off tilt' : tilt === 'asking' ? 'Requesting tilt…' : 'Enable tilt'}
      </button>
      <small role="status">
        {tilt === 'blocked'
          ? ' Tilt permission denied. Automatic drift continues.'
          : tilt === 'unavailable'
            ? ' Tilt unavailable. Automatic drift continues.'
            : ''}
      </small>
    </span>
  );
}
