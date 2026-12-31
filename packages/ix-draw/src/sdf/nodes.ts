// The nodes of the wire `sdf`. Each holds a piece of a tree of shapes, made anew when something in it changed (and only then); *SDFThing* and *Slice* write the whole tree into their list. So a value changes numbers on the card, and never a shader.
import * as THREE from 'three';
import { SDF_SLICE } from '@artlux/ix-contracts';
import type { Colour, Value } from '@artlux/ix-contracts';
import type { Ctx, Maker, Surface } from '../api.ts';
import { count, cut, num, tint } from '../core/copies.ts';
import { CODING, pass } from '../core/pass.ts';
import { light, placed, type Entity } from '../three-d/entity.ts';
import { MOST_SHAPES, type Bend, type Branch, type Join, type Leaf, type Tree, type V4 } from './api.ts';
import type { Cells } from './cells.ts';
import { List } from './list.ts';
import { bareText } from './march.ts';
import { Sdf, type SdfThing } from './thing.ts';

type Input = Record<string, Value>;
/** What a wire carries. Several `kids` are the copies of a list: they only lie beside each other, and the next *Melt* or *Cut* takes each of them for itself. */
export interface SdfPiece { is: 'sdf'; kids: Tree[] }
const RAD = Math.PI / 180, ONE = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], WHITE: Colour = { r: 1, g: 1, b: 1 }, C = new THREE.Color();
const at0 = (v: number): number => Math.max(0, v), n0 = (i: Input, p: string, or: number, k = 0): number => at0(num(i[p], k, or));
const as = (t: Tree, join: Join, soft: number): Tree => (t.join === join && t.soft === soft ? t : { ...t, join, soft }), group = (kids: Tree[], more: Partial<Branch> = {}): Branch => ({ is: 'branch', kids, join: 'melt', soft: 0, ...more });
// Copies of copies would multiply: 300 places behind 300 places are 90,000 shapes, and one thing takes 256. So no wire carries more than one too many, by which the next one knows that there are more.
const ROOM = MOST_SHAPES + 1, TOO_MANY = `One thing has at most ${MOST_SHAPES} shapes: the others are left out.`;
const shapes = (t: Tree): number => { if (t.is === 'leaf') return 1; if (t.shapes === undefined) { let n = 0; for (const k of t.kids) n += shapes(k); t.shapes = n; } return t.shapes; };
/** Its first `n` shapes. */
const first = (t: Tree, n: number): Tree => { if (t.is === 'leaf' || shapes(t) <= n) return t; const l = new Kids(n); for (const k of t.kids) if (!l.add(k)) break; return { ...t, kids: l.all, shapes: n }; };
/** A list that takes no more than there is room for. */
class Kids {
  readonly all: Tree[] = []; private left: number;
  constructor(room = ROOM) { this.left = room; }
  /** False: it is full, and something is left out. */
  add(t: Tree): boolean { const n = shapes(t), all = n <= this.left; if (this.left) this.all.push(all ? t : first(t, this.left)); this.left = Math.max(0, this.left - n); return all; }
}
/** Size 0 is nothing, and takes no room. */
const gone = (m: ArrayLike<number> | null | undefined): boolean => !!m && Math.hypot(m[0]!, m[1]!, m[2]!) < 1e-9;
/** All of a wire as one thing. */
const one = (p: SdfPiece): Tree | null => (p.kids.length === 1 ? p.kids[0]! : p.kids.length ? group(p.kids) : null);
const size = (m: ArrayLike<number>): number => Math.cbrt(Math.abs(m[0]! * (m[5]! * m[10]! - m[6]! * m[9]!) - m[4]! * (m[1]! * m[10]! - m[2]! * m[9]!) + m[8]! * (m[1]! * m[6]! - m[2]! * m[5]!)));

const piece = (use: string, reads: boolean, kids: (ctx: Ctx, i: Input) => Tree[]): Maker<SdfPiece> => ({ use: `artlux/sdf-${use}@1`, make: () => ({ is: 'sdf', kids: [] }), gives: s => s, ...(reads && { copies: true as const }), update(ctx, s, i) { s.kids = kids(ctx, i); } });

// ── Shapes ──
interface Form { shape: string; a: V4 }
/** `up`: it is written lying down, and stands as its mesh of the shelf 3D does. */
const shape = (use: string, pins: string[], form: (i: Input, k: number) => Form | null, up = false): Maker<SdfPiece> => piece(use, false, (ctx, i) => {
  const all = ['Transform', 'Colour', ...pins], n = count(i, all), too = cut(i, all), out = new Kids(); if (too) ctx.problem(too);
  for (let k = 0; k < n; k++) {
    const f = form(i, k), t = placed(i.Transform, k); if (!f || gone(t)) continue; const c = light(tint(i.Colour, k, WHITE), C); let m = t ?? undefined;
    // A quarter turn around x: y becomes z.
    if (up) { const o = t ?? ONE; m = [o[0]!, o[1]!, o[2]!, 0, o[8]!, o[9]!, o[10]!, 0, -o[4]!, -o[5]!, -o[6]!, 0, o[12]!, o[13]!, o[14]!, 1]; }
    if (!out.add({ is: 'leaf', shape: f.shape, a: f.a, ...(m && { m }), join: 'melt', soft: 0, colour: [c.r, c.g, c.b], id: k } as Leaf)) { ctx.problem(TOO_MANY); break; }
  }
  return out.all;
});
const some = (v: number, f: () => Form): Form | null => (v > 0 ? f() : null);
function rare(i: Input, k: number): Form | null {
  const r = n0(i, 'Size', 100, k), h = n0(i, 'Height', 300, k) / 2, t = n0(i, 'Thickness', 20, k) / 2, c = Math.min(64, Math.max(1, num(i.Count, k, 6))), part = Math.min(1, at0(num(i.Part, k, 0.3))) * Math.PI; if (!r) return null;
  switch (i.Kind) {
    case 'Prism': return some(h, () => ({ shape: 'prism', a: [r, h, Math.max(3, Math.round(c)), 0] }));
    case 'Pyramid': return some(h, () => ({ shape: 'pyramid', a: [r, h, 0, 0] }));
    case 'Octahedron': return { shape: 'octahedron', a: [r, 0, 0, 0] };
    case 'Tetrahedron': return { shape: 'tetrahedron', a: [r, 0, 0, 0] };
    case 'Link': { const bow = Math.max(0, Math.min(r, h) - t); return { shape: 'link', a: [Math.max(0, h - r), bow, t, 0] }; }
    case 'Frame': return some(h, () => ({ shape: 'frame', a: [r, h, r, Math.min(t * 2, r, h)] }));
    case 'Lens': return some(h, () => ({ shape: 'vesica', a: [h, Math.min(r, h), 0, 0] }));
    case 'Scoop': return some(part, () => ({ shape: 'solidAngle', a: [part, r, 0, 0] }));
    case 'Arc': return { shape: 'arc', a: [part, r, t, 0] };
    case 'Spring': return some(h, () => ({ shape: 'helix', a: [r, Math.min(t, r * 0.8), 2 * h / c, h] }));
    case 'Moebius': return { shape: 'moebius', a: [r, Math.min(h / 4, r * 0.6), Math.min(t / 2, r * 0.2), 1] };
    // A wall as thick as its wave would be a plain ball.
    case 'Gyroid': { const wave = 2 * r / c; return { shape: 'gyroid', a: [r, wave, Math.min(t, wave * 0.07), 0] }; }
    default: return some(h, () => ({ shape: 'ellipsoid', a: [r, h, r, 0] }));
  }
}
const SHAPES: Maker<SdfPiece>[] = [
  shape('sphere', ['Radius'], (i, k) => { const r = n0(i, 'Radius', 100, k); return some(r, () => ({ shape: 'sphere', a: [r, 0, 0, 0] })); }),
  shape('box', ['Size X', 'Size Y', 'Size Z', 'Round'], (i, k) => { const x = n0(i, 'Size X', 200, k) / 2, y = n0(i, 'Size Y', 200, k) / 2, z = n0(i, 'Size Z', 200, k) / 2, least = Math.min(x, y, z); return some(least, () => ({ shape: 'box', a: [x, y, z, Math.min(least, n0(i, 'Round', 0, k))] })); }),
  shape('cylinder', ['Radius', 'Height', 'Round'], (i, k) => { const r = n0(i, 'Radius', 100, k), h = n0(i, 'Height', 200, k) / 2, least = Math.min(r, h); return some(least, () => ({ shape: 'cylinder', a: [r, h, 0, Math.min(least, n0(i, 'Round', 0, k))] })); }),
  shape('capsule', ['Radius', 'Length'], (i, k) => { const r = n0(i, 'Radius', 60, k); return some(r, () => ({ shape: 'capsule', a: [r, n0(i, 'Length', 160, k) / 2, 0, 0] })); }),
  shape('cone', ['Radius', 'Top', 'Height'], (i, k) => { const r = n0(i, 'Radius', 100, k), t = n0(i, 'Top', 0, k), h = n0(i, 'Height', 200, k) / 2; return some(Math.min(h, Math.max(r, t)), () => ({ shape: 'cone', a: [r, h, t, 0] })); }),
  shape('torus', ['Radius', 'Thickness'], (i, k) => { const t = n0(i, 'Thickness', 50, k) / 2; return some(t, () => ({ shape: 'torus', a: [n0(i, 'Radius', 100, k), t, 0, 0] })); }, true),
  shape('plane', [], () => ({ shape: 'plane', a: [0, 1, 0, 0] })),
  shape('shape', ['Size', 'Height', 'Thickness', 'Count', 'Part'], rare),
];

// ── Put together ──
/** The pieces of all wires into one list, each joined in its way. */
const join = (ctx: Ctx, to: Kids, all: readonly SdfPiece[], how: Join, soft: number): Tree[] => { for (const p of all) for (const k of p.kids) if (!to.add(as(k, how, soft))) { ctx.problem(TOO_MANY); return to.all; } return to.all; };
const got = (ctx: Ctx, v: Value | undefined): SdfPiece => ctx.get<SdfPiece>(v) ?? NOTHING, NOTHING: SdfPiece = { is: 'sdf', kids: [] };
const TOGETHER: Maker<SdfPiece>[] = [
  piece('melt', true, (ctx, i) => { const kids = join(ctx, new Kids(), ctx.all<SdfPiece>(i.SDFs), 'melt', n0(i, 'Softness', 60)); return kids.length > 1 ? [group(kids)] : kids; }),
  piece('cut', true, (ctx, i) => { const from = one(got(ctx, i.SDF)), to = new Kids(); if (!from) return []; to.add(as(from, 'melt', 0)); const all = join(ctx, to, ctx.all<SdfPiece>(i.Cutters), 'cut', n0(i, 'Softness', 8)); return all.length > 1 ? [group(all)] : [from]; }),
  piece('intersect', true, (ctx, i) => { const soft = n0(i, 'Softness', 8), all = ctx.all<SdfPiece>(i.SDFs).map(one); if (all.some(t => !t)) return []; const to = new Kids(); if (!all.every((t, k) => to.add(as(t!, k ? 'intersect' : 'melt', soft)))) ctx.problem(TOO_MANY); return to.all.length > 1 ? [group(to.all)] : to.all; }),
];

// ── Bend space ──
const bend = (use: string, of: (i: Input) => Bend | null): Maker<SdfPiece> => piece(use, true, (ctx, i) => { const t = one(got(ctx, i.SDF)), b = of(i); return !t ? [] : b ? [group([as(t, 'melt', 0)], { space: [b] })] : [t]; });
const same = (i: Input): number => (i.Mirrored === false ? 1 : 0), many = (i: Input, p: string, or: number): number => Math.min(1e4, Math.round(n0(i, p, or))), yes = (v: Value | undefined): number => (v === true ? 1 : 0);
const BENDS: Maker<SdfPiece>[] = [
  // The copies stay apart, so that a Melt behind it lets them run together.
  piece('transform', true, (ctx, i) => { const { kids } = got(ctx, i.SDF), n = count(i, ['Transform']), too = cut(i, ['Transform']), out = new Kids(); if (too) ctx.problem(too); for (let k = 0; k < n; k++) { const m = placed(i.Transform, k); if (gone(m)) continue; for (const t of kids) if (!out.add(m ? group([as(t, 'melt', 0)], { m }) : t)) { ctx.problem(TOO_MANY); return out.all; } } return out.all; }),
  bend('repeat', i => ({ op: 'repeat', a: [n0(i, 'Step X', 250), n0(i, 'Step Y', 250), n0(i, 'Step Z', 250), same(i)], b: [many(i, 'Count X', 3), many(i, 'Count Y', 1), many(i, 'Count Z', 1), 0] })),
  bend('ring', i => ({ op: 'ring', a: [Math.min(1000, Math.max(1, Math.round(num(i.Count, 0, 8)))), n0(i, 'Radius', 200), 0, same(i)] })),
  bend('mirror', i => (i.X === true || i.Y === true || i.Z === true ? { op: 'mirror', a: [yes(i.X), yes(i.Y), yes(i.Z), 0] } : null)),
  ...['twist', 'bend'].map(op => bend(op, i => { const a = num(i.Turn, 0, op === 'twist' ? 45 : 30) * RAD / 100; return a ? { op, a: [a, 0, 0, 0] } : null; })),
  bend('stretch', i => ({ op: 'stretch', a: [n0(i, 'X', 0) / 2, n0(i, 'Y', 100) / 2, n0(i, 'Z', 0) / 2, 0] })),
];

// ── Skin ──
/** On one shape the skin lies on that shape: its bumps go along when it moves, and it needs no group. `each`: for copies it is the same whether each gets it or all of them. */
const skin = (use: string, op: string, of: (i: Input, s: number) => V4 | null, each = false): Maker<SdfPiece> => piece(use, true, (ctx, i) => {
  const p = got(ctx, i.SDF), on = (t: Tree): Tree => { const s = t.is === 'leaf' && t.m ? size(t.m) || 1 : 1, a = of(i, s); return !a ? t : t.is === 'leaf' ? { ...t, skin: [...t.skin ?? [], { op, a }] } : group([as(t, 'melt', 0)], { skin: [{ op, a }] }); };
  if (each) return p.kids.map(on); const t = one(p); return t ? [on(t)] : [];
});
const SKINS: Maker<SdfPiece>[] = [
  skin('round', 'round', (i, s) => { const r = num(i.Radius, 0, 10) / s; return r ? [r, 0, 0, 0] : null; }, true),
  skin('shell', 'shell', (i, s) => [n0(i, 'Thickness', 10) / 2 / s, 0, 0, 0]),
  skin('displace', 'noise', (i, s) => { const d = n0(i, 'Depth', 12) / s; return d ? [d, s / Math.max(1, num(i.Size, 0, 80)), Math.min(4, Math.max(1, Math.round(num(i.Layers, 0, 2)))), Math.round(num(i.Seed, 0, 1)) % 1e6] : null; }),
  skin('ripples', 'ripples', (i, s) => { const d = n0(i, 'Height', 6) / s; return d ? [d, s / Math.max(1, num(i.Length, 0, 60)), (num(i.Phase, 0, 0) % 1) * 2 * Math.PI, i.Kind === 'Rings' ? 1 : i.Kind === 'Stripes' ? 2 : 0] : null; }),
];

// ── Show ──
const LEFT_OUT = 'An SDFThing takes the colour, Roughness, Metalness and Glow of a PBRMaterial. Pictures, glass, Opacity and lists of colours are left out.';
function dress(ctx: Ctx, m: THREE.MeshStandardMaterial, from: Surface | THREE.Material | null): void {
  if (!from) { m.color.setScalar(0.83); m.emissive.setScalar(0); m.emissiveIntensity = 1; m.roughness = 0.5; m.metalness = 0; return; }
  const s = (from as THREE.Material).isMaterial ? null : from as Surface, x = (s?.material ?? from) as THREE.MeshPhysicalMaterial, first = s?.each?.colour?.[0];
  if (first) light(first, m.color); else if (x.color) m.color.copy(x.color); else m.color.setScalar(0.83);
  if (x.isMeshStandardMaterial) { m.emissive.copy(x.emissive); m.emissiveIntensity = x.emissiveIntensity; m.roughness = x.roughness; m.metalness = x.metalness; } else { m.emissive.setScalar(0); m.roughness = 1; m.metalness = 0; }
  if (!x.isMeshStandardMaterial || x.map || x.normalMap || x.roughnessMap || x.metalnessMap || x.aoMap || x.transmission > 0 || x.opacity < 1 || s?.each) ctx.problem(LEFT_OUT);
}
interface Thing { thing: SdfThing; places: Float32Array | null }
/** The same list of places keeps its name: who moves only the shapes hangs nothing anew. */
function stands(old: Float32Array | null, v: Value | undefined, n: number): Float32Array | null {
  if (n === 1 && !placed(v, 0)) return null;
  let to = old?.length === n * 16 ? old : null;
  if (to) for (let k = 0; k < n && to; k++) { const m = placed(v, k) ?? ONE; for (let j = 0; j < 16; j++) if (to[k * 16 + j] !== Math.fround(m[j]!)) { to = null; break; } }
  if (!to) { to = new Float32Array(n * 16); for (let k = 0; k < n; k++) to.set(placed(v, k) ?? ONE, k * 16); }
  return to;
}
const whole = (all: readonly SdfPiece[]): Tree | null => { const to = new Kids(); /* The list says what is left out. */ for (const p of all) for (const k of p.kids) if (!to.add(as(k, 'melt', 0))) return group(to.all); return to.all.length ? group(to.all) : null; };

/** A flat cut through a tree, with its distance as lines. */
export class Cut {
  readonly list = new List(); private grid: Cells | null = null; private readonly of: Sdf; private readonly u: Record<string, THREE.IUniform>; readonly material: THREE.ShaderMaterial;
  constructor(of: Sdf) {
    this.of = of; const l = this.list;
    this.u = { ixsList: { value: l.texture }, ixsCellA: { value: null }, ixsCellB: { value: null }, ixsAir: { value: null }, ixsMany: { value: 0 }, ixsMid: { value: l.mid }, ixsHalf: { value: l.half }, ixsLies: { value: 1 }, mid: { value: new THREE.Vector3() }, right: { value: new THREE.Vector3() }, up: { value: new THREE.Vector3() }, lines: { value: 25 }, tall: { value: 1 } };
    this.material = pass(`varying vec2 vUv; uniform vec3 mid; uniform vec3 right; uniform vec3 up; uniform float lines; uniform float tall; ${CODING}
${bareText().distance}
void main() {
  vec2 q = vUv - 0.5; float d = ixsMany > 0 ? ixsMap(mid + right * q.x + up * q.y) : 1e9, px = max(fwidth(d), 1e-6), far = tall * 0.25;
  vec3 c = d < 0.0 ? mix(vec3(0.95, 0.62, 0.28), vec3(0.42, 0.18, 0.10), clamp(-d / far, 0.0, 1.0)) : mix(vec3(0.24, 0.42, 0.50), vec3(0.07, 0.09, 0.12), clamp(d / (far * 2.0), 0.0, 1.0));
  // Lines that stand closer than some pixels would only be a grey.
  if (lines > 0.0 && d < 1e8) c = mix(c, d < 0.0 ? vec3(0.25, 0.09, 0.04) : vec3(0.50, 0.70, 0.76), (1.0 - smoothstep(0.4, 1.3, abs(fract(d / lines + 0.5) - 0.5) * lines / px)) * 0.55 * clamp(lines / px / 5.0 - 0.4, 0.0, 1.0));
  gl_FragColor = vec4(mix(c, vec3(1.0), 1.0 - smoothstep(1.0, 2.2, abs(d) / px)), 1.0);
}`, this.u);
  }
  set(tree: Tree | null, far?: number): void { this.list.write(tree, far); }
  /** `at`: the middle of the picture. `tall`: its height in units. False: a program is still made. */
  draw(ctx: Ctx, into: THREE.WebGLRenderTarget, o: { at: THREE.Vector3; facing: Value | undefined; tall: number; ratio: number; lines: number }): boolean {
    const { u, list: l, of } = this, r = ctx.renderer; if (!of.cells.ready(r)) return false;
    // Every cell keeps every shape: the cut goes beyond the box, where the cells know nothing.
    const c = this.grid ??= of.cells.room(); if (c.made !== l.version) { of.cells.run(r, l, c, true); ['ixsCellA', 'ixsCellB', 'ixsAir'].forEach((k, i) => { u[k]!.value = c.target.textures[i]; }); }
    // Only now: to make a program is to draw with it once, and it wants its cells.
    if (!ctx.passes([this.material])) return false;
    const side = o.facing === 'Side', up = o.facing === 'Up'; u.ixsMany!.value = l.shapes; u.ixsLies!.value = l.lies; u.lines!.value = o.lines; u.tall!.value = o.tall; (u.mid!.value as THREE.Vector3).copy(o.at);
    (u.right!.value as THREE.Vector3).set(side ? 0 : 1, 0, side ? -1 : 0).multiplyScalar(o.tall * o.ratio); (u.up!.value as THREE.Vector3).set(0, up ? 0 : 1, up ? -1 : 0).multiplyScalar(o.tall);
    ctx.pass(this.material, into); return true;
  }
  dispose(): void { this.list.dispose(); this.grid?.target.dispose(); this.grid = null; this.material.dispose(); }
}

/** All of it for one page: the makers, and how a wire is shown alone. */
export class SdfNodes {
  private sdf: Sdf | null = null; private alone: { thing: SdfThing; cut: Cut } | null = null;
  private of(): Sdf { return this.sdf ??= new Sdf(); }
  /** Points go where a list of Transforms goes: `thing` is hung in a scene, as all others there. */
  readonly thing: Maker<Thing> = {
    use: 'artlux/sdf-thing@1', copies: true, make: () => ({ thing: this.of().thing(), places: null }), gives: s => s.thing.entity, free: s => s.thing.dispose(),
    update(ctx, s, i) {
      const { thing: t } = s, n = count(i, ['Transform']), too = cut(i, ['Transform']), m = ctx.get<Surface | THREE.Material>(i.Material); if (too) ctx.problem(too);
      s.places = stands(s.places, i.Transform, n); t.set(whole(ctx.all<SdfPiece>(i.SDFs)), s.places, Math.max(1, num(i.Reach, 0, 2000))); for (const x of t.list.said) ctx.problem(x);
      for (const x of t.materials) dress(ctx, x, m); t.shade.set(Math.min(1, n0(i, 'Shade', 0.7)), Math.max(1e-3, n0(i, 'Shade Size', 40))); t.entity.shadow = i.Shadow !== false; ctx.copies(n);
      if (!t.ready(ctx.renderer)) ctx.wait(); if ((m as Surface | null)?.none) t.surface.none = true;
    },
  };
  private readonly slice: Maker<{ cut: Cut }> = {
    use: SDF_SLICE, copies: true, make: () => ({ cut: new Cut(this.of()) }), gives: s => s, free: s => s.cut.dispose(),
    update(ctx, s, i) { s.cut.set(whole(ctx.all<SdfPiece>(i.SDFs))); for (const x of s.cut.list.said) ctx.problem(x); },
    draw(ctx, s, i, into) { const at = num(i.At, 0, 0), f = i.Facing; if (!s.cut.draw(ctx, into, { at: new THREE.Vector3(f === 'Side' ? at : 0, f === 'Up' ? at : 0, f === 'Side' || f === 'Up' ? 0 : at), facing: f, tall: Math.max(1, num(i.Size, 0, 800)), ratio: into.width / into.height, lines: n0(i, 'Lines', 25) })) ctx.wait(); },
  };
  readonly makers: Maker<any>[] = [...SHAPES, ...TOGETHER, ...BENDS, ...SKINS, this.slice];
  /** What the pointer on a wire shows: the shape, and in the corner a cut through its middle. */
  look(ctx: Ctx, p: SdfPiece, into: THREE.WebGLRenderTarget, show: (all: Entity[]) => void): void {
    const a = this.alone ??= { thing: this.of().thing(), cut: new Cut(this.of()) }, tree = whole([p]), l = a.thing.list; a.thing.set(tree, null, 600); dress(ctx, a.thing.materials[0]!, null);
    if (!a.thing.ready(ctx.renderer)) { ctx.wait(); return; }
    // Nothing yet: an empty dark, for a scene with nothing in it would show a ball.
    if (!l.shapes) { a.cut.set(null); if (!a.cut.draw(ctx, into, { at: l.mid, facing: 'Front', tall: 1, ratio: 1, lines: 0 })) ctx.wait(); return; }
    show([a.thing.entity]); const w = into.width, h = into.height, s = Math.round(Math.min(w, h) * 0.34); if (s < 48) return;
    a.cut.set(tree, 600); const v = into.viewport.clone(); into.viewport.set(w - s - 4, 4, s, s);
    try { const tall = Math.max(l.half.x, l.half.y) * 2.5; if (!a.cut.draw(ctx, into, { at: l.mid, facing: 'Front', tall, ratio: 1, lines: tall / 20 })) ctx.wait(); } finally { into.viewport.copy(v); }
  }
  dispose(): void { this.alone?.thing.dispose(); this.alone?.cut.dispose(); this.sdf?.dispose(); this.alone = null; this.sdf = null; }
}
