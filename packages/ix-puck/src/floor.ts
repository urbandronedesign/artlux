// A floor without a floor: people who walk about, and a sensor that sees them as a real one does. What it says is a `Seen` (seen.ts), so
// numbers come, stay and get lost here as they will in the room. It needs no table and no puck. In metres, from the middle, y DOWN.
import { MOST_PEOPLE } from '@artlux/ix-contracts';
import type { Point } from '@artlux/ix-contracts';
import { HOW } from './seen.ts';
import type { Seen } from './seen.ts';
import type { Blob } from './track.d.ts';

/** At first as wide as a screen of 16 to 9, so that the picture of a projector fills it. Two of them beside each other: twice as wide. */
export const FLOOR = { name: 'Floor', width: 6.4, height: 3.6 } as const, MOST_ABOUT = 30, SIZES = { min: 1, max: 40 } as const;
/** With a real sensor: two dots for each person, so far apart. */
const APART = 0.2, TREMBLE = 0.03;
/** A dot is lost for a moment about every two seconds. A person is lost about every 40 s, for longer than the tracker waits: then comes back with another number. */
const DOT_LOST = 2, ALL_LOST = 40;
const WALK = 1.1, PULLED = 3, OUTSIDE = 0.3;
/** Somebody who was put there. `to`: where they go. */
export interface Walker extends Point { id: number; to: Point; /** They go about by themselves. */ about: boolean }
interface Body extends Walker { speed: number; rest: number; leaves: boolean; side: number; lost: number; dots: [number, number] }
export interface FloorSave { /** *Like a real sensor*. */ real: boolean; /** In metres. Absent: as FLOOR. */ width?: number; height?: number }

export type Floor = ReturnType<typeof createFloor>;
export function createFloor(changed: () => void, saved?: FloorSave) {
  const bodies = new Map<number, Body>(), size = (v: unknown, or: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(SIZES.max, Math.max(SIZES.min, Math.round(v * 10) / 10)) : or);
  let W = size(saved?.width, FLOOR.width), H = size(saved?.height, FLOOR.height), laid = false;
  /** The size that somebody has written. It waits while the room says how large the floor is. */
  let own = { W, H };
  let real = saved?.real ?? true, off = false, used = false, about = 0, next = 1, seed = 11, last = -1;
  const chance = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; }, within = (p: Point): Point => ({ x: Math.min(W / 2, Math.max(-W / 2, p.x)), y: Math.min(H / 2, Math.max(-H / 2, p.y)) });
  const inside = (): Point => ({ x: (chance() - 0.5) * (W - 0.6), y: (chance() - 0.5) * (H - 0.6) });
  /** The nearest way out. */
  const out = (p: Point): Point => (W / 2 - Math.abs(p.x) < H / 2 - Math.abs(p.y) ? { x: Math.sign(p.x || 1) * (W / 2 + OUTSIDE), y: p.y } : { x: p.x, y: Math.sign(p.y || 1) * (H / 2 + OUTSIDE) });
  const put = (at: Point, walks: boolean): number => { const id = next++; used = true; bodies.set(id, { id, x: at.x, y: at.y, to: walks ? inside() : { ...at }, about: walks, speed: walks ? WALK * (0.6 + chance() * 0.7) : PULLED, rest: 0, leaves: false, side: chance() * Math.PI, lost: 0, dots: [0, 0] }); return id; };
  const goers = () => [...bodies.values()].filter(b => b.about && !b.leaves);
  /** As many as somebody wants: they come in from an edge, and leave over the nearest one. */
  function match() {
    const l = goers();
    for (const b of l.slice(about)) { b.leaves = true; b.to = out(b); }
    for (let k = l.length; k < about && bodies.size < MOST_PEOPLE; k++) { const p = inside(); put(k % 2 ? { x: p.x, y: Math.sign(p.y) * H / 2 } : { x: Math.sign(p.x) * W / 2, y: p.y }, true); }
  }
  function walk(dt: number) {
    for (const b of [...bodies.values()]) {
      if (b.rest > 0) { b.rest -= dt; continue; }
      const dx = b.to.x - b.x, dy = b.to.y - b.y, d = Math.hypot(dx, dy), by = b.speed * dt;
      if (d > by) { b.x += dx / d * by; b.y += dy / d * by; b.side = Math.atan2(dy, dx) + Math.PI / 2; continue; }
      b.x = b.to.x; b.y = b.to.y;
      if (b.leaves) bodies.delete(b.id); else if (b.about) { b.to = inside(); b.rest = chance() < 0.4 ? chance() * 4 : 0; }
    }
  }
  /** What the sensor sees of them now. */
  function dots(dt: number, t: number): Blob[] {
    const l: Blob[] = [], see = (id: number, x: number, y: number) => { if (Math.abs(x) <= W / 2 && Math.abs(y) <= H / 2) l.push({ slot: id, id, tx: x, ty: -y, u: x / W + 0.5, v: 0.5 - y / H, updatedAt: t }); };
    for (const b of bodies.values()) {
      if (!real) { see(b.id * 2, b.x, b.y); continue; }
      if (b.lost > 0) { b.lost -= dt; continue; }
      if (chance() < dt / ALL_LOST) { b.lost = 1 + chance() * 0.5; continue; }
      b.dots.forEach((lost, k) => {
        if (lost > 0) { b.dots[k] = lost - dt; return; }
        if (chance() < dt / DOT_LOST) { b.dots[k] = 0.05 + chance() * 0.25; return; }
        const by = (k ? 1 : -1) * APART, tremble = () => (chance() - 0.5) * 2 * TREMBLE;
        see(b.id * 2 + k, b.x + Math.cos(b.side) * by + tremble(), b.y + Math.sin(b.side) * by + tremble());
      });
    }
    return l;
  }
  /** Whoever stands outside after that comes to the edge. */
  function resized() { for (const b of bodies.values()) { Object.assign(b, within(b)); if (!b.leaves) b.to = within(b.to); else b.to = out(b); } changed(); }
  return {
    /** As large as the room says, to the millimetre; null: as written again. */
    lay(room: { width: number; height: number } | null) {
      const w = room ? room.width : own.W, h = room ? room.height : own.H;
      if (w === W && h === H && laid === !!room) return;
      W = w; H = h; laid = !!room; resized();
    },
    get laid() { return laid; },
    /** Goes on to `t`, ms, and says what the sensor sees. Undefined until somebody is put there: this room has no sensor. */
    look(t: number): Seen | undefined {
      if (!used) return undefined;
      // A window that slept does not walk an hour at once.
      const dt = last < 0 ? 0 : Math.min(0.1, Math.max(0, (t - last) / 1000)); last = t; walk(dt); match();
      return { snap: off ? null : { surfaces: [{ surface: FLOOR.name, scaleX: W, scaleY: H, blobs: dots(dt, t) }] }, ...(real ? HOW : { near: 0, smoothing: 0, predictMs: 0 }) };
    },
    /** Somebody plays here what a sensor would see: then no sensor is asked. */
    get holds() { return bodies.size > 0 || about > 0 || off; },
    get people(): readonly Walker[] { return [...bodies.values()]; }, get about() { return about; }, get real() { return real; }, get off() { return off; }, get width() { return W; }, get height() { return H; },
    setSize(width: number, height: number) { own = { W: size(width, own.W), H: size(height, own.H) }; if (!laid) ({ W, H } = own); resized(); },
    /** Null: so many are there already. */
    add(at: Point): number | null { if (bodies.size >= MOST_PEOPLE) return null; const id = put(within(at), false); changed(); return id; },
    /** Somebody takes them along: they follow as fast as people can run. */
    lead(id: number, to: Point) { const b = bodies.get(id); if (!b || b.leaves) return; Object.assign(b, { about: false, speed: PULLED, rest: 0, to: within(to) }); changed(); },
    take(id: number) { const b = bodies.get(id); if (!b) return; if (b.about) about = Math.max(0, about - 1); bodies.delete(id); changed(); },
    clear() { bodies.clear(); about = 0; changed(); },
    setAbout(n: number) { about = Math.min(MOST_ABOUT, Math.max(0, Math.round(n) || 0)); if (about) used = true; match(); changed(); },
    setReal(on: boolean) { real = on; changed(); }, setOff(on: boolean) { off = on; used = true; changed(); },
    save: (): FloorSave => ({ real, ...((own.W !== FLOOR.width || own.H !== FLOOR.height) && { width: own.W, height: own.H }) }),
  };
}
