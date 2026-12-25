// One gesture at a time, from the pointer down to its end. Every drag of the canvas passes here, so all of them end in the same ways.
export interface At { clientX: number; clientY: number; pointerId: number }
export interface On<E = PointerEvent> {
  /** With the distance from the start, in pixels of the screen. */
  move?: (e: E, dx: number, dy: number) => void;
  /** Let go. `moved`: false for a click. */
  up?: (e: E, moved: boolean) => void;
  /** Given up: Escape, a pointer that was let go where nobody saw it, another window in front. Everything must be as before. */
  cancel?: () => void;
  /** In each image while it moves: for scrolling at the edges. */
  tick?: (e: E) => void;
}
type Win = Pick<EventTarget, 'addEventListener' | 'removeEventListener'> & { requestAnimationFrame?: (f: () => void) => number };
let now: { give: () => void; again: () => void } | null = null;
/** Keys that only change what the hand does. */
const HELD = ['Shift', 'Control', 'Alt', 'Meta'];
/** Not a plain `true`: Node 24, where the tests run in CI, does not remove a listener that was given that way. */
const CAPTURE = { capture: true } as const;

/** `begun`: no button is down, because the hand took it with a click somewhere else. It moves with the pointer, and the next click ends it. */
export function gesture(e: At, on: On, win: Win = globalThis as unknown as Win, begun = false): void {
  now?.give();
  const x = e.clientX, y = e.clientY;
  let last: PointerEvent | null = null, over = false, down = false;
  const end = () => { over = true; if (now === me) now = null; for (const [k, f, c] of list) win.removeEventListener(k, f, c); };
  const give = () => { if (over) return; end(); on.cancel?.(); };
  const again = () => { if (last && !over) on.move?.(last, last.clientX - x, last.clientY - y); };
  const me = { give, again };
  const move = (ev: PointerEvent) => {
    if (!begun && ev.pointerId !== e.pointerId) return;
    // The button is up already: it was let go over another window.
    if (ev.buttons === 0 && !begun) return give();
    if (!last && Math.hypot(ev.clientX - x, ev.clientY - y) < 4) return;
    const first = !last;
    last = ev;
    again();
    if (first && on.tick && win.requestAnimationFrame) { const f = () => { if (over) return; on.tick!(last!); win.requestAnimationFrame!(f); }; win.requestAnimationFrame(f); }
  };
  const up = (ev: PointerEvent) => { if (begun ? down : ev.pointerId === e.pointerId) { end(); on.up?.(ev, last !== null); } };
  const lost = (ev: PointerEvent) => { if (begun || ev.pointerId === e.pointerId) give(); };
  /** The click that ends it does nothing else, whatever is under it. */
  const press = (ev: PointerEvent) => {
    ev.preventDefault(); ev.stopPropagation();
    if (ev.button) return give();
    down = true;
    const click = (c: Event) => { c.preventDefault(); c.stopPropagation(); };
    win.addEventListener('click', click, { capture: true, once: true }); win.addEventListener('pointerup', () => setTimeout(() => win.removeEventListener('click', click, CAPTURE)), { once: true });
  };
  /** The other keys sleep: a Delete in the middle of a drag would remove what is in the hand. */
  const key = (ev: KeyboardEvent) => { if (HELD.includes(ev.key)) return; ev.preventDefault(); ev.stopPropagation(); if (ev.key === 'Escape') give(); };
  const list = [['pointermove', move], ['pointerup', up], ['pointercancel', lost], ['blur', give], ['keydown', key, CAPTURE], ...(begun ? [['pointerdown', press, CAPTURE]] : [])] as unknown as [string, EventListener, typeof CAPTURE | undefined][];
  now = me;
  for (const [k, f, c] of list) win.addEventListener(k, f, c);
  if (begun) { last = e as PointerEvent; again(); }
}
export const busy = (): boolean => now !== null;
/** What was under the hand moved, not the hand: the last move is done once more. */
export const again = (): void => now?.again();
/** Something else begins, such as a second finger. */
export const giveUp = (): void => now?.give();

// ── steps to undo ───────────────────────────────────────────────────
let count = 0, step = { of: '', key: '', at: -Infinity };
/** For a drag: one step from the pointer down to the pointer up. */
export const newGesture = (what: string) => `${what} ${++count}`;
/** The hand went somewhere else: what comes next is another step, even in the same field. */
export const endStep = (): void => { step = { of: '', key: '', at: -Infinity }; };
/** For keys and pickers, that have no end of their own: a step ends when the thing or the field changes, or after a second without a change. */
export function stepOf(thing: string, t = performance.now()): string {
  step = { of: thing, key: step.of === thing && t - step.at < 1000 ? step.key : newGesture(thing), at: t };
  return step.key;
}
