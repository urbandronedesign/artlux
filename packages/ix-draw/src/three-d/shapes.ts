// The nodes that stand in a scene: shapes, pictures, words, lines, models.
import * as THREE from 'three';
import type { Font } from 'three/addons/loaders/FontLoader.js';
import { TextGeometry } from 'three/addons/geometries/TextGeometry.js';
import { clone as copySkeleton } from 'three/addons/utils/SkeletonUtils.js';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import type { Value } from '@artlux/ix-contracts';
import type { Ctx, Maker, Surface, Texture } from '../api.ts';
import { count, cut, num, slice } from '../core/copies.ts';
import { light, placed, sized, stamp, times, type Part3, type Shape } from './entity.ts';
import { box, GRAINS, MOST_FORMS, Shapes, THIN, torus, type Grain } from './geometry.ts';
import { sheetOf, solid, type Sheet } from './path.ts';
import { restOf } from './rest.ts';
import { namesIn } from './names.ts';
import { define, FINE, put, ready, usual } from './surface.ts';

type Input = Record<string, Value>;
/** One form: its name, how it is made, and how a copy is stretched. The coarser the grain, the more copies have the same; the stretching keeps their whole size. */
interface Form { key: string; make(): THREE.BufferGeometry; size: [number, number, number] }
const MOST_TEXTS = 1000;
type Forms = (k: number, g: Grain) => Form;
interface State { shape: Shape }
const NONE: Form = { key: '', make: () => new THREE.BufferGeometry(), size: [0, 0, 0] };
const least = (v: Value | undefined, i: number, or: number) => Math.max(0, num(v, i, or)), detail = (v: Value | undefined, or: number, min: number, max: number) => Math.min(max, Math.max(min, Math.round(num(v, 0, or))));

interface Model { of: GLTF | null; root: THREE.Object3D | null; mixer: THREE.AnimationMixer | null; plays: string | null; whole: number; flipped: Map<THREE.BufferGeometry, THREE.BufferGeometry>; own: Map<THREE.Material, Surface>; names: Map<object, readonly string[]> }
/** What a node made of its file: the bones are its own, and three.js keeps their places in a texture. */
const letGo = (s: Model): void => {
  s.mixer?.stopAllAction(); for (const g of s.flipped.values()) g.dispose(); s.flipped.clear(); s.own.clear();
  s.root?.traverse(o => { (o as THREE.SkinnedMesh).skeleton?.dispose(); }); Object.assign(s, { of: null, root: null, mixer: null, plays: null });
};

export class Things {
  readonly shapes = new Shapes();
  private one: Surface | null = null; private two: Surface | null = null;
  usual(both: boolean): Surface { return both ? this.two ??= usual(true) : this.one ??= usual(); }
  dispose(): void { this.shapes.dispose(); this.one?.material.dispose(); this.two?.material.dispose(); this.one = this.two = null; }

  private readonly start = (): State => ({ shape: { is: 'shape', stamp: stamp(), parts: [], copies: 0, shadow: true } });
  private readonly leave = (s: State): void => { for (const p of s.shape.parts) this.shapes.give(p.geometry); s.shape.parts = []; };
  /** Copies with the same form are one part. */
  private fill(ctx: Ctx, s: State, i: Input, pins: string[], surface: Surface, form: Forms, grains = GRAINS): void {
    const all = ['Transform', ...pins], n = count(i, all), too = cut(i, all), by = new Map<string, { f: Form; which: number[] }>(), forms: Form[] = [];
    if (too) ctx.problem(too);
    // Without a list on its own pins there is one form for all.
    const lists = pins.some(p => Array.isArray(i[p]));
    for (const g of grains) {
      by.clear(); forms.length = 0; const last = g === grains.at(-1);
      for (let k = 0; k < n && (last || by.size <= MOST_FORMS); k++) { const f = lists || !k ? form(k, g) : forms[0]!; forms.push(f); let b = by.get(f.key); if (!b) by.set(f.key, b = { f, which: [] }); b.which.push(k); }
      if (by.size <= MOST_FORMS) break;
    }
    const old = s.shape.parts;
    s.shape.parts = [...by.values()].filter(b => b.f.key).map(({ f, which }) => {
      const m = new Float32Array(which.length * 16);
      which.forEach((k, at) => sized(m, at * 16, placed(i.Transform, k), ...forms[k]!.size));
      return { geometry: this.shapes.take(f.key, f.make), surface, m, count: which.length, ...(by.size > 1 && { ids: Uint32Array.from(which) }) };
    });
    for (const p of old) this.shapes.give(p.geometry);
    s.shape.copies = n; s.shape.shadow = i.Shadow !== false; s.shape.middle = true; s.shape.stamp = stamp(); ctx.copies(n);
  }
  private shape(use: string, pins: string[], form: (i: Input) => Forms, both = false): Maker<State> {
    return { use: `artlux/${use}@1`, make: this.start, gives: s => s.shape, free: this.leave, update: (ctx, s, i) => this.fill(ctx, s, i, pins, this.surface(ctx, i, both), form(i)) };
  }
  private surface(ctx: Ctx, i: Input, both = false): Surface {
    const got = ctx.get<Surface | THREE.Material>(i.Material);
    if (!got) return this.usual(both);
    if (!(got as THREE.Material).isMaterial) return got as Surface;
    const m = got as THREE.Material, u = m.userData as { depth?: THREE.Material; distance?: THREE.Material };
    return { material: m, ...(u.depth && { depth: u.depth }), ...(u.distance && { distance: u.distance }) };
  }

  /** All makers. */
  makers(): Maker<any>[] {
    return [
      this.shape('box', ['Size X', 'Size Y', 'Size Z', 'Round'], i => (k, g) => {
        const x = least(i['Size X'], k, 200), y = least(i['Size Y'], k, 200), z = least(i['Size Z'], k, 200), most = Math.max(x, y, z) || 1, round = Math.min(least(i.Round, k, 0), x / 2, y / 2, z / 2) / most;
        if (round < 1 / 512) return { key: 'box', make: () => box(1, 1, 1, 0), size: [x, y, z] };
        const w = g.part(x / most), h = g.part(y / most), d = g.part(z / most), r = g.part(round);
        return { key: `box ${w} ${h} ${d} ${r}`, make: () => box(w, h, d, r), size: [x, y, z] };
      }),
      this.shape('sphere', ['Radius'], i => { const d = detail(i.Detail, 48, 3, 128); return k => { const r = least(i.Radius, k, 100); return { key: `sphere ${d}`, make: () => new THREE.SphereGeometry(1, d, Math.max(2, Math.round(d / 2))), size: [r, r, r] }; }; }),
      this.shape('plane', ['Width', 'Height'], i => { const d = detail(i.Detail, 1, 1, 512), up = i.Facing !== 'Front'; return k => { const w = least(i.Width, k, 400), h = least(i.Height, k, 400); return { key: `plane ${d} ${up}`, make: () => { const g = new THREE.PlaneGeometry(1, 1, d, d); return up ? g.rotateX(-Math.PI / 2) : g; }, size: up ? [w, 1, h] : [w, h, 1] }; }; }, true),
      this.shape('cylinder', ['Radius', 'Top', 'Height'], i => { const d = detail(i.Detail, 48, 3, 128); return (k, g) => {
        const r = least(i.Radius, k, 100), t = least(i.Top, k, 100), most = Math.max(r, t) || 1, a = g.line(t / most), b = g.line(r / most);
        return { key: `cylinder ${d} ${a} ${b}`, make: () => new THREE.CylinderGeometry(a, b, 1, d), size: [most, least(i.Height, k, 200), most] };
      }; }),
      this.shape('torus', ['Radius', 'Thickness', 'Part'], i => { const d = detail(i.Detail, 64, 3, 256); return (k, g) => {
        const r = least(i.Radius, k, 100), thick = Math.max(THIN, least(i.Thickness, k, 50) / 2 / (r || 1)), tube = g.part(thick), whole = Math.min(1, least(i.Part, k, 1)), part = Math.max(1 / 256, g.line(whole)), wide = r * (1 + thick) / (1 + tube);
        return whole < 1 / 512 ? NONE : { key: `torus ${d} ${tube} ${part}`, make: () => torus(tube, part, d), size: [wide, wide, r * thick / tube] };
      }; }),
      this.shape('capsule', ['Radius', 'Length'], i => (k, g) => { const r = least(i.Radius, k, 60), long = least(i.Length, k, 160) / (r || 1), l = long < 1 / 512 ? 0 : g.part(long); return { key: `capsule ${l}`, make: () => new THREE.CapsuleGeometry(1, l, 10, 40), size: [r, r * (long + 2) / (l + 2), r] }; }),
      this.quad(), this.words(), this.path(), this.curve(), this.model(), this.grid(),
    ];
  }

  // ── A picture that stands in the scene ──
  private quad(): Maker<State & { flat: Surface; lit: Surface }> {
    return {
      use: 'artlux/quad@1', gives: s => s.shape, free: this.leave,
      make: ctx => ({ ...this.start(), flat: { material: ctx.own(ready(new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), true)) }, lit: { material: ctx.own(ready(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.6 }))) } }),
      update: (ctx, s, i) => {
        const p = ctx.picture(i.Picture, { mips: true }), surface = i.Lit === true ? s.lit : s.flat, m = surface.material as THREE.MeshBasicMaterial, o = Array.isArray(i.Opacity) ? i.Opacity.map((_, k) => Math.min(1, Math.max(0, num(i.Opacity, k, 1)))) : null;
        // Nothing is wired: a plain card for the author, so one sees where it stands. Something is wired but not there yet: nothing.
        const wide = p ? p.width / p.height : 16 / 9, there = p || i.Picture == null;
        put(m, 'map', p); define(m, 'IX_CUT', true); define(m, 'IX_EACH', !!o); light(p ? { r: 1, g: 1, b: 1 } : { r: 0.35, g: 0.37, b: 0.4 }, m.color);
        m.opacity = o ? 1 : Math.min(1, Math.max(0, num(i.Opacity, 0, 1)));
        const clear = !!o || m.opacity < 1 || !!p && !p.opaque;
        if (m.transparent !== clear) { m.transparent = clear; m.needsUpdate = true; }
        // The empty parts of a picture hide nothing that stands behind them.
        m.alphaTest = p && !p.opaque ? 0.004 : 0; m.depthWrite = !clear || !o && m.opacity >= 1;
        surface.clear = i.Lit !== true; if (o) surface.each = { opacity: o }; else delete surface.each;
        const up = i.Facing === 'Up';
        this.fill(ctx, s, there ? i : { ...i, Transform: [] }, ['Size', 'Opacity'], surface, k => { const h = least(i.Size, k, 400); return { key: `quad ${up}`, make: () => { const g = new THREE.PlaneGeometry(1, 1); return up ? g.rotateX(-Math.PI / 2) : g; }, size: up ? [h * wide, 1, h] : [h * wide, h, 1] }; });
        if (i.Facing === 'Camera') for (const x of s.shape.parts) x.faces = true;
        if (!p) for (const x of s.shape.parts) x.hint = true;
        else for (const x of s.shape.parts) x.tap = (at, kind, finger) => ctx.tap?.(i.Picture, { x: at.x * 1000 * wide, y: at.y * 1000 }, kind, finger) ?? false;
        s.shape.shadow = i.Lit === true;
      },
    };
  }

  // ── Words ──
  private words(): Maker<State> {
    return {
      use: 'artlux/text-3d@1', make: this.start, gives: s => s.shape, free: this.leave,
      update: (ctx, s, i) => {
        const font = ctx.file<Font>(null, 'letters'), align = i.Align === 'Left' || i.Align === 'Right' ? i.Align : 'Middle';
        const glyphs = font && (font.data as unknown as { glyphs: Record<string, unknown> }).glyphs, missing = new Set<string>(), texts = new Set<string>(); let more = false;
        const text = (k: number) => { const v = Array.isArray(i.Text) ? i.Text[k % (i.Text.length || 1)] : i.Text; return v == null ? '' : typeof v === 'object' ? '' : String(v).normalize('NFC').slice(0, 2000); };
        this.fill(ctx, s, font ? i : { ...i, Transform: [] }, ['Text', 'Size', 'Depth'], this.surface(ctx, i, true), (k, g) => {
          let t = text(k); const size = least(i.Size, k, 100), depth = Math.min(20, least(i.Depth, k, 0) / (size || 1)), deep = depth < 1 / 512 ? 0 : g.part(depth);
          t = [...t].map(c => { if (c === '\n' || c in glyphs!) return c; if (c === '\t' || c === '\u00a0' || c === '\u202f') return ' '; if (c === '\r') return ''; missing.add(c); return '?' in glyphs! ? '?' : ' '; }).join('');
          if (!t.trim()) return NONE;
          // Each text is a shape of its own: a third of a millisecond to make, and a call for each image.
          if (!texts.has(t)) { if (texts.size >= MOST_TEXTS) { more = true; return NONE; } texts.add(t); }
          return { key: `text ${align} ${deep} ${t}`, make: () => letters(font!, t, deep, align), size: [size, size, deep ? size * depth / deep : size] };
        }, GRAINS.slice(0, 5));
        if (more) ctx.problem(`Only the first ${MOST_TEXTS} different texts are drawn.`); else if (texts.size > 200) ctx.problem(`${texts.size} different texts: each is drawn by itself, and that is slow.`);
        if (missing.size) ctx.problem(`The font does not have: ${[...missing].slice(0, 12).join(' ')}. A 2D Text on a Quad can show every letter of this PC.`);
      },
    };
  }

  // ── A path from a drawing program ──
  private readonly sheets = new Map<string, Sheet>();
  private sheet(text: string): Sheet {
    let s = this.sheets.get(text);
    if (s) this.sheets.delete(text); else { s = sheetOf(text); if (this.sheets.size >= MOST_FORMS) this.sheets.delete(this.sheets.keys().next().value!); }
    this.sheets.set(text, s); return s; // The last used stands last.
  }
  private path(): Maker<State> {
    return {
      use: 'artlux/path-3d@1', make: this.start, gives: s => s.shape, free: this.leave,
      update: (ctx, s, i) => {
        const said = new Set<string>(), texts = new Set<string>(); let crossed = false;
        const text = (k: number) => { const v = Array.isArray(i['SVG Path']) ? i['SVG Path'][k % (i['SVG Path'].length || 1)] : i['SVG Path']; return typeof v === 'string' ? v : ''; };
        this.fill(ctx, s, i, ['SVG Path', 'Size', 'Depth'], this.surface(ctx, i, true), k => {
          const t = text(k); if (!texts.has(t)) { if (texts.size >= MOST_FORMS) { said.add(`Only the first ${MOST_FORMS} different paths are drawn.`); return NONE; } texts.add(t); }
          const c = this.sheet(t); if (c.wrong) { said.add(c.wrong); return NONE; }
          const size = least(i.Size, k, 0), deep = least(i.Depth, k, 30), f = size ? size / Math.max(c.w, c.h) : 1;
          return { key: `path ${deep > 0} ${size > 0} ${t}`, make: () => solid(c, deep > 0, size > 0), size: [f, f, deep || 1] };
        }, GRAINS.slice(0, 1));
        for (const p of s.shape.parts) if (p.geometry.userData.crossed) crossed = true;
        if (crossed) said.add('The lines of this path cross each other, so parts of the shape can be missing. In the drawing program, join them to one outline (Union).');
        if (said.size) ctx.problem([...said].slice(0, 3).join(' '));
      },
    };
  }

  // ── A line through places ──
  private curve(): Maker<State> {
    return {
      use: 'artlux/curve-3d@1', make: this.start, gives: s => s.shape, free: s => { for (const p of s.shape.parts) p.geometry.dispose(); s.shape.parts = []; },
      update: (ctx, s, i) => {
        for (const p of s.shape.parts) p.geometry.dispose();
        s.shape.parts = [];
        const pins = ['X', 'Y', 'Z'], own = pins.some(p => Array.isArray(i[p])), n = own ? count(i, pins) : 0, closed = i.Closed === true, part = Math.min(1, Math.max(0, num(i.Part, 0, 1))), r = Math.max(0.01, least(i.Thickness, 0, 6) / 2);
        let at = Array.from({ length: n }, (_, k) => new THREE.Vector3(num(i.X, k, 0), num(i.Y, k, 0), num(i.Z, k, 0)));
        // Until places arrive it shows the author what it does.
        if (!own) at = Array.from({ length: 9 }, (_, k) => new THREE.Vector3(k * 100 - 400, Math.sin(k * 0.8) * 120, 0));
        at = at.filter((p, k) => !k || p.distanceToSquared(at[k - 1]!) > 1e-6);
        const copies = count(i, ['Transform']), m = new Float32Array(copies * 16), surface = this.surface(ctx, i);
        for (let k = 0; k < copies; k++) sized(m, k * 16, placed(i.Transform, k), 1, 1, 1);
        if (at.length > 1 && part > 0) {
          const curve = at.length === 2 && !closed ? new THREE.LineCurve3(at[0]!, at[1]!) : new THREE.CatmullRomCurve3(at, closed, 'centripetal');
          curve.arcLengthDivisions = Math.min(4000, at.length * 20);
          const along = Math.min(4000, Math.max(8, (at.length - (closed ? 0 : 1)) * (at.length > 500 ? 3 : 10))), g = new THREE.TubeGeometry(curve as THREE.Curve<THREE.Vector3>, along, r, at.length > 500 ? 6 : 12, closed);
          const parts: Part3[] = [{ geometry: g, surface, m, count: copies }];
          if (part < 1) g.setDrawRange(0, Math.round(along * part) * (at.length > 500 ? 6 : 12) * 6);
          // Round ends.
          if (!closed || part < 1) { const ends = [curve.getPointAt(0), curve.getPointAt(Math.round(along * part) / along)].map(p => new THREE.SphereGeometry(r, 12, 8).translate(p.x, p.y, p.z)); for (const e of ends) parts.push({ geometry: e, surface, m, count: copies }); }
          if (!own) for (const p of parts) p.hint = true;
          for (const p of parts) p.geometry.computeBoundingSphere();
          s.shape.parts = parts;
        } else if (own && n < 2) ctx.problem('A curve needs two places or more: lists on X, Y or Z.');
        s.shape.copies = copies; s.shape.shadow = true; s.shape.stamp = stamp(); ctx.copies(copies);
      },
    };
  }

  // ── A model ──
  private model(): Maker<State & Model> {
    return {
      use: 'artlux/model-file@1', gives: s => s.shape,
      make: () => ({ ...this.start(), of: null, root: null, mixer: null, plays: null, whole: 1, flipped: new Map(), own: new Map(), names: new Map() }),
      free: s => { letGo(s); s.shape.parts = []; },
      update: (ctx, s, i) => {
        const g = ctx.file<GLTF & { /** Its longest side (core/size.ts). */ whole: number }>(i.File, 'gltf');
        s.shape.stamp = stamp(); s.shape.shadow = i.Shadow !== false;
        if (!g) { s.shape.parts = []; letGo(s); return; }
        if (s.of !== g) {
          letGo(s); s.of = g; s.root = copySkeleton(g.scene); restOf(s.root, g.scene); s.names = namesIn<object>(s.root); s.mixer = g.animations.length ? new THREE.AnimationMixer(s.root) : null;
          s.root.updateMatrixWorld(true);
          s.whole = g.whole;
        }
        const want = typeof i.Animation === 'string' ? i.Animation : '', clip = g.animations.find(a => a.name === want) ?? (want ? undefined : g.animations[0]);
        if (want && !clip) ctx.problem(g.animations.length ? `This model has no movement "${want}". It has: ${g.animations.map(a => a.name).join(', ')}.` : 'This model does not move.');
        if (s.mixer && s.plays !== (clip?.name ?? '')) { s.mixer.stopAllAction(); s.plays = clip?.name ?? ''; if (clip) s.mixer.clipAction(clip).play(); }
        if (clip && clip.duration > 0) { const t = Math.max(0, num(i.Time, 0, 0)); s.mixer!.setTime(((t % clip.duration) + clip.duration) % clip.duration); }
        s.root!.updateMatrixWorld(true);
        // A model is made in metres, and a metre is 1000 units.
        const n = count(i, ['Transform', 'Size']), base = new Float32Array(n * 16), parts: Part3[] = [], over = i.Material ? this.surface(ctx, i) : null;
        for (let k = 0; k < n; k++) { const size = least(i.Size, k, 0), f = size ? size / s.whole : 1000; sized(base, k * 16, placed(i.Transform, k), f, f, f); }
        s.root!.traverse(o => {
          const mesh = o as THREE.SkinnedMesh;
          if (!mesh.isMesh || !shown(mesh)) return;
          const skinned = mesh.isSkinnedMesh, m = new Float32Array(n * 16);
          if (skinned) { mesh.skeleton.update(); m.set(base); } else for (let k = 0; k < n; k++) times(m, k * 16, base, k * 16, mesh.matrixWorld.elements, 0);
          let geometry = mesh.geometry;
          // Pictures of a model hang the other way up than ours.
          if (over && geometry.attributes.uv) { let f = s.flipped.get(geometry); if (!f) { f = geometry.clone(); const uv = f.attributes.uv!; for (let k = 0; k < uv.count; k++) uv.setY(k, 1 - uv.getY(k)); s.flipped.set(geometry, f); } geometry = f; }
          if (!geometry.boundingSphere) geometry.computeBoundingSphere();
          const forms = mesh.morphTargetInfluences?.length ? { forms: mesh } : {}, names = s.names.get(mesh) ?? [];
          for (const mat of [mesh.material].flat()) {
            let own = s.own.get(mat); if (!own) { if ((mat as THREE.MeshBasicMaterial).isMeshBasicMaterial) define(mat, 'IX_FLAT', true); s.own.set(mat, own = { material: mat, clear: mat.transparent && mat.opacity < 0.4 || ((mat as THREE.MeshPhysicalMaterial).transmission ?? 0) > 0 }); }
            parts.push({ geometry, surface: over ?? own, m, count: n, ...(skinned && { skin: mesh }), ...forms, ...((skinned || forms.forms) && { rest: mesh.userData.rest as THREE.Mesh }), ...(geometry === mesh.geometry && { down: true as const }), names });
            break; // glTF gives one material for each piece.
          }
        });
        s.shape.parts = parts; s.shape.copies = n; ctx.copies(n);
      },
    };
  }

  // ── Where things are ──
  private grid(): Maker<State & { m: Surface[] }> {
    return {
      use: 'artlux/axis-and-grid@1', gives: s => s.shape, free: this.leave,
      make: ctx => ({ ...this.start(), m: gridSurfaces(ctx.own.bind(ctx)) }),
      update: (ctx, s, i) => {
        const size = Math.max(1, least(i.Size, 0, 1000)), n = count(i, ['Transform']), old = s.shape.parts;
        ctx.copies(n); s.shape.parts = gridParts(this.shapes, s.m, size, k => placed(i.Transform, k), n);
        for (const p of old) this.shapes.give(p.geometry);
        s.shape.copies = n; s.shape.shadow = false; s.shape.stamp = stamp();
      },
    };
  }
}
const shown = (o: THREE.Object3D): boolean => { for (let x: THREE.Object3D | null = o; x; x = x.parent) if (!x.visible) return false; return true; };

/** Letters as high as 1 (a capital). */
function letters(font: Font, text: string, deep: number, align: 'Middle' | 'Left' | 'Right'): THREE.BufferGeometry {
  const lines = text.split('\n'), all: THREE.BufferGeometry[] = [], NEXT = 1.75;
  lines.forEach((line, k) => {
    if (!line.trim()) return;
    const bevel = Math.min(deep * 0.2, 0.018), g = deep > 0 ? new TextGeometry(line, { font, size: 1, depth: Math.max(1e-3, deep - bevel * 2), curveSegments: 6, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel * 0.7, bevelOffset: -bevel * 0.7, bevelSegments: 2 }) : new THREE.ShapeGeometry(font.generateShapes(line, 1), 8);
    g.computeBoundingBox();
    const b = g.boundingBox!, x = align === 'Left' ? 0 : align === 'Right' ? -b.max.x : -(b.min.x + b.max.x) / 2;
    // In the middle of the block: from the head of the first capital to the foot of the last line.
    all.push(g.translate(x, ((lines.length - 1) / 2 - k) * NEXT - 0.5, deep > 0 ? -deep / 2 + bevel : 0));
  });
  if (all.length === 1) return all[0]!;
  const n = all.reduce((x, g) => x + g.attributes.position!.count, 0), out = new THREE.BufferGeometry(), index: number[] = [];
  const p = new Float32Array(n * 3), q = new Float32Array(n * 3), uv = new Float32Array(n * 2);
  let at = 0;
  for (const g of all) { p.set(g.attributes.position!.array, at * 3); q.set(g.attributes.normal!.array, at * 3); uv.set(g.attributes.uv!.array, at * 2); const c = g.attributes.position!.count; for (let k = 0; k < (g.index?.count ?? c); k++) index.push(at + (g.index ? g.index.getX(k) : k)); at += c; g.dispose(); }
  out.setAttribute('position', new THREE.BufferAttribute(p, 3)); out.setAttribute('normal', new THREE.BufferAttribute(q, 3)); out.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); out.setIndex(index);
  return out;
}

// ── Axis and grid: also what F4 shows ──
const AXES = [0xe5484d, 0x46a758, 0x3e7bfa] as const;
export function gridSurfaces(own: <T extends { dispose(): void }>(t: T) => T): Surface[] {
  // Lines of the width of a pixel, at every distance; the outer ones fade.
  const grid = own(new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ixFine: FINE },
    vertexShader: 'varying vec2 vAt; varying vec2 vUv; void main() { vUv = position.xz * 2.0; vec4 p = instanceMatrix * vec4(position, 1.0); vAt = position.xz * vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[2].xyz)); gl_Position = projectionMatrix * modelViewMatrix * p; }',
    fragmentShader: `varying vec2 vAt; varying vec2 vUv; uniform vec2 ixFine;
float line(float every, float wide) { vec2 p = vAt / every, d = fwidth(p) * ixFine.x, g = abs(fract(p - 0.5) - 0.5) / max(d, 1e-6); float near = 1.0 - smoothstep(0.3, 0.9, max(d.x, d.y)); return (1.0 - min(min(g.x, g.y) / wide, 1.0)) * near; }
void main() { float a = max(line(100.0, 1.2) * 0.4, line(500.0, 1.6) * 0.7) * (1.0 - smoothstep(0.75, 1.0, length(vUv))); if (a < 0.004) discard; gl_FragColor = vec4(vec3(0.42, 0.46, 0.54), a);\n#include <colorspace_fragment>\n}`,
  }));
  return [{ material: grid, clear: true }, ...AXES.map(c => ({ material: own(ready(new THREE.MeshBasicMaterial({ color: c }), true)), clear: true }))];
}
export function gridParts(shapes: Shapes, m: Surface[], size: number, at: (k: number) => readonly number[] | null, n: number, thick = Math.max(1, size / 400)): Part3[] {
  const turn = [new THREE.Matrix4().makeRotationZ(-Math.PI / 2), new THREE.Matrix4(), new THREE.Matrix4().makeRotationX(Math.PI / 2)], long = size / 2;
  const part = (surface: Surface, geometry: THREE.BufferGeometry, local: THREE.Matrix4 | null, s: [number, number, number]): Part3 => {
    const out = new Float32Array(n * 16), own = new Float32Array(16);
    sized(own, 0, local ? local.elements : null, ...s);
    for (let k = 0; k < n; k++) { const t = at(k); if (t) times(out, k * 16, t, 0, own, 0); else out.set(own, k * 16); }
    return { geometry, surface, m: out, count: n };
  };
  const ground = part(m[0]!, shapes.take('grid', () => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)), null, [size, 1, size]);
  return [ground, ...turn.flatMap((t, k) => [
    part(m[k + 1]!, shapes.take('axis', () => new THREE.CylinderGeometry(1, 1, 1, 8).translate(0, 0.5, 0)), t, [thick, k === 1 ? long * 0.6 : long, thick]),
    part(m[k + 1]!, shapes.take('axis end', () => new THREE.ConeGeometry(1, 1, 16).translate(0, 0.5, 0)), t.clone().multiply(new THREE.Matrix4().makeTranslation(0, k === 1 ? long * 0.6 : long, 0)), [thick * 4, thick * 12, thick * 4]),
  ])];
}
