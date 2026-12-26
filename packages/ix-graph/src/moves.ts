// TouchGesture and TouchOrbit: what the fingers do to a thing, and to the camera that looks at it.
import type { NodeCtx, NodeDef, Point, Value } from '@artlux/ix-contracts';
import { fingersOf, grip, inPicture, meant, noGrip, push, soft, tips, unsoft } from './gesture.ts';
import type { Grip, Moved, Soft } from './gesture.ts';

const num = (v: Value | undefined): number => v as number, TURN = Math.PI * 2;
const place = (x: number, y: number): Value => ({ x, y }) as unknown as Value;
/** One image of the fingers of this node. Off: whoever is down then begins nothing later either. */
function hands(ctx: NodeCtx, g: Grip | undefined, on: boolean, picture: boolean): { grip: Grip; moved: Moved } {
  const all = tips(ctx, ctx.set.Where);
  return grip(on ? g ?? noGrip() : noGrip(), picture ? inPicture(ctx, all) : all, ctx.t, { ups: ctx.ups, taken: ctx.taken ?? [], first: !g || !on || ctx.resumed, reach: typeof ctx.set.Reach === 'number' ? ctx.set.Reach : 500 });
}

interface Moves { grip: Grip; /** What is moved flat: `a` = scale × cos, `b` = scale × sin, then where the origin lands. */ zoom: number; turned: number; x: number; y: number; drag: Point; pan: Point }
const gesture: Pick<NodeDef<any>, 'create' | 'update' | 'live'> = { live: true, create: () => null, update: (ctx, i, m: Moves | null) => {
  const { grip: g, moved } = hands(ctx, m?.grip, i.Enabled !== false, ctx.set.Units !== 'Millimetres');
  let s: Omit<Moves, 'grip'> = m ?? { zoom: 0, turned: 0, x: 0, y: 0, drag: { x: 0, y: 0 }, pan: { x: 0, y: 0 } };
  // The size is counted as doublings, so that in and out are the same way.
  const lo = Math.log2(Math.max(0.01, num(i['Zoom Min']))), limits: Soft = { lo, hi: Math.max(lo, Math.log2(Math.max(0.01, num(i['Zoom Max'])))), wide: 0.25 }, at0 = unsoft(limits, Math.min(limits.hi, Math.max(limits.lo, 0)));
  if (!m || ctx.events.some(e => e.pin === 'Reset')) s = { zoom: at0, turned: 0, x: 0, y: 0, drag: { x: 0, y: 0 }, pan: { x: 0, y: 0 } };
  const drag = fingersOf(ctx.set['Drag With']), zoom = fingersOf(ctx.set['Zoom With']), turn = fingersOf(ctx.set['Rotate With']), pan = fingersOf(ctx.set['Pan With']), does = meant(moved.count, [drag, zoom, turn, pan]);
  if (does) {
    const is = (n: number) => n === does, { dx, dy, centre: c } = moved;
    if (is(drag)) s = { ...s, drag: { x: s.drag.x + dx, y: s.drag.y + dy } };
    const raw = is(zoom) && moved.grown !== 1 ? push(limits, s.zoom, Math.log2(moved.grown)) : s.zoom, k = 2 ** (soft(limits, raw) - soft(limits, s.zoom)), a = is(turn) ? moved.turned * Math.PI / 180 : 0, cos = Math.cos(a) * k, sin = Math.sin(a) * k, px = is(pan) ? dx : 0, py = is(pan) ? dy : 0;
    // Around the place between the fingers: what is there stays there.
    const x = s.x - c.x, y = s.y - c.y;
    s = { ...s, zoom: raw, turned: s.turned + a * 180 / Math.PI, x: c.x + cos * x - sin * y + px, y: c.y + sin * x + cos * y + py, pan: { x: s.pan.x + px, y: s.pan.y + py } };
  }
  const size = 2 ** soft(limits, s.zoom), r = s.turned * Math.PI / 180, a = Math.cos(r) * size, b = Math.sin(r) * size, flat = [a, 0, b, 0, 0, size, 0, 0, -b, 0, a, 0, s.x, 0, s.y, 1], up = [a, -b, 0, 0, b, a, 0, 0, 0, 0, size, 0, s.x, -s.y, 0, 1], made = (l: number[]): Value => ({ kind: 'transform', m: l.map(v => v + 0) });
  return { out: { Transform: made(flat), 'Transform 3D': made(up), Drag: place(s.drag.x, s.drag.y), Pan: place(s.pan.x, s.pan.y), Zoom: size, Rotate: s.turned, Active: does > 0, Fingers: moved.count }, memory: { ...s, grip: g } satisfies Moves };
} };

/** What the camera is on its way to, and where it is. `pitch` and `far` (the logarithm of the distance) as they are pushed: `soft` keeps them inside. */
interface Look { yaw: number; pitch: number; far: number; x: number; y: number; z: number }
interface Orbit { grip: Grip; to: Look; now: [number, number, number, number, number, number]; /** Untouched: it follows its inputs. */ first: boolean; /** On its way by itself. */ glides: boolean }
/** A way by itself is slower than a hand: one sees where it goes. */
const GLIDE = 3, AT_END = 1e-4;
const orbit: Pick<NodeDef<any>, 'create' | 'update' | 'live'> = { live: true, create: () => null, update: (ctx, i, m: Orbit | null) => {
  const { grip: g, moved } = hands(ctx, m?.grip, i.Enabled !== false, true);
  const nearest = Math.max(1, num(i['Min Distance'])), log = Math.log, far: Soft = { lo: log(nearest), hi: log(Math.max(nearest, num(i['Max Distance']))), wide: 0.15 }, pitch: Soft = { lo: num(i['Min Pitch']), hi: Math.max(num(i['Min Pitch']), num(i['Max Pitch'])), wide: 0.02 };
  const inside = (s: Soft, v: number) => unsoft(s, Math.min(s.hi, Math.max(s.lo, v))), start: Look = { yaw: num(i.Yaw), pitch: inside(pitch, num(i.Pitch)), far: inside(far, log(Math.max(1, num(i.Distance)))), x: num(i['Target X']), y: num(i['Target Y']), z: num(i['Target Z']) };
  let to = m?.to ?? start, first = m?.first ?? true, glides = m?.glides ?? false;
  // The angle between the camera and its first view may be many turns: it goes back the short way.
  const short = (yaw: number) => yaw + Math.round(to.yaw - yaw);
  for (const e of ctx.events) {
    if (e.pin === 'Reset') { to = { ...start, yaw: short(start.yaw) }; first = false; glides = true; }
    if (e.pin === 'Focus') {
      const x = num(i['Focus X']), y = num(i['Focus Y']), z = num(i['Focus Z']), size = num(i['Focus Size']), dx = x - start.x, dz = z - start.z;
      // From outside, so that the thing itself is seen and not the back of it. In the middle there is no outside.
      const yaw = Math.hypot(dx, dz) > Math.max(1, size * 0.25) ? short(-Math.atan2(dx, dz) / TURN) : to.yaw, wide = 2 * Math.tan(num(i.Angle) * Math.PI / 360);
      to = { ...to, x, y, z, yaw, ...(size > 0 && { far: /* Never farther than the first view: a large part would push one away. */ inside(far, log(Math.max(1, Math.min(2 * size / wide, Math.max(1, num(i.Distance)))))) }) }; first = false; glides = true;
    }
  }
  if (first) to = start;
  const around = fingersOf(ctx.set['Orbit With']), zoom = fingersOf(ctx.set['Zoom With']), pan = fingersOf(ctx.set['Pan With']), does = meant(moved.count, [around, zoom, pan]), high = 2 * Math.tan(num(i.Angle) * Math.PI / 360) / 1000;
  if (does && (moved.dx || moved.dy || moved.grown !== 1)) {
    first = glides = false;
    const { dx, dy, centre: c } = moved, away = (l: number) => Math.exp(soft(far, l)), y = -(m?.now[0] ?? to.yaw) * TURN, p = (m?.now[1] ?? soft(pitch, to.pitch)) * TURN;
    // The plane of the picture, in the scene: `u` to the right, `v` up.
    const slide = (l: Look, u: number, v: number): Look => ({ ...l, x: l.x + Math.cos(y) * u - Math.sin(y) * Math.sin(p) * v, y: l.y + Math.cos(p) * v, z: l.z - Math.sin(y) * u - Math.cos(y) * Math.sin(p) * v });
    if (does === around) to = { ...to, yaw: to.yaw + dx * num(i.Speed) / 2000, pitch: push(pitch, to.pitch, dy * num(i.Speed) / 2000) };
    if (does === zoom && moved.grown !== 1) {
      const l = push(far, to.far, -log(moved.grown)), less = away(to.far) - away(l);
      // What is between the fingers stays there: the target goes towards it while one comes nearer.
      to = slide({ ...to, far: l }, c.x * less * high, -c.y * less * high);
    }
    if (does === pan) { const k = away(to.far) * high; to = slide(to, -dx * k, dy * k); }
    const limit = num(i['Pan Limit']), off = Math.hypot(to.x - start.x, to.y - start.y, to.z - start.z), k = off > limit ? limit / off : 1;
    // A part that was looked at may lie outside: from there one gets no farther out.
    if (k < 1) { const before = m ? Math.hypot(m.to.x - start.x, m.to.y - start.y, m.to.z - start.z) : 0, most = Math.max(limit, Math.min(before, off)), q = most / off; to = { ...to, x: start.x + (to.x - start.x) * q, y: start.y + (to.y - start.y) * q, z: start.z + (to.z - start.z) * q }; }
  }
  const goal = [to.yaw, soft(pitch, to.pitch), Math.exp(soft(far, to.far)), to.x, to.y, to.z] as Orbit['now'], wait = num(i.Smooth) * 1000 * (glides ? GLIDE : 1), share = !m || first || wait <= 0 ? 1 : 1 - Math.exp(-ctx.dt / wait);
  const now = goal.map((v, k) => { const a = m?.now[k] ?? v; return Math.abs(v - a) < AT_END * (k < 2 ? 0.1 : 1) ? v : a + (v - a) * share; }) as Orbit['now'];
  if (glides && now.every((v, k) => v === goal[k])) glides = false;
  return { out: { Yaw: now[0], Pitch: now[1], Distance: now[2], 'Target X': now[3], 'Target Y': now[4], 'Target Z': now[5], Active: does > 0 }, memory: { grip: g, to, now, first, glides } satisfies Orbit };
} };

export const TOUCH_MOVES: Record<string, Pick<NodeDef<any>, 'create' | 'update' | 'live'>> = { 'artlux/touch-gesture@1': gesture, 'artlux/touch-orbit@1': orbit };
