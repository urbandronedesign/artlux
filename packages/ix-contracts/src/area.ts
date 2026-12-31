// The AREA: where the floor that a sensor sees lies in a picture, and the sums from the one to the other. Pure; no sensor and no screen is asked here.
// The sensor speaks in metres from the middle of its surface, y away from it. A drawing speaks in units of its picture: from the middle, 1000 high, y down.
import type { Id } from './values.ts';

export type Pt = [number, number];
export interface RoomArea {
  name: string;
  /** The surface as the sender calls it. '': the first one that sends. */ from: string;
  kind: 'people' | 'touch';
  /** Whose picture it lies on. Several: one picture over several projectors. */ screens: Id[];
  place:
    | { by: 'marks'; /** Metres from the middle of the sensor's surface. */ floor: [Pt, Pt, Pt, Pt]; /** The same four, in the picture: 0..1, from the top left. */ picture: [Pt, Pt, Pt, Pt] }
    | { by: 'numbers'; /** Metres of floor that the picture covers. */ width: number; height: number; /** Where its middle is, metres from the sensor's middle. */ x: number; y: number; turn: 0 | 90 | 180 | 270; mirror: boolean };
  /** Metres. 0: each dot is one person. */ join?: number;
  smooth?: number;      // 0..1
  ahead?: number;       // ms, 0..100
  edgeIn?: number;      // m
  edgeOut?: number;     // m, never below edgeIn
}
/** What a number is while it is not written. */
export const AREA_START = { join: 0.8, smooth: 0.6, ahead: 50, edgeIn: 0.3, edgeOut: 0.5 } as const;

type Marks = Pick<Extract<RoomArea['place'], { by: 'marks' }>, 'floor' | 'picture'>;
const turns = (q: readonly Pt[]): number[] => q.map((a, i) => { const b = q[(i + 1) % 4]!, c = q[(i + 2) % 4]!; return (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]); });
const spread = (q: readonly Pt[]) => Math.abs(q.reduce((s, [x, y], i) => { const [u, v] = q[(i + 1) % 4]!; return s + x * v - u * y; }, 0)) / 2;
/** Three of them as one line: the flattest triangle of them is flatter than `flat`, measured across its longest side. Four equal marks are one too. */
const inLine = (q: readonly Pt[], flat: number) => [0, 1, 2, 3].some(skip => {
  const [a, b, c] = q.filter((_, i) => i !== skip) as [Pt, Pt, Pt];
  const long = Math.max(Math.hypot(b[0] - a[0], b[1] - a[1]), Math.hypot(c[0] - b[0], c[1] - b[1]), Math.hypot(a[0] - c[0], a[1] - c[1]));
  return !(Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) > long * flat);
});
/** Why these four marks say no place, or null. Any way round is good, and a mirrored one too. */
export function badMarks(p: Marks): string | null {
  const sides = [[p.floor, 0.1, 0.25, 'Walk them again.'], [p.picture, 0.01, 0.02, 'Set them again in the picture.']] as const;
  if (sides.some(([q]) => q.length !== 4 || q.some(m => m.length !== 2 || !m.every(Number.isFinite)))) return 'A mark has no place. Walk the marks again.';
  for (const [q, flat, least, again] of sides) {
    if (inLine(q, flat)) return `Three of the marks are in a line. ${again}`;
    const t = turns(q);
    if (t.some(v => v > 0) && t.some(v => v < 0)) return `The marks cross each other, or one dents inwards. Go round them in one direction. ${again}`;
    if (spread(q) < least) return `The marks are too close to each other. ${again}`;
  }
  return null;
}
const within = (v: number | undefined, lo: number, hi: number) => v === undefined || Number.isFinite(v) && v >= lo && v <= hi;
/** Why the room cannot have this area, or null. Its screens are looked at where the room is known. */
export function badArea(a: RoomArea): string | null {
  if (!a.name.trim() || a.name.length > 100) return 'An area needs a name of 1 to 100 letters';
  if (!within(a.join, 0, 10) || !within(a.edgeIn, 0, 10) || !within(a.edgeOut, 0, 10)) return 'The distances of an area are from 0 to 10 m';
  if (!within(a.smooth, 0, 1)) return 'Smooth is from 0 to 1';
  if (!within(a.ahead, 0, 100)) return 'Ahead is from 0 to 100 ms';
  const p = a.place;
  if (p.by === 'marks') return badMarks(p);
  return [p.width, p.height].every(v => v >= 0.1 && v <= 1000) && [p.x, p.y].every(v => within(v, -1000, 1000)) ? null : 'The floor that the picture covers is 0.1 to 1000 m wide and high, and its middle is near the sensor';
}

/** An area that nobody has adjusted yet: by numbers, as large as the surface of the sender, lying straight. */
export function areaDefault(screens: Id[], surface?: { surface?: string; width: number; height: number }): RoomArea {
  return { name: 'Floor', from: surface?.surface ?? '', kind: 'people', screens: [...screens], place: { by: 'numbers', width: surface?.width ?? 4, height: surface?.height ?? 3, x: 0, y: 0, turn: 0, mirror: false } };
}

/** Where the four corners of the picture (top left, round to bottom left) are on the floor, for numbers. The turn is that of Show: clockwise, then the mirror. */
function byNumbers(p: Extract<RoomArea['place'], { by: 'numbers' }>): Marks {
  const picture: Marks['picture'] = [[0, 0], [1, 0], [1, 1], [0, 1]];
  const floor = picture.map(([u, v]): Pt => {
    const a = (p.mirror ? 0.5 - u : u - 0.5) * p.width, b = (0.5 - v) * p.height;
    const [dx, dy] = p.turn === 90 ? [-b, a] : p.turn === 180 ? [-a, -b] : p.turn === 270 ? [b, -a] : [a, b];
    return [p.x + dx, p.y + dy];
  }) as Marks['floor'];
  return { floor, picture };
}
/** Gauss with the largest number first: 8 unknowns, no library. Null: no one answer. */
function solve(m: number[][]): number[] | null {
  const n = m.length;
  for (let c = 0; c < n; c++) {
    let best = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(m[r]![c]!) > Math.abs(m[best]![c]!)) best = r;
    if (Math.abs(m[best]![c]!) < 1e-12) return null;
    [m[c], m[best]] = [m[best]!, m[c]!];
    for (let r = 0; r < n; r++) if (r !== c) { const f = m[r]![c]! / m[c]![c]!; for (let k = c; k <= n; k++) m[r]![k]! -= f * m[c]![k]!; }
  }
  return m.map((row, i) => row[n]! / row[i]!);
}

export interface AreaMap {
  /** Metres of the sensor into units of the picture. */ to(x: number, y: number): Pt;
  /** How many metres it lies outside the picture's edge; 0 inside. */ metres(x: number, y: number): number;
  /** Units of the picture into metres, for the live view. */ back(p: Pt): Pt;
}
/** A point that a slanted picture cannot hold (behind its horizon): far outside, and never NaN. */
const FAR = 1e7, EPS = 1e-6;
/** `size`: of the picture in pixels, only for its shape. Null: the place says nothing. */
export function areaMap(area: Pick<RoomArea, 'place'>, size: { width: number; height: number }): AreaMap | null {
  const p = area.place;
  if (!(size.width > 0 && size.height > 0) || p.by === 'numbers' && !(p.width > 0 && p.height > 0 && [p.x, p.y].every(Number.isFinite))) return null;
  const marks = p.by === 'marks' ? p : byNumbers(p);
  if (p.by === 'marks' && badMarks(p)) return null;
  const tall = 1000, wide = tall * size.width / size.height;
  // From the middle of the marks: there the divisor of the projective map is 1, so it is above 0 on the side of the floor that counts.
  const cx = marks.floor.reduce((s, q) => s + q[0], 0) / 4, cy = marks.floor.reduce((s, q) => s + q[1], 0) / 4;
  const h = solve(marks.floor.flatMap(([fx, fy], i) => {
    const X = fx - cx, Y = fy - cy, u = (marks.picture[i]![0] - 0.5) * wide, v = (marks.picture[i]![1] - 0.5) * tall;
    return [[X, Y, 1, 0, 0, 0, -u * X, -u * Y, u], [0, 0, 0, X, Y, 1, -v * X, -v * Y, v]];
  }));
  if (!h) return null;
  const [a, b, c, d, e, f, g, k] = h as [number, number, number, number, number, number, number, number];
  // The inverse, whole and divided: its third row then says which side of the horizon a place of the picture is on.
  const det = a * (e - f * k) - b * (d - f * g) + c * (d * k - e * g);
  if (!Number.isFinite(det) || Math.abs(det) < 1e-12) return null;
  const i = [(e - f * k) / det, (c * k - b) / det, (b * f - c * e) / det, (f * g - d) / det, (a - c * g) / det, (c * d - a * f) / det, (d * k - e * g) / det, (b * g - a * k) / det, (a * e - b * d) / det] as const;
  const to = (x: number, y: number): Pt => {
    const X = x - cx, Y = y - cy, w = g * X + k * Y + 1;
    return w > EPS ? [(a * X + b * Y + c) / w, (d * X + e * Y + f) / w] : [FAR, FAR];
  };
  const divisor = ([u, v]: Pt) => i[6] * u + i[7] * v + i[8];
  const back = ([u, v]: Pt): Pt => { const w = divisor([u, v]); return [(i[0] * u + i[1] * v + i[2]) / w + cx, (i[3] * u + i[4] * v + i[5]) / w + cy]; };
  const corners: Pt[] = [[-wide / 2, -tall / 2], [wide / 2, -tall / 2], [wide / 2, tall / 2], [-wide / 2, tall / 2]];
  // The edges of the picture on the floor. An edge that runs past the horizon is cut before it.
  const edges = corners.flatMap((s, n): [Pt, Pt][] => {
    let p0 = s, p1 = corners[(n + 1) % 4]!;
    const w0 = divisor(p0), w1 = divisor(p1);
    if (w0 < EPS && w1 < EPS) return [];
    const cut = (t: number): Pt => [s[0] + (corners[(n + 1) % 4]![0] - s[0]) * t, s[1] + (corners[(n + 1) % 4]![1] - s[1]) * t];
    if (w0 < EPS) p0 = cut((EPS - w0) / (w1 - w0)); else if (w1 < EPS) p1 = cut((EPS - w0) / (w1 - w0));
    return [[back(p0), back(p1)]];
  });
  const metres = (x: number, y: number): number => {
    const [u, v] = to(x, y);
    if (Math.abs(u) <= wide / 2 + EPS && Math.abs(v) <= tall / 2 + EPS) return 0;
    return Math.min(...edges.map(([[ax, ay], [bx, by]]) => {
      const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
      return Math.hypot(x - ax - dx * t, y - ay - dy * t);
    }));
  };
  return { to, metres, back };
}

/** How somebody walks, seen in the picture. `direction`: degrees, 0 is up, clockwise; for who does not move at all, 0. `speed`: metres a second, as the sender says. */
export function motionOf(map: Pick<AreaMap, 'to'>, x: number, y: number, vx: number, vy: number): { direction: number; speed: number } {
  const speed = Math.hypot(vx, vy);
  if (!(speed > 1e-9)) return { direction: 0, speed: 0 };
  // A small step along the way, not the speed itself: in a slanted picture the direction depends on the place.
  const [ax, ay] = map.to(x, y), [bx, by] = map.to(x + vx / speed * 0.01, y + vy / speed * 0.01);
  return { direction: (Math.atan2(bx - ax, ay - by) * 180 / Math.PI + 360) % 360, speed };
}

/** Is somebody there? They come at `edgeIn` outside the picture and go only past `edgeOut`, so that nobody comes and goes all the time at its edge. */
export function inside(was: boolean, metres: number, area: Pick<RoomArea, 'edgeIn' | 'edgeOut'>): boolean {
  const near = area.edgeIn ?? AREA_START.edgeIn;
  return metres <= (was ? Math.max(near, area.edgeOut ?? AREA_START.edgeOut) : near);
}
