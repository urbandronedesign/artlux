// The fingers on the windows of the outputs. Each window says all that lie on it, by places from 0 to 1, so nothing can hang when one word is lost. What a place means is worked out by the app: this page knows no node.
import type { FromPage } from '../wire.ts';

type Fingers = Extract<FromPage, { kind: 'fingers' }>;
/** Moves are told at once, and the next ones together after this time: a glass says up to 240 a second for each finger, and nobody draws faster than this. */
const EVERY = 8, MOST = 40;

/** `name`: of the window. Gives back how to stop: the fingers that are still there are then taken back. */
export function hearFingers(w: Window, name: string, tell: (m: Fingers) => void): () => void {
  const down = new Map<number, [id: number, x: number, y: number]>(), end = new AbortController(), on = { signal: end.signal, passive: false, capture: true };
  let ups: number[] = [], last = -Infinity, timer = 0, stopped = false;
  const say = () => { clearTimeout(timer); timer = 0; last = performance.now(); tell({ kind: 'fingers', name, points: [...down.values()], ups }); ups = []; };
  const soon = () => { if (timer) return; const wait = last + EVERY - performance.now(); if (wait <= 0) say(); else timer = setTimeout(() => { if (!stopped) say(); }, wait) as unknown as number; };
  const place = (e: PointerEvent): [number, number, number] => [e.pointerId, e.clientX / Math.max(1, w.innerWidth), e.clientY / Math.max(1, w.innerHeight)];
  const hear = <K extends keyof WindowEventMap>(k: K, f: (e: WindowEventMap[K]) => void) => w.addEventListener(k, f, on);
  hear('pointerdown', e => {
    // A mouse is one finger, with its left button. A pen is one too.
    if (e.button !== 0 || down.size >= MOST) return;
    down.set(e.pointerId, place(e));
    // Pulled over the edge it is still ours, and its end is told.
    try { w.document.documentElement.setPointerCapture(e.pointerId); } catch { /* it is gone again */ }
    say();
  });
  hear('pointermove', e => { if (!down.has(e.pointerId)) return; if (e.pointerType === 'mouse' && !(e.buttons & 1)) return gone(e, false); down.set(e.pointerId, place(e)); soon(); });
  const gone = (e: PointerEvent, lifted: boolean) => { if (!down.has(e.pointerId)) return; if (lifted) { const was = down.get(e.pointerId)!, p = place(e); if (timer || p[1] !== was[1] || p[2] !== was[2]) { down.set(e.pointerId, p); say(); } ups.push(e.pointerId); } down.delete(e.pointerId); say(); };
  hear('pointerup', e => gone(e, true)); hear('pointercancel', e => gone(e, false)); hear('lostpointercapture', e => gone(e, false));
  const none = () => { if (down.size) { down.clear(); say(); } };
  // Not at `blur`: a finger on the next screen takes the focus there, and those here go on.
  hear('pagehide', none);
  // What the system or the browser would make of a touch: a menu after a long press, a zoom, a pull, a marked text.
  for (const k of ['contextmenu', 'touchstart', 'touchmove', 'wheel', 'dragstart', 'selectstart'] as const) w.addEventListener(k, e => e.preventDefault(), on);
  Object.assign(w.document.documentElement.style, { touchAction: 'none', userSelect: 'none', overscrollBehavior: 'none' });
  return () => { stopped = true; clearTimeout(timer); end.abort(); none(); };
}
