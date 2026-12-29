// The distance of a whole tree on the processor: for touch, and to hold the shader to account. A tree is compiled once; asking makes no garbage.
// The order, which the shader must keep: place -> back through `m` -> the space bends, first one first -> shape (or kids) -> skins, first one first -> times the size of `m`.
import { JOIN, type Branch, type Leaf, type ShapeFormula, type SkinFormula, type Tree, type V4 } from './api.ts';
import { joinDistance, last, shapeNamed, skinNamed, spaceNamed, type Out, type Space } from './formulas/index.ts';

/** An empty group, or a shape of size 0. Not Infinity: two of them would give NaN in a smooth join. */
export const FAR = 1e9;
/** No box is larger than this, so that an endless one can still be turned and walked. */
const ENDLESS = 1e6, Z: V4 = [0, 0, 0, 0];
type Three = [number, number, number];
export interface Box { min: Three; max: Three }
export interface Hit { at: Three; normal: Three; id: number; distance: number }

interface Node {
  /** 3x3 back (row by row) and the place of the origin; null = stays. */ back: Float64Array | null; size: number;
  space: { f: Space; a: V4; b: V4 }[]; skin: { f: SkinFormula; a: V4; b: V4 }[];
  shape: ShapeFormula | null; a: V4; b: V4; kids: Node[]; join: number; soft: number; id: number;
}
const empty = (): Box => ({ min: [ENDLESS, ENDLESS, ENDLESS], max: [-ENDLESS, -ENDLESS, -ENDLESS] });
const axes = [0, 1, 2] as const;

export class Field {
  private readonly root: Node;
  /** Around all of it; `min` above `max` when there is nothing. An endless side is ±1e6. */ readonly box: Box;
  /** The distance is never more than the true one times this: a ray takes `distance / lies` steps. */ readonly lies: number;
  /** Of the shape nearest at the last `distance`; -1 when there is none. */ id = -1;
  private readonly tmp: Out = [0, 0, 0];

  /** `reach`: how far from the origin of the thing one will ask at most. It only matters for bent space in an endless thing. */
  constructor(tree: Tree, reach = 20) {
    this.root = build(tree);
    this.box = boxOf(this.root);
    const b = this.box, far = b.min[0] > b.max[0] ? 0 : Math.hypot(...axes.map(i => Math.max(Math.abs(b.min[i]), Math.abs(b.max[i]))));
    this.lies = liesOf(this.root, Math.min(far, reach));
  }

  distance(x: number, y: number, z: number): number { return this.ask(this.root, x, y, z); }

  private ask(n: Node, x: number, y: number, z: number): number {
    const m = n.back;
    if (m) {
      const u = x - m[9]!, v = y - m[10]!, w = z - m[11]!;
      x = m[0]! * u + m[1]! * v + m[2]! * w; y = m[3]! * u + m[4]! * v + m[5]! * w; z = m[6]! * u + m[7]! * v + m[8]! * w;
    }
    for (const s of n.space) { s.f.into(this.tmp, x, y, z, s.a, s.b); x = this.tmp[0]; y = this.tmp[1]; z = this.tmp[2]; }
    let d = FAR, id = -1;
    if (n.shape) { d = n.shape.ts(x, y, z, n.a, n.b); id = n.id; } else for (const k of n.kids) {
      const e = this.ask(k, x, y, z), theirs = this.id;
      // `soft` is a length in the space of the group, so a group that is made larger looks the same.
      d = joinDistance(k.join, d, e, k.soft);
      // A cut face is still the thing that was cut: the cutter is not there to be touched.
      if (k.join !== JOIN.cut && last.share > 0.5) id = theirs;
    }
    for (const s of n.skin) d = s.f.ts(d, x, y, z, s.a, s.b);
    this.id = id;
    return n.size === 1 ? d : n.size > 0 ? d * n.size : FAR;
  }

  /** The way out of the surface, written into `out`. */
  normal(x: number, y: number, z: number, out: Three = [0, 0, 0], h = 1e-4): Three {
    const id = this.id, a = this.distance(x + h, y - h, z - h), b = this.distance(x - h, y - h, z + h), c = this.distance(x - h, y + h, z - h), d = this.distance(x + h, y + h, z + h);
    const nx = a - b - c + d, ny = -a - b + c + d, nz = -a + b - c + d, l = Math.hypot(nx, ny, nz);
    out[0] = l > 0 ? nx / l : 0; out[1] = l > 0 ? ny / l : 1; out[2] = l > 0 ? nz / l : 0;
    this.id = id;
    return out;
  }

  /** The first surface along a ray, or null. It starts at `origin` (inside a shape: hit at once) and ends after `longest`. */
  ray(origin: ArrayLike<number>, direction: ArrayLike<number>, longest = 100): Hit | null {
    const ox = origin[0]!, oy = origin[1]!, oz = origin[2]!, l = Math.hypot(direction[0]!, direction[1]!, direction[2]!);
    if (!(l > 0)) return null;
    const dx = direction[0]! / l, dy = direction[1]! / l, dz = direction[2]! / l;
    // Only the part inside the box: outside it there is nothing, and `lies` is only promised inside.
    let from = 0, to = longest;
    for (const i of axes) {
      const o = i === 0 ? ox : i === 1 ? oy : oz, v = i === 0 ? dx : i === 1 ? dy : dz, lo = this.box.min[i] - 1e-3, hi = this.box.max[i] + 1e-3;
      if (v === 0) { if (o < lo || o > hi) return null; continue; }
      const p = (lo - o) / v, q = (hi - o) / v;
      from = Math.max(from, Math.min(p, q)); to = Math.min(to, Math.max(p, q));
    }
    let t = from, d = FAR;
    for (let i = 0; i < 4000 && t <= to; i++) {
      d = this.distance(ox + dx * t, oy + dy * t, oz + dz * t);
      const near = 1e-4 * Math.max(1, 0.1 * t);
      if (d < near) return this.hit(ox + dx * t, oy + dy * t, oz + dz * t, t);
      // Never shorter than half of what counts as a hit, so that a ray along a face ends.
      t += Math.max(d / this.lies, 0.5 * near / this.lies);
    }
    // Out of steps while running along a surface: what is as near as a finger is wide is a hit.
    return t <= to && d < 0.01 ? this.hit(ox + dx * t, oy + dy * t, oz + dz * t, t) : null;
  }

  private hit(x: number, y: number, z: number, t: number): Hit {
    this.distance(x, y, z);
    return { at: [x, y, z], normal: this.normal(x, y, z), id: this.id, distance: t };
  }
}

function build(t: Tree): Node {
  const m = (t as Leaf | Branch).m;
  let back: Float64Array | null = null, size = 1;
  if (m) {
    size = Math.hypot(m[0]!, m[1]!, m[2]!);
    const k = size > 0 ? 1 / (size * size) : 0;
    back = Float64Array.of(m[0]! * k, m[1]! * k, m[2]! * k, m[4]! * k, m[5]! * k, m[6]! * k, m[8]! * k, m[9]! * k, m[10]! * k, m[12]!, m[13]!, m[14]!);
  }
  const leaf = t.is === 'leaf' ? t : null;
  return {
    back, size, join: JOIN[t.join], soft: t.soft, id: leaf ? leaf.id : -1,
    space: (t.space ?? []).map(s => ({ f: spaceNamed(s.op), a: s.a, b: s.b ?? Z })),
    skin: (t.skin ?? []).map(s => ({ f: skinNamed(s.op), a: s.a, b: s.b ?? Z })),
    shape: leaf ? shapeNamed(leaf.shape) : null, a: leaf?.a ?? Z, b: leaf?.b ?? Z, kids: t.is === 'branch' ? t.kids.map(build) : [],
  };
}

const clip = (v: number): number => Math.min(Math.max(v, -ENDLESS), ENDLESS);

/** In the coordinates of what holds the node. */
function boxOf(n: Node): Box {
  let lo: Three, hi: Three;
  if (n.shape) {
    const h = n.shape.box(n.a, n.b);
    lo = [clip(-h[0]), clip(-h[1]), clip(-h[2])]; hi = [clip(h[0]), clip(h[1]), clip(h[2])];
  } else {
    const all = empty();
    let grown = 0;
    for (const k of n.kids) {
      const b = boxOf(k);
      if (k.join === JOIN.melt) {
        for (const i of axes) { all.min[i] = Math.min(all.min[i], b.min[i]); all.max[i] = Math.max(all.max[i], b.max[i]); }
        grown += Math.max(k.soft, 0) / 4;
      } else if (k.join === JOIN.intersect) for (const i of axes) { all.min[i] = Math.max(all.min[i], b.min[i]); all.max[i] = Math.min(all.max[i], b.max[i]); }
    }
    lo = all.min; hi = all.max;
    if (axes.some(i => lo[i] > hi[i])) return empty();
    for (const i of axes) { lo[i] -= grown; hi[i] += grown; }
  }
  // A skin grows the shape in the space it is asked in, so before the space is undone.
  const g = n.skin.reduce((sum, s) => sum + s.f.grows(s.a, s.b), 0);
  for (const i of axes) { lo[i] -= g; hi[i] += g; }
  // The space formulas know boxes around the origin only. They are undone from the shape outwards.
  for (let j = n.space.length - 1; j >= 0; j--) {
    const s = n.space[j]!, h = s.f.box([Math.max(-lo[0], hi[0]), Math.max(-lo[1], hi[1]), Math.max(-lo[2], hi[2])], s.a, s.b);
    lo = [clip(-h[0]), clip(-h[1]), clip(-h[2])]; hi = [clip(h[0]), clip(h[1]), clip(h[2])];
  }
  const m = n.back;
  if (!m) return { min: lo, max: hi };
  // Forwards again: the columns of the matrix are the rows of `back`, times size².
  const out = empty(), k = n.size * n.size;
  if (!(k > 0)) return out;
  for (const i of axes) {
    let a = m[9 + i]!, b = a;
    for (const j of axes) { const e = m[j * 3 + i]! * k, p = e * lo[j], q = e * hi[j]; a += Math.min(p, q); b += Math.max(p, q); }
    out.min[i] = clip(a); out.max[i] = clip(b);
  }
  return out;
}

/** `reach` is how far from the origin around the node one can ask. */
function liesOf(n: Node, reach: number): number {
  if (n.back) reach = n.size > 0 ? (reach + Math.hypot(n.back[9]!, n.back[10]!, n.back[11]!)) / n.size : 0;
  let lies = 1;
  for (const s of n.space) { lies *= s.f.lies(s.a, s.b, reach); reach += s.f.farther(s.a, s.b); }
  for (const s of n.skin) lies *= s.f.lies(s.a, s.b);
  let kids = 1;
  if (n.shape) kids = n.shape.lies(n.a, n.b);
  else for (const k of n.kids) kids = Math.max(kids, liesOf(k, reach));
  return lies * kids;
}
