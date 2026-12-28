// ModelParts: the parts of a model, by their names: which one a finger has tapped, which one is shown, and where it is.
import * as THREE from 'three';
import { HAND, type Point } from '@artlux/ix-contracts';
import { forWire, type Ctx, type Maker, type Surface } from '../api.ts';
import { num, tint } from '../core/copies.ts';
import { isObject, light, stamp, times, type Entity, type Part3, type Shape, type Touchable } from './entity.ts';
import type { Hears } from './fingers.ts';
import { listOf } from './names.ts';
import type { Things } from './shapes.ts';

/** Which part of which copy. `which` −1: of all copies. */
interface Chosen { part: string; which: number }
/** Tells the graph what was tapped, and where a part is. The last number makes each answer another one. */
class Picker implements Hears {
  private readonly held = new Map<number, string>(); private n = 0;
  private second: number | null = null; private last: { t: number; at: Point | undefined } | null = null;
  private readonly ctx: Ctx; private readonly place: (c: Chosen) => number[];
  constructor(ctx: Ctx, place: (c: Chosen) => number[]) { this.ctx = ctx; this.place = place; }
  answer(c: Chosen, tapped: boolean): void { this.ctx.out('Answer', [c.part, c.which, ...this.place(c), tapped ? 1 : 0, ++this.n]); }
  down(finger: number, which: number, _?: unknown, part?: readonly string[]): void { this.held.set(finger, `${which} ${part?.at(-1) ?? ''}`); }
  move(): void {}
  /** The second tap of a double tap means something else (back to the first view): it selects nothing and clears nothing. */
  begin(finger: number, at?: Point): void {
    const t = this.ctx.now.t, was = this.last;
    if (was && t - was.t >= 0 && t - was.t <= HAND.againMs && (!at || !was.at || Math.hypot(at.x - was.at.x, at.y - was.at.y) <= HAND.again * this.ctx.hand)) this.second = finger;
  }
  private again(finger: number, at: Point | undefined): boolean { const yes = this.second === finger; this.second = null; this.last = yes ? null : { t: this.ctx.now.t, at: at && { x: at.x, y: at.y } }; return yes; }
  up(finger: number, over: number, at?: Point, part?: readonly string[]): void {
    const was = this.held.get(finger), name = part?.at(-1); this.held.delete(finger);
    if (over < 0 || was !== `${over} ${name ?? ''}`) return;
    if (this.again(finger, at)) return;
    this.answer(name === undefined ? { part: '', which: -1 } : { part: name, which: over }, true);
  }
  drop(): void { this.held.clear(); this.last = null; }
  beside(finger: number, at?: Point): void { if (!this.again(finger, at)) this.answer({ part: '', which: -1 }, true); }
}
interface Look { lit: Surface; dim: Surface; seen: number }
interface State { e: Touchable; picker: Picker; kids: Entity[]; made: Map<Entity, Entity>; looks: Map<Surface, Look>; asked: string; names: string; place: number[] }

const own = (c: Chosen, p: Part3): boolean => p.names?.includes(c.part) === true, A = new THREE.Vector3(), B = new THREE.Vector3(), M = new THREE.Matrix4();
const sizeOf = (e: Entity): number => isObject(e) ? 1 : e.is === 'shape' ? e.copies : e.is === 'group' ? e.kids.reduce((n, k) => n + sizeOf(k), 0) * (e.m ? e.count : 1) : e.is === 'touch' ? e.kids.reduce((n, k) => n + sizeOf(k), 0) : e.is === 'copies' ? e.size : 0;

/** The middle of a part and how large it is, as the scene counts. Round shells and not boxes: the size of a wheel that turns stays the same. Of several copies: the chosen one, or the first. */
export function placeOf(kids: readonly Entity[], c: Chosen): [x: number, y: number, z: number, size: number] {
  const box = new THREE.Box3(); let n = 0, most = 0, balls = 0;
  const walk = (e: Entity, over: Float32Array | null): void => {
    if (isObject(e)) { n++; return; }
    if (e.is === 'shape') {
      const at = c.which < 0 ? 0 : c.which - n; n += e.copies;
      if (at < 0 || at >= e.copies) return;
      for (const p of e.parts) {
        if (!own(c, p) || at >= p.count || p.ids) continue;
        const m = p.m.slice(at * 16, at * 16 + 16); if (over) times(m, 0, over, 0, p.m, at * 16);
        const s = p.geometry.boundingSphere; if (!s) continue;
        M.fromArray(m); const r = s.radius * M.getMaxScaleOnAxis(); A.copy(s.center).applyMatrix4(M); B.setScalar(r); box.expandByPoint(A.clone().sub(B)); box.expandByPoint(A.add(B)); most = Math.max(most, r * 2); balls++;
      }
    } else if (e.is === 'group' || e.is === 'touch') {
      const m = e.is === 'group' ? e.m : null, start = n, one = e.kids.reduce((s, k) => s + sizeOf(k), 0), copy = m && c.which >= 0 && one ? Math.min(e.is === 'group' ? e.count - 1 : 0, Math.max(0, Math.floor((c.which - n) / one))) : 0;
      let at = over; if (m) { at = new Float32Array(16); if (over) times(at, 0, over, 0, m, copy * 16); else at.set(m.subarray(copy * 16, copy * 16 + 16)); }
      n = start + copy * one; for (const k of e.kids) walk(k, at); n = start + sizeOf(e);
    }
  };
  for (const k of kids) walk(k, null);
  if (box.isEmpty()) return [0, 0, 0, 0];
  box.getCenter(A); const round = (v: number) => Math.round(v * 10) / 10;
  return [round(A.x), round(A.y), round(A.z), round(balls === 1 ? most : Math.max(...box.getSize(B).toArray()))];
}

export function modelParts(_things: Things): Maker<State> {
  /** The same material, brighter or darker. That of the model stays as it is: other copies use it too. */
  const look = (ctx: Ctx, s: State, of: Surface): Look => {
    let l = s.looks.get(of);
    if (!l) { const twin = (): Surface => { const m = ctx.own(of.material.clone()); m.onBeforeCompile = of.material.onBeforeCompile; m.customProgramCacheKey = of.material.customProgramCacheKey; return { material: m }; }; s.looks.set(of, l = { lit: twin(), dim: twin(), seen: of.material.version }); }
    for (const t of [l.lit, l.dim]) { t.material.copy(of.material); if (l.seen !== of.material.version) t.material.needsUpdate = true; for (const k of ['depth', 'distance', 'each', 'clear', 'none'] as const) if (of[k] === undefined) delete t[k]; else (t as unknown as Record<string, unknown>)[k] = of[k]; }
    l.seen = of.material.version;
    return l;
  };
  return {
    use: 'artlux/model-parts@1', copies: true, offToo: true, gives: s => s.e, free: s => s.picker.drop(),
    make: ctx => { const s = { e: { is: 'touch', stamp: stamp(), kids: [], on: null }, kids: [], made: new Map(), looks: new Map(), asked: '\0', names: '', place: [] } as unknown as State; s.picker = new Picker(ctx, c => placeOf(s.kids, c)); return s; },
    update(ctx, s, i) {
      const kids = s.kids = ctx.all<Entity>(i.Entities), c: Chosen = { part: typeof i['#part'] === 'string' ? i['#part'] : '', which: typeof i['#which'] === 'number' ? i['#which'] : -1 }, on = i.Enabled !== false;
      const over = i.Material ? ctx.get<Surface | THREE.Material>(i.Material) : null, mine: Surface | null = !over ? null : (over as THREE.Material).isMaterial ? { material: over as THREE.Material } : over as Surface;
      const colour = light(tint(i.Colour, 0, { r: 1, g: 0.6, b: 0.1 })), glow = Math.max(0, num(i.Glow, 0, 0.35)), rest = Math.min(1, Math.max(0, num(i.Others, 0, 1))), used = new Set<Surface>();
      // Many pieces have one material: its twins are made ready once.
      const ready = (of: Surface): Look => { if (used.has(of)) return s.looks.get(of)!; used.add(of); const l = look(ctx, s, of); if (rest < 1) darker(l.dim); brighter(l.lit); return l; };
      const lit = (p: Part3): Surface => mine ?? ready(p.surface).lit, dim = (p: Part3): Surface => ready(p.surface).dim;
      function brighter(l: Surface): void {
        const m = l.material as THREE.MeshStandardMaterial;
        if (m.emissive) { m.emissive.copy(colour); m.emissiveIntensity = glow; m.color.lerp(colour, 0.35); } else if (m.color) m.color.lerp(colour, 0.6);
      }
      function darker(l: Surface): void {
        const m = l.material as THREE.MeshStandardMaterial;
        m.color?.multiplyScalar(rest); if (m.emissive) m.emissiveIntensity *= rest; if (m.envMapIntensity !== undefined) m.envMapIntensity *= rest;
      }
      const some = c.part !== '', made = new Map<Entity, Entity>(), all = new Set<readonly string[]>(); let n = 0, found = false;
      /** The same tree with other materials. Each thing keeps its twin, or the picture would be hung anew in every image. */
      const twin = (e: Entity, free: boolean): Entity => {
        if (isObject(e)) { n++; return e; }
        if (e.is === 'shape') {
          const at = c.which < 0 || free ? -1 : c.which - n, mineHere = at < 0 ? c.which < 0 || free : at < e.copies; n += e.copies;
          for (const p of e.parts) if (p.names) all.add(p.names);
          if (!some || !e.parts.some(p => p.names)) return e;
          const t = (s.made.get(e) ?? { is: 'shape' }) as Shape, parts: Part3[] = [];
          for (const p of e.parts) {
            if (!own(c, p) || !mineHere) { parts.push(rest < 1 ? { ...p, surface: dim(p) } : p); continue; }
            found = true;
            if (at < 0 || p.count === 1) { parts.push({ ...p, surface: lit(p) }); continue; }
            // Only this copy: it is taken out of the row of the others.
            const others = p.count - 1, m = new Float32Array(others * 16), ids = new Uint32Array(others); for (let k = 0, j = 0; k < p.count; k++) if (k !== at) { m.set(p.m.subarray(k * 16, k * 16 + 16), j * 16); ids[j++] = p.ids ? p.ids[k]! : k; }
            parts.push({ ...p, surface: lit(p), m: p.m.slice(at * 16, at * 16 + 16), count: 1, ids: Uint32Array.of(p.ids ? p.ids[at]! : at) }, { ...p, ...(rest < 1 && { surface: dim(p) }), m, count: others, ids });
          }
          Object.assign(t, { stamp: stamp(), parts, copies: e.copies, shadow: e.shadow, ...(e.middle && { middle: true }) }); made.set(e, t); return t;
        }
        if (e.is === 'group' || e.is === 'touch') { const start = n, t = (s.made.get(e) ?? {}) as Extract<Entity, { is: 'group' }>, many = e.is === 'group' && e.m !== null; const under = e.kids.map(k => twin(k, free || many)); n = start + sizeOf(e); Object.assign(t, e, { kids: under, stamp: stamp() }); made.set(e, t); return t; }
        n += sizeOf(e); return e;
      };
      s.e.kids = kids.map(k => twin(k, false)); s.made = made; s.e.on = on ? s.picker : null; if (!on) s.picker.drop(); s.e.stamp = stamp();
      for (const [of, l] of s.looks) if (!used.has(of) && s.looks.size > 64) { s.looks.delete(of); ctx.drop(l.lit.material); ctx.drop(l.dim.material); }
      const names = listOf(all), told = names.join('\0'); if (told !== s.names && names.length) { s.names = told; ctx.out('Parts', forWire(names)); }
      if (some && !found && names.length) ctx.problem(`This model has no part "${c.part}". It has: ${names.slice(0, 12).join(', ')}${names.length > 12 ? '…' : ''}.`);
      // Somebody asks where another part is, or the one that is shown has moved.
      const asked = `${c.which} ${c.part}`, place = found ? placeOf(kids, c) : [], moved = found && place.some((v, k) => Math.abs(v - (s.place[k] ?? NaN)) > Math.max(1, place[3]! * 0.02));
      if (found && (asked !== s.asked || moved || !s.place.length)) { s.asked = asked; s.place = place; s.picker.answer(c, false); } else if (!some) { s.asked = asked; s.place = []; }
    },
  };
}
