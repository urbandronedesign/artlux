// The tree of shapes becomes a flat list of numbers in one texture. Values and patches change numbers, never the shader. The numbers, boxes and spaces here are kept from image to image. The tree itself is not: nodes.ts makes it anew when a value in it changes. 256 shapes that all move leave about 170 KB an image behind, and still ones nothing.
//
// What a tree means stands in measure.ts. Here only what changes nothing is made shorter: what cuts or meets nothing is left out, and a group that begins its group needs none of its own.
import * as THREE from 'three';
import { DEEPEST_GROUP, JOIN, MOST_SHAPES, type Bend, type Branch, type Join, type Tree, type V4 } from './api.ts';
import { COMMON, SHAPES, SKINS, SPACES } from './formulas/index.ts';

/** Texels of 4 numbers. A shape: [kind + 256·join + 1024·has b + 2048·has skin, bends, group, soft] [place, size] [turn] [a] [b] [colour, id] [lies, skins, lies without its bends].
 *  A group: [path high, path low, join + 4·depth, soft] [place, size] [turn] [bends, skins]. A bend: [kind, how much more it lies for each step away from its middle] [place, size] [turn] [a] [b], the first three before it; a skin uses only kind, a, b.
 *  `bends` and `skins` are 64·(first row) + how many. A path has 8 bits for the number of the group at each depth. */
export const WIDE = 256, LEAF = 8, GROUP = 4, OP = 5, MOST_GROUPS = 255, MOST_OPS = 1024, MOST_CHAIN = 12;
export const GROUPS_AT = MOST_SHAPES * LEAF, OPS_AT = GROUPS_AT + (MOST_GROUPS + 1) * GROUP;
const TALL = Math.ceil((OPS_AT + MOST_OPS * OP) / WIDE), ZERO: V4 = [0, 0, 0, 0], NONE: readonly Bend[] = [];

/** From a space to the one before its last bend. */
interface Frame { m: Float64Array; /** Of the root, in the size of this space. */ size: number; ops: number; many: number; lies: number; /** What of that comes from the bends. */ bent: number; /** How far from its middle anybody asks. */ reach: number }
interface Box { x: number; y: number; z: number; hx: number; hy: number; hz: number; none: boolean }
const frame = (): Frame => ({ m: new Float64Array(16), size: 1, ops: 0, many: 0, lies: 1, bent: 1, reach: 0 });
const box = (): Box => ({ x: 0, y: 0, z: 0, hx: 0, hy: 0, hz: 0, none: false });
const IDENTITY = new Float64Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
/** `a`·`b`, both without a last row of their own. */
function into(out: Float64Array, a: ArrayLike<number>, b: ArrayLike<number>): void {
  for (let c = 0; c < 16; c += 4) { const x = b[c]!, y = b[c + 1]!, z = b[c + 2]!, w = c === 12 ? 1 : 0; for (let r = 0; r < 3; r++) out[c + r] = a[r]! * x + a[4 + r]! * y + a[8 + r]! * z + a[12 + r]! * w; out[c + 3] = w; }
}
/** Even in all directions; mirrored is less than 0. */
function sizeOf(m: ArrayLike<number>): number {
  const d = m[0]! * (m[5]! * m[10]! - m[6]! * m[9]!) - m[4]! * (m[1]! * m[10]! - m[2]! * m[9]!) + m[8]! * (m[1]! * m[6]! - m[2]! * m[5]!), s = Math.cbrt(d);
  return Math.abs(s) > 1e-6 ? s : 1e-6;
}
const uneven = (m: ArrayLike<number>): boolean => { const a = Math.hypot(m[0]!, m[1]!, m[2]!), b = Math.hypot(m[4]!, m[5]!, m[6]!), c = Math.hypot(m[8]!, m[9]!, m[10]!), most = Math.max(a, b, c); return most - Math.min(a, b, c) > most * 0.01; };
const by = <F extends { name: string }>(l: readonly F[]): Map<string, F> => new Map(l.map(f => [f.name, f])), F = { shapes: by(SHAPES), spaces: by(SPACES), skins: by(SKINS) };
const PLAIN = new Set(COMMON.map(f => f.kind));
const empty = (t: Tree): boolean => !!t.m && Math.hypot(t.m[0]!, t.m[1]!, t.m[2]!) < 1e-9;
/** 0 · ∞ is nothing here, and so is what is left of a right angle. */
const part = (r: number, s: number, h: number): number => Math.abs(r) < 1e-9 * s ? 0 : Math.abs(r) * h;

export class List {
  readonly data = new Float32Array(WIDE * TALL * 4);
  readonly texture = Object.assign(new THREE.DataTexture(this.data, WIDE, TALL, THREE.RGBAFormat, THREE.FloatType), { needsUpdate: true });
  shapes = 0; groups = 0; /** Only common shapes side by side: no group, no bend, no skin. */ plain = true; /** By how much the distance says too much at most. */ lies = 1;
  /** Around all that can be seen. */ readonly mid = new THREE.Vector3(); readonly half = new THREE.Vector3(1, 1, 1);
  /** Goes up when the cells have to be made again: not for a colour. */ version = 0;
  /** What is wrong with the tree, in plain words. */ readonly said: string[] = [];
  private readonly frames: Frame[] = []; private readonly boxes: Box[] = [];
  private ops = 0; private other = false; private ink = false;

  /** `far`: how far a shape without an end (a plane) reaches. True: something is new, also only a colour. */
  write(tree: Tree | null, far = 2000): boolean {
    const was = this.shapes + this.groups * 1e3 + this.ops * 1e6; this.said.length = 0; this.other = this.ink = false; this.shapes = this.groups = this.ops = 0; this.lies = 1; this.plain = true;
    const b = this.boxAt(0); if (tree) this.around(tree, 0, 0); else b.none = true;
    if (tree && !b.none) {
      this.fit(b, far);
      const f = this.frameAt(0); f.m.set(IDENTITY); f.size = 1; f.ops = f.many = 0; f.lies = f.bent = 1; f.reach = Math.hypot(this.mid.x, this.mid.y, this.mid.z) + this.half.length();
      this.first = 1; this.kid(tree, 0, 0, 0, 'melt', 0);
      for (let i = 0; i < this.shapes; i++) this.lies = Math.max(this.lies, this.data[(i * LEAF + 6) * 4]!);
    }
    if (this.groups || this.ops || this.lies > 1) this.plain = false;
    if (was !== this.shapes + this.groups * 1e3 + this.ops * 1e6) this.other = true;
    if (this.other) this.version++; if (this.other || this.ink) this.texture.needsUpdate = true;
    return this.other || this.ink;
  }
  dispose(): void { this.texture.dispose(); }
  private say(text: string): void { if (!this.said.includes(text)) this.said.push(text); }
  private frameAt(k: number): Frame { return this.frames[k] ??= frame(); }
  private boxAt(k: number): Box { return this.boxes[k] ??= box(); }
  private put(at: number, x: number, y: number, z: number, w: number, ink = false): void {
    const d = this.data, k = at * 4; x = Math.fround(x); y = Math.fround(y); z = Math.fround(z); w = Math.fround(w);
    if (d[k] === x && d[k + 1] === y && d[k + 2] === z && d[k + 3] === w) return;
    d[k] = x; d[k + 1] = y; d[k + 2] = z; d[k + 3] = w; if (ink) this.ink = true; else this.other = true;
  }

  // ── The box ──
  /** Where the distance of this can be `e` or less: into boxes[k], in the space around it. */
  private around(t: Tree, e: number, k: number): void {
    const o = this.boxAt(k); o.none = false; if (k > 60 || empty(t)) { o.none = true; return; }
    let grow = e / (t.m ? Math.abs(sizeOf(t.m)) : 1); for (const s of t.skin ?? NONE) grow += F.skins.get(s.op)?.grows(s.a, s.b ?? ZERO) ?? 0;
    if (t.is === 'leaf') {
      const h = F.shapes.get(t.shape)?.box(t.a, t.b ?? ZERO); if (!h) { o.none = true; return; }
      o.x = o.y = o.z = 0; o.hx = h[0] + grow; o.hy = h[1] + grow; o.hz = h[2] + grow;
    } else {
      // Two that melt swell by a quarter of the softness at most; many in one place by the whole of it, never more.
      let all = 0, most = 0; for (let i = 1; i < t.kids.length; i++) { const x = t.kids[i]!; if (x.join === 'melt') { all += x.soft / 4; most = Math.max(most, x.soft); } }
      grow += Math.min(all, most); o.none = true;
      for (let i = 0; i < t.kids.length; i++) {
        const x = t.kids[i]!; if (o.none ? x.join !== 'melt' : x.join === 'cut') continue;
        this.around(x, grow, k + 1); const b = this.boxAt(k + 1);
        if (b.none) continue;
        if (o.none) { o.none = false; o.x = b.x; o.y = b.y; o.z = b.z; o.hx = b.hx; o.hy = b.hy; o.hz = b.hz; } else merge(o, b, x.join === 'intersect');
      }
      if (o.none) return;
    }
    if (t.space?.length) {
      let h: readonly [number, number, number] = [Math.abs(o.x) + o.hx, Math.abs(o.y) + o.hy, Math.abs(o.z) + o.hz];
      for (let i = t.space.length - 1; i >= 0; i--) { const s = t.space[i]!; h = F.spaces.get(s.op)?.box(h, s.a, s.b ?? ZERO) ?? h; }
      o.x = o.y = o.z = 0; o.hx = h[0]; o.hy = h[1]; o.hz = h[2];
    }
    const m = t.m; if (!m) return;
    const { x, y, z, hx, hy, hz } = o, s = Math.abs(sizeOf(m));
    o.x = m[0]! * x + m[4]! * y + m[8]! * z + m[12]!; o.y = m[1]! * x + m[5]! * y + m[9]! * z + m[13]!; o.z = m[2]! * x + m[6]! * y + m[10]! * z + m[14]!;
    o.hx = part(m[0]!, s, hx) + part(m[4]!, s, hy) + part(m[8]!, s, hz); o.hy = part(m[1]!, s, hx) + part(m[5]!, s, hy) + part(m[9]!, s, hz); o.hz = part(m[2]!, s, hx) + part(m[6]!, s, hy) + part(m[10]!, s, hz);
  }
  /** With a little air, so that the normal at its edge is asked inside. */
  private fit(b: Box, far: number): void {
    const l = [b.x - b.hx, b.y - b.hy, b.z - b.hz], h = [b.x + b.hx, b.y + b.hy, b.z + b.hz], mid = [0, 0, 0], half = [0, 0, 0];
    for (let i = 0; i < 3; i++) { const a = Math.max(l[i]!, -far), c = Math.min(h[i]!, far); mid[i] = (a + c) / 2 || 0; half[i] = Math.max((c - a) / 2 || 0, 1e-3); }
    const air = Math.max(...half) * 0.01;
    for (let i = 0; i < 3; i++) { mid[i] = Math.fround(mid[i]!); half[i] = Math.fround(half[i]! + air); }
    if (this.mid.x !== mid[0] || this.mid.y !== mid[1] || this.mid.z !== mid[2] || this.half.x !== half[0] || this.half.y !== half[1] || this.half.z !== half[2]) { this.mid.fromArray(mid); this.half.fromArray(half); this.other = true; }
  }

  // ── The rows ──
  /** The space inside `t`, from that around it: frames[k + 1]. False: too many bends. */
  private enter(t: Tree, k: number): Frame {
    const from = this.frameAt(k), to = this.frameAt(k + 1);
    if (t.m) { if (uneven(t.m)) this.say('An SDF shape has one size in all directions: its Transform is uneven, and the middle of its sizes is taken.'); into(to.m, from.m, t.m); } else to.m.set(from.m);
    const s = t.m ? Math.abs(sizeOf(t.m)) : 1; to.size = from.size * s; to.ops = from.ops; to.many = from.many; to.lies = from.lies; to.bent = from.bent;
    // Before the first bend it is known where the box lies; after it only how far away.
    to.reach = from.many ? (from.reach + (t.m ? Math.hypot(t.m[12]!, t.m[13]!, t.m[14]!) : 0)) / s : this.asked(to.m, to.size);
    if (!t.space?.length) return to;
    if (to.many + t.space.length > MOST_CHAIN || this.ops + to.many + t.space.length > MOST_OPS) { this.say('Too many bends lie in each other here: some are left out.'); return to; }
    const at = this.ops; for (let i = 0; i < to.many * OP; i++) { const a = (OPS_AT + to.ops * OP + i) * 4, d = this.data; this.put(OPS_AT + at * OP + i, d[a]!, d[a + 1]!, d[a + 2]!, d[a + 3]!); }
    this.ops += to.many; to.ops = at;
    for (const b of t.space) {
      const f = F.spaces.get(b.op); if (!f) { this.say(`There is no bend with the name ${b.op}.`); continue; }
      const o = OPS_AT + this.ops++ * OP, c = b.b ?? ZERO; to.many++;
      const lie = Math.max(1, f.lies(b.a, c, to.reach));
      // How much a bend lies grows with the way from its middle, and never slower: a straight line from 1 to the most is above it. So the card knows it for each place.
      this.put(o, f.kind, lie > 1 && to.reach > 0 ? (lie - 1) / to.reach * 1.0001 : 0, 0, 0); this.place(o + 1, to.m); this.put(o + 3, ...b.a); this.put(o + 4, ...c);
      to.lies *= lie; to.bent *= lie; to.reach += f.farther(b.a, c); to.m.set(IDENTITY);
    }
    return to;
  }
  private asked(m: Float64Array, size: number): number {
    const x = this.mid.x - m[12]!, y = this.mid.y - m[13]!, z = this.mid.z - m[14]!; return (Math.hypot(x, y, z) + this.half.length()) / size;
  }
  /** Where a space stands, as what a place needs to come into it: its middle, its size, and the turn back. */
  private place(at: number, m: Float64Array): void {
    const s = sizeOf(m), k = 1 / s, a = m[0]! * k, b = m[1]! * k, c = m[2]! * k, d = m[4]! * k, e = m[5]! * k, f = m[6]! * k, g = m[8]! * k, h = m[9]! * k, i = m[10]! * k, t = a + e + i; let x: number, y: number, z: number, w: number;
    if (t > 0) { const q = Math.sqrt(t + 1) * 2; w = q / 4; x = (f - h) / q; y = (g - c) / q; z = (b - d) / q; } else if (a > e && a > i) { const q = Math.sqrt(1 + a - e - i) * 2; w = (f - h) / q; x = q / 4; y = (d + b) / q; z = (g + c) / q; }
    else if (e > i) { const q = Math.sqrt(1 + e - a - i) * 2; w = (g - c) / q; x = (d + b) / q; y = q / 4; z = (h + f) / q; } else { const q = Math.sqrt(1 + i - a - e) * 2; w = (b - d) / q; x = (g + c) / q; y = (h + f) / q; z = q / 4; }
    const l = 1 / Math.hypot(x, y, z, w) || 0; this.put(at, m[12]!, m[13]!, m[14]!, s); this.put(at + 1, -x * l, -y * l, -z * l, w * l);
  }
  /** The skins of one thing, as rows. How much they lie together is multiplied into `f`. */
  private skins(l: readonly Bend[] | undefined, f: Frame): number {
    if (!l?.length) return 0;
    const at = this.ops; let n = 0;
    for (const b of l) {
      const s = F.skins.get(b.op); if (!s) { this.say(`There is no skin with the name ${b.op}.`); continue; }
      if (this.ops >= MOST_OPS || n >= MOST_CHAIN) { this.say('Too many bends lie in each other here: some are left out.'); break; }
      const o = OPS_AT + this.ops++ * OP, c = b.b ?? ZERO; n++; this.put(o, s.kind, 0, 0, 0); this.put(o + 1, 0, 0, 0, 1); this.put(o + 2, 0, 0, 0, 1); this.put(o + 3, ...b.a); this.put(o + 4, ...c); f.lies *= Math.max(1, s.lies(b.a, c));
    }
    return n ? at * 64 + n : 0;
  }
  /** Writes one kid into the group that is open. */
  private kid(t: Tree, k: number, group: number, depth: number, join: Join, soft: number): Wrote {
    if (empty(t)) return 'nothing'; if (k > 60) { this.say('Groups lie too deep in each other here.'); return 'left out'; }
    if (t.is === 'branch') return this.group(t, k, group, depth, join, soft);
    const s = F.shapes.get(t.shape); if (!s) { this.say(`There is no shape with the name ${t.shape}.`); return 'left out'; }
    if (this.shapes >= MOST_SHAPES) { this.say(`One thing has at most ${MOST_SHAPES} shapes: the others are left out.`); return 'left out'; }
    const f = this.enter(t, k), o = this.shapes++ * LEAF, b = t.b ?? ZERO, skin = this.skins(t.skin, f), has = b[0] || b[1] || b[2] || b[3] ? 1024 : 0; f.lies *= Math.max(1, s.lies(t.a, b));
    if (has || !PLAIN.has(s.kind)) this.plain = false;
    this.put(o, s.kind + 256 * JOIN[join] + has + (skin ? 2048 : 0), f.ops * 64 + f.many, group, Math.max(0, soft) * this.frames[k]!.size);
    this.place(o + 1, f.m); this.put(o + 3, ...t.a); this.put(o + 4, ...b); this.put(o + 5, t.colour[0], t.colour[1], t.colour[2], t.id, true); this.put(o + 6, f.lies, skin, f.lies / f.bent, 0);
    return 'some';
  }
  private group(t: Branch, k: number, group: number, depth: number, join: Join, soft: number): Wrote {
    const plain = !t.skin?.length, first = this.first === group + 1;
    if (!t.kids.length) return 'nothing';
    // The first of its group begins as its own first does, and who has one kid is that kid: neither needs a group of its own.
    if (plain && t.kids.length === 1 && t.kids[0]!.join === 'melt') { this.enter(t, k); return this.kid(t.kids[0]!, k + 1, group, depth, join, soft * this.frames[k]!.size / this.frames[k + 1]!.size); }
    if (plain && first) { this.enter(t, k); return this.kids(t, k + 1, group, depth); }
    if (depth >= DEEPEST_GROUP || this.groups >= MOST_GROUPS) { this.say(depth >= DEEPEST_GROUP ? `Groups can lie ${DEEPEST_GROUP} deep in each other: a deeper one is left out.` : 'Too many groups in one thing: some are left out.'); return 'left out'; }
    const f = this.enter(t, k), id = ++this.groups, o = GROUPS_AT + id * GROUP, over = GROUPS_AT + group * GROUP, d = this.data, shift = 24 - 8 * depth, path = group ? (d[over * 4]! * 65536 + d[over * 4 + 1]! + id * 2 ** shift) : id * 2 ** shift, skin = this.skins(t.skin, f);
    this.put(o, Math.floor(path / 65536), path % 65536, JOIN[join] + 4 * (depth + 1), Math.max(0, soft) * this.frames[k]!.size); this.place(o + 1, f.m); this.put(o + 3, f.ops * 64 + f.many, skin, 0, 0);
    const wrote = this.kids(t, k + 1, id, depth + 1); if (wrote !== 'some') this.groups = id - 1; return wrote;
  }
  /** 1 + the group whose first kid is written now. */
  private first = 0;
  private kids(t: Branch, k: number, group: number, depth: number): Wrote {
    const { shapes, groups } = this; let any = false, out = false;
    for (const x of t.kids) {
      if (!any && x.join !== 'melt') continue;
      this.first = any ? 0 : group + 1; const wrote = this.kid(x, k, group, depth, any ? x.join : 'melt', x.soft);
      if (wrote === 'some') any = true; else if (wrote === 'left out') out = true;
      // What meets nothing is nothing.
      else if (x.join === 'intersect') { this.shapes = shapes; this.groups = groups; any = false; }
    }
    this.first = 0; return any ? 'some' : out ? 'left out' : 'nothing';
  }
}
type Wrote = 'some' | 'nothing' | 'left out';
/** Around both, or where both are. */
function merge(o: Box, b: Box, both: boolean): void {
  const ax = o.x - o.hx, bx = o.x + o.hx, ay = o.y - o.hy, by = o.y + o.hy, az = o.z - o.hz, bz = o.z + o.hz, cx = b.x - b.hx, dx = b.x + b.hx, cy = b.y - b.hy, dy = b.y + b.hy, cz = b.z - b.hz, dz = b.z + b.hz, lo = both ? Math.max : Math.min, hi = both ? Math.min : Math.max;
  const x0 = lo(ax, cx), x1 = hi(bx, dx), y0 = lo(ay, cy), y1 = hi(by, dy), z0 = lo(az, cz), z1 = hi(bz, dz);
  if (x0 > x1 || y0 > y1 || z0 > z1) { o.none = true; return; }
  // Without an end on both sides there is no middle.
  o.x = Number.isFinite(x0 + x1) ? (x0 + x1) / 2 : 0; o.y = Number.isFinite(y0 + y1) ? (y0 + y1) / 2 : 0; o.z = Number.isFinite(z0 + z1) ? (z0 + z1) / 2 : 0;
  o.hx = Math.max(x1 - o.x, o.x - x0); o.hy = Math.max(y1 - o.y, o.y - y0); o.hz = Math.max(z1 - o.z, o.z - z0);
}
