// WorldToScreen: from a place in a 3D scene to its place in the picture, so that a ring or a word can stand on an animal.
// It is counted here and not on the page: so it has the camera of this same image. What only the page knows (a Flock, a Scatter, particles) comes back an
// image or two later, with its speed and its moment: it is carried on to now, and the ring stays on its fish.
import { isRef } from '@artlux/ix-contracts';
import type { Drawn, NodeCtx, NodeOut, Ref, Transform, Value } from '@artlux/ix-contracts';
import { found } from './actor.ts';
import { fits } from './convert.ts';

type Values = Record<string, Value>;
type V3 = [number, number, number];
export const TO_SCREEN = 'artlux/world-to-screen@1';
/** Which of them were asked in this frame, by the values of the frame: the page is told of them, though no picture names them. */
const asked = new WeakMap<object, string[]>();
export const askFor = (values: object, key: string): void => { const l = asked.get(values); if (l) l.push(key); else asked.set(values, [key]); };
export const askedIn = (values: object): readonly string[] => asked.get(values) ?? [];
export const refsOf = (v: Value | undefined): Ref[] => ([v ?? []].flat(2) as unknown[]).filter(isRef);

const TURN = Math.PI * 2, FAR = 100_000, OLDEST = 100, num = (v: Value | undefined, or: number, a = -Infinity, b = Infinity): number => Math.min(b, Math.max(a, typeof v === 'number' && Number.isFinite(v) ? v : or));
const less = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a: V3): V3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/** An eye as the picture has it: ix-draw, three-d/around.ts and stage.ts `point`. test/page/particles.ts holds both side by side. */
export interface Lens { at: V3; right: V3; up: V3; /** Away from what it looks at. */ back: V3; flat: boolean; /** Picture units for one unit of the scene: at distance 1, or everywhere when it is flat. */ large: number; shift: [number, number] }
export function lensOf(d: Pick<Drawn, 'use' | 'in'> | null): Lens {
  const i = d?.in ?? {}, orbit = d?.use !== 'artlux/camera@1', to: V3 = [num(i['Target X'], 0), num(i['Target Y'], 0), num(i['Target Z'], 0)]; let at: V3;
  if (orbit) { const p = num(d ? i.Pitch : 0.05, 0.05, -0.2499, 0.2499) * TURN, y = -num(d ? i.Yaw : -0.07, 0) * TURN, away = num(i.Distance, 1200, 1); at = [to[0] + Math.sin(y) * Math.cos(p) * away, to[1] + Math.sin(p) * away, to[2] + Math.cos(y) * Math.cos(p) * away]; }
  else at = [num(i.X, 0), num(i.Y, 300), num(i.Z, 1200)];
  const angle = num(i.Angle, 45, 1, 160) * Math.PI / 180, flat = !orbit && i.Flat === true, roll = orbit ? 0 : num(i.Roll, 0) * Math.PI / 180, way = less(at, to), away = Math.hypot(...way);
  const back: V3 = away ? unit(way) : [0, 0, 1], above = Math.abs(way[0]) + Math.abs(way[2]) < 1e-6 && away > 0, x = unit(cross(above ? [0, 0, at[1] > to[1] ? -1 : 1] : [0, 1, 0], back)), y = cross(back, x), c = Math.cos(roll), s = Math.sin(roll), half = Math.tan(angle / 2);
  const mix = (a: V3, p: number, b: V3, q: number): V3 => [a[0] * p + b[0] * q, a[1] * p + b[1] * q, a[2] * p + b[2] * q];
  return { at, right: mix(x, c, y, s), up: mix(y, c, x, -s), back, flat, large: 500 / (flat ? Math.max(away, 1e-6) * half : half), shift: orbit ? [0, 0] : [num(i['Shift X'], 0, -2, 2), num(i['Shift Y'], 0, -2, 2)] };
}
export interface Shown { x: number; y: number; seen: boolean; scale: number; away: number }
export function onScreen(l: Lens, p: V3, ratio: number): Shown {
  const q = less(p, l.at), z = -dot(q, l.back), before = l.flat || z > 1e-3, scale = !before ? 0 : l.flat ? l.large : l.large / z, away = Math.hypot(...q);
  // Behind the eye there is no place: it is far outside, on the side where one would turn to.
  const k = before ? scale : FAR / (Math.hypot(dot(q, l.right), dot(q, l.up)) || 1), hold = (v: number) => Math.min(FAR, Math.max(-FAR, v)) + 0, x = hold(dot(q, l.right) * k - l.shift[0] * 1000 * ratio), y = hold(-dot(q, l.up) * k + l.shift[1] * 1000);
  return { x, y, seen: before && Math.abs(x) <= 500 * ratio && Math.abs(y) <= 500, scale, away };
}

/** What the page has said of the names on Points: for each `[name, moment, x, y, z, speed x, y, z, is it there, …]`. */
type Told = Value[][];
const EACH = 7;
export function toScreen(ctx: NodeCtx, i: Values, camera: Drawn | null, m: Told | undefined): NodeOut<Told> {
  const gave = ctx.gave?.['#places'], told = Array.isArray(gave) && gave.every(Array.isArray) ? gave as Told : m ?? [], lens = lensOf(camera), ratio = num(i.Ratio, 16 / 9, 0.01, 100), over = i.Transform !== null && typeof i.Transform === 'object' && fits(i.Transform, 'transform') ? (i.Transform as Transform).m : null;
  const at: Value[] = [], seen: boolean[] = [], scale: number[] = [], away: number[] = [];
  const put = (x: number, y: number, z: number, there = true): void => {
    const p: V3 = over ? [over[0]! * x + over[4]! * y + over[8]! * z + over[12]!, over[1]! * x + over[5]! * y + over[9]! * z + over[13]!, over[2]! * x + over[6]! * y + over[10]! * z + over[14]!] : [x, y, z], s = onScreen(lens, p, ratio);
    at.push({ x: s.x, y: s.y }); seen.push(s.seen && there); scale.push(s.scale); away.push(s.away);
  };
  for (const v of [i.Points ?? []].flat(2) as Value[]) {
    if (isRef(v)) {
      const l = told.find(l => l[0] === `${v.run}/${v.node}`); if (!l) continue; const n = l as number[], dt = Math.min(OLDEST, Math.max(0, ctx.t - n[1]!)) / 1000;
      for (let k = 2; k + EACH <= n.length; k += EACH) put(n[k]! + n[k + 3]! * dt, n[k + 1]! + n[k + 4]! * dt, n[k + 2]! + n[k + 5]! * dt, n[k + 6]! > 0);
      continue;
    }
    if (v !== null && fits(v, 'transform')) { const o = (v as Transform).m; put(o[12]!, o[13]!, o[14]!, found(o)); continue; }
    const p = v as { x?: unknown; y?: unknown } | null; if (p && typeof p.x === 'number' && typeof p.y === 'number') put(p.x, 0, p.y);
  }
  return { out: { At: at, Seen: seen, Scale: scale, Distance: away }, ...(told.length && { memory: told }) };
}
