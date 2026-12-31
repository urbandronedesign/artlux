// The view of one place: wheel, trackpad, two fingers, pan, and scrolling at the edges during a drag. Written on the page, never through React.
import { useEffect, useRef } from 'react';
import { useApi } from './api.ts';
import { fit, NAMES, opening, READ, readable, zoomAt } from './geometry.ts';
import type { Box, Cam, XY } from './geometry.ts';
import { again, busy, gesture, giveUp } from './gesture.ts';
import type { At, On } from './gesture.ts';
import type { Selection } from './api.ts';
import { useIsoEffect } from './live.ts';

/** Below this nothing small can be aimed at. */
export const FAR = 0.42;
/** Pixels from the edge where a drag scrolls the view, and the most it scrolls in one image. */
const EDGE = 28, SPEED = 14;
/** Places whose view is remembered. */
const PLACES = 200;

/** Where the author left each place is kept in the View, by `key`. `look`: all there is, where its flow starts, and what matters most. `mine`: is this selection of this place? */
export function useCamera(key: string, look: { all: () => Box | null; start: () => Box | null; focus: () => Box | null }, mine: (s: Selection) => boolean) {
  const api = useApi(), cv = useRef<HTMLDivElement>(null), world = useRef<HTMLDivElement>(null), at = useRef({ key, cam: { x: 0, y: 0, z: 1 } as Cam, mine: false, all: false }), what = useRef({ look, mine }), later = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  what.current = { look, mine };
  const cam = () => at.current.cam;
  const store = () => {
    if (later.current === undefined) return;
    clearTimeout(later.current); later.current = undefined;
    const { key: k, cam: c, mine } = at.current, { [k]: _, ...others } = api.view.get().cams ?? {};
    api.view.set({ cams: mine ? { ...Object.fromEntries(Object.entries(others).slice(1 - PLACES)), [k]: c } : others });
  };
  const put = (c: Cam, mine: boolean) => {
    at.current.cam = c; at.current.mine = mine; at.current.all = false;
    const e = cv.current, w = world.current;
    if (!e || !w) return;
    w.style.transform = `translate(${c.x}px,${c.y}px) scale(${c.z})`; w.style.setProperty('--z', c.z.toFixed(4)); w.style.setProperty('--vw', String(e.clientWidth)); w.style.setProperty('--t', `${Math.min(32, Math.max(13, 10 / c.z)).toFixed(2)}px`);
    const g = 16 * c.z * (c.z < 0.6 ? 2 : 1) * (c.z < 0.3 ? 2 : 1);
    e.style.backgroundSize = `${g}px ${g}px`; e.style.backgroundPosition = `${c.x}px ${c.y}px`;
    const hid = e.classList.contains('less');
    e.classList.toggle('less', c.z < (api.small ? 0.7 : READ - 0.001)); e.classList.toggle('far', c.z < (api.small ? 0.55 : NAMES));
    // The values were not written while they were hidden: all at once now, also when nothing plays.
    if (hid && !e.classList.contains('less')) api.painter.all();
  };
  const keep = (c: Cam, mine = true) => { put(c, mine); clearTimeout(later.current); later.current = setTimeout(store, 250); };
  const first = () => { const e = cv.current; return e?.clientWidth ? api.small ? fit(what.current.look.all(), e.clientWidth, e.clientHeight, 1, 26) : opening(what.current.look.all(), what.current.look.start(), e.clientWidth, e.clientHeight) : null; };
  const start = () => { const c = first(); if (c) put(c, false); };
  /** Everything. Pressed again, with nothing in between: large enough to read. */
  const whole = () => {
    const e = cv.current, l = what.current.look;
    if (!e?.clientWidth) return;
    // Again only if all is still there to see: a panel, or a new node, may have come in between.
    const f = fit(l.all(), e.clientWidth, e.clientHeight), c = cam(), again = at.current.all && Math.abs(f.x - c.x) + Math.abs(f.y - c.y) < 1 && Math.abs(f.z - c.z) < 0.001;
    keep(again ? readable(l.all(), l.focus(), e.clientWidth, e.clientHeight) : f, false);
    at.current.all = !again;
  };
  useIsoEffect(() => {
    at.current = { ...at.current, key };
    const c = api.view.get().cams?.[key];
    if (c) put(c, true); else start();
    return store;
  }, [key]);
  const toWorld = (ev: { clientX: number; clientY: number }): XY => { const r = cv.current!.getBoundingClientRect(), c = cam(); return [(ev.clientX - r.left - c.x) / c.z, (ev.clientY - r.top - c.y) / c.z]; };

  useEffect(() => {
    const e = cv.current!;
    // A panel that opens or closes changes neither the zoom nor the place of anything on the screen. Only another size of the window itself shows everything again, and only when nobody has touched anything here.
    let was: { x: number; y: number; w: number; h: number } | null = null;
    // In the help there is less room: there, all is shown again whenever the place itself has another size.
    const ro = new ResizeObserver(() => {
      const r = e.getBoundingClientRect(), now = { x: r.left, y: r.top, w: api.small ? r.width : innerWidth, h: api.small ? r.height : innerHeight }, old = was;
      if (!r.width) return;
      was = now;
      if (!old) { if (!at.current.mine) start(); return; }
      if (now.w !== old.w || now.h !== old.h) { if (busy()) at.current.mine = true; if (!at.current.mine) start(); return; }
      if (now.x === old.x && now.y === old.y) return;
      const c = { ...cam(), x: cam().x + old.x - now.x, y: cam().y + old.y - now.y };
      if (at.current.mine) keep(c); else put(c, false);
    });
    ro.observe(e);
    // Whoever chooses, adds or moves something here has a view: it stays.
    // Only when the choice itself is another one: a message that goes away or a wire under the hand is no choice, and Fit pressed again must still know the first time.
    let sel = api.now.get().sel;
    const chose = api.now.subscribe(() => { const s = api.now.get().sel; if (s === sel) return; sel = s; if (s && !at.current.mine && what.current.mine(s)) keep(cam()); });
    // A wheel zooms. A trackpad tells itself by moving sideways, or by a pinch, that comes with Ctrl.
    let pad = -Infinity;
    const wheel = (ev: WheelEvent) => {
      ev.preventDefault();
      const r = e.getBoundingClientRect(), c = cam(), unit = ev.deltaMode === 1 ? 16 : 1, turned = ev.shiftKey && !ev.deltaX, dx = (turned ? ev.deltaY : ev.deltaX) * unit, dy = turned ? 0 : ev.deltaY * unit;
      if (!ev.ctrlKey && (dx || ev.timeStamp - pad < 500)) { pad = ev.timeStamp; keep({ ...c, x: c.x - dx, y: c.y - dy }); }
      else keep(zoomAt(c, ev.clientX - r.left, ev.clientY - r.top, Math.exp(-Math.max(-200, Math.min(200, ev.deltaY)) * (ev.ctrlKey ? 0.008 : 0.0015))));
      again();
    };
    // Two fingers: the point between them stays under them.
    const fingers = new Map<number, XY>();
    let from: { cam: Cam; at: XY; far: number } | null = null;
    const pinch = () => { const [a, b] = [...fingers.values()] as [XY, XY], r = e.getBoundingClientRect(); return { at: [(a[0] + b[0]) / 2 - r.left, (a[1] + b[1]) / 2 - r.top] as XY, far: Math.max(1, Math.hypot(a[0] - b[0], a[1] - b[1])) }; };
    const down = (ev: PointerEvent) => {
      if (ev.pointerType !== 'touch') return;
      fingers.set(ev.pointerId, [ev.clientX, ev.clientY]);
      if (fingers.size < 2) return;
      ev.stopPropagation(); giveUp();
      from = fingers.size === 2 ? { cam: cam(), ...pinch() } : null;
    };
    const move = (ev: PointerEvent) => {
      if (!fingers.has(ev.pointerId)) return;
      fingers.set(ev.pointerId, [ev.clientX, ev.clientY]);
      if (!from) return;
      const n = pinch(), z = zoomAt(from.cam, from.at[0], from.at[1], n.far / from.far);
      keep({ z: z.z, x: z.x + n.at[0] - from.at[0], y: z.y + n.at[1] - from.at[1] });
    };
    const lift = (ev: PointerEvent) => { if (fingers.delete(ev.pointerId)) from = null; };
    e.addEventListener('wheel', wheel, { passive: false }); e.addEventListener('pointerdown', down, true);
    addEventListener('pointermove', move); addEventListener('pointerup', lift); addEventListener('pointercancel', lift);
    return () => { ro.disconnect(); chose(); e.removeEventListener('wheel', wheel); e.removeEventListener('pointerdown', down, true); removeEventListener('pointermove', move); removeEventListener('pointerup', lift); removeEventListener('pointercancel', lift); };
  }, []);

  const pan = (e: React.PointerEvent, click?: () => void) => {
    const c = cam(), mine = at.current.mine, end = () => cv.current?.classList.remove('panning');
    cv.current!.classList.add('panning');
    gesture(e, { move: (_, dx, dy) => put({ ...c, x: c.x + dx, y: c.y + dy }, true), up: (_, moved) => { end(); if (moved) keep(cam()); else click?.(); }, cancel: () => { end(); put(c, mine); } });
  };
  /** A drag of something on the canvas: near an edge the view goes on by itself. Given up, the view is back too. */
  const drag = (e: At, on: On, begun = false) => {
    // Nothing can be moved here: the hand moves the view, and a click still chooses.
    if (api.readOnly) return pan(e as React.PointerEvent, () => on.up?.(e as PointerEvent, false));
    const c = cam(), mine = at.current.mine;
    // Only when the hand went towards that edge: a node that stands there can still be picked up.
    const side = (p: number, a: number, b: number, p0: number) => { const l = p - a, r = b - p; return l < EDGE && l >= 0 && p < p0 ? (EDGE - l) / EDGE : r < EDGE && r >= 0 && p > p0 ? (r - EDGE) / EDGE : 0; };
    let moved = false;
    gesture(e, {
      ...on,
      tick: ev => {
        const r = cv.current?.getBoundingClientRect();
        if (!r) return;
        const dx = side(ev.clientX, r.left, r.right, e.clientX), dy = side(ev.clientY, r.top, r.bottom, e.clientY), n = cam();
        if (!dx && !dy) return;
        moved = true; put({ ...n, x: n.x + dx * SPEED, y: n.y + dy * SPEED }, true); again();
      },
      up: (ev, m) => { if (moved) keep(cam()); on.up?.(ev, m); },
      cancel: () => { if (moved) put(c, mine); on.cancel?.(); },
    }, undefined, begun);
  };
  // Only refs inside, so the first one serves for ever: what is given to a memo stays the same.
  const fixed = useRef({ zoom: () => cam().z, drag }).current;
  return { cv, world, cam, whole, toWorld, pan, ...fixed };
}
