// The points of the real table, as this window gets them: feet and fingers alike, in mm. Nothing is filtered, smoothed or guessed here:
// what goes out is what the table has reported, so it can be recorded, and another recognition tried on it later.
import type { Point } from '@artlux/ix-contracts';
import type { TableSize } from '../camera.ts';
import { stand } from '../shared-page.ts';

export type Points = (Point & { id: number; /** Not a hand on a table: somebody at the desk. */ mouse?: true })[];
/**
 * Where the table lies in this window: as large as possible and in its own shape, because a millimetre must stay one; around it is black.
 * Less than 1 % off is a ruler or a rounding, and no other shape: then it fills the window.
 */
export function areaOf(t: TableSize): { x: number; y: number; w: number; h: number } {
  const W = innerWidth, H = innerHeight, k = (W / H) / (t.width / t.height);
  if (!(Math.abs(k - 1) >= 0.01)) return { x: 0, y: 0, w: W, h: H };
  const w = k > 1 ? Math.round(H * t.width / t.height) : W, h = k > 1 ? H : Math.round(W * t.height / t.width);
  return { x: Math.round((W - w) / 2), y: Math.round((H - h) / 2), w, h };
}
/** So long the arrow of a mouse stays after its last move. */
const ARROW_MS = 2000;
export interface Glass { /** All of them now, again: for who has just come. */ again(): void }

export function openGlass(e: HTMLElement, table: () => TableSize, report: (at: number, points: Points) => void): Glass {
  /** Where in the window, not in mm: the size of the table may change under them. */
  const down = new Map<number, { x: number; y: number; mouse: boolean }>();
  let waits: number | null = null;
  const send = () => { if (waits === null) return; const at = waits; waits = null; const t = table(), a = areaOf(t); report(at, [...down].map(([id, p]) => ({ id, x: (p.x - a.x) / a.w * t.width, y: (p.y - a.y) / a.h * t.height, ...(p.mouse && { mouse: true as const }) }))); };
  // The browser gives one report of the table as one event for each point that moved, all with the same time. Told one by one, a puck would
  // stand for a moment with one foot already moved and two not yet.
  const note = (at: number, change: () => void) => { if (waits !== null && waits !== at) send(); change(); if (waits === null) { waits = at; setTimeout(send, 0); } };
  const at = (p: PointerEvent) => ({ x: p.clientX, y: p.clientY, mouse: p.pointerType === 'mouse' });
  const hold = (p: PointerEvent) => { try { e.setPointerCapture(p.pointerId); } catch { /* Made up by a test. */ } };
  let arrow: ReturnType<typeof setTimeout> | undefined;
  const point = (p: PointerEvent) => { if (p.pointerType !== 'mouse') return; clearTimeout(arrow); e.style.cursor = 'default'; stand(e); arrow = setTimeout(() => { e.style.cursor = ''; stand(e); }, ARROW_MS); };
  const on = (p: PointerEvent) => { p.preventDefault(); p.stopPropagation(); if (p.pointerType === 'mouse' && p.button !== 0) return; hold(p); note(p.timeStamp, () => down.set(p.pointerId, at(p))); };
  const move = (p: PointerEvent) => {
    p.stopPropagation(); point(p);
    if (!down.has(p.pointerId)) {
      // This page is newer than the finger: it was loaded again under a puck that lies there. A mouse that comes in with its button down has pressed something else.
      if (p.pointerType === 'mouse' || p.buttons === 0) return;
      hold(p);
    } else if (p.buttons === 0) { off(p); return; }   // Its end was never told.
    const all = p.getCoalescedEvents();
    for (const q of all.length ? all : [p]) note(q.timeStamp, () => down.set(p.pointerId, at(q)));
  };
  const off = (p: PointerEvent) => { p.stopPropagation(); if (down.has(p.pointerId)) note(p.timeStamp, () => down.delete(p.pointerId)); };
  const quiet = (x: Event) => { x.preventDefault(); x.stopPropagation(); };
  // Not `pointermove`: that one waits for the next image of the screen, and several reports arrive as one.
  const raw = 'onpointerrawupdate' in window ? 'pointerrawupdate' : 'pointermove', both = [['pointerdown', on], [raw, move], ['pointerup', off], ['pointercancel', off], ['lostpointercapture', off], ['contextmenu', quiet], ['touchstart', quiet], ...(raw === 'pointermove' ? [] : [['pointermove', quiet]])] as [string, (x: Event) => void][];
  for (const [k, f] of both) e.addEventListener(k, f, { passive: false });
  return {
    again() { waits ??= performance.now(); send(); },
  };
}
