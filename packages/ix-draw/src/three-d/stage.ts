// A scene of three.js for one renderer: it hangs what the entities describe, and changes only what is new. Every shape is an InstancedMesh, also
// when there is one copy: then a second copy needs no other shader, and nobody waits. Nodes with the same form and the same material share one mesh:
// a thousand boxes cost the processor as much as one.
import * as THREE from 'three';
import type { Point } from '@artlux/ix-contracts';
import type { Finger, Surface } from '../api.ts';
import { isObject, light, stamp, times, type Entity, type Eye, type Fill, type Lamp, type Lamps, type Mist, type Part3, type Shape, type Sky } from './entity.ts';
import type { Fingers } from './fingers.ts';

/** Which Touchables a thing belongs to, where its numbers begin in each, and by how much they grow with each copy of the groups around it. */
interface Hold { fingers: Fingers; from: number; steps: { count: number; each: number }[] }
/** The copies of one part of one node. */
interface Member { part: Part3; stamp: number; turn: number; n: number; /** Its matrices, also of the groups around it. */ m: Float32Array; box: THREE.Box3; holds: Hold[]; from: number; fresh: boolean; /** Whose mesh it shares. */ with?: { g: THREE.BufferGeometry; s: THREE.Material; kind: number; name: string } }
interface Hung {
  mesh: THREE.InstancedMesh; room: number; turn: number; /** One node has it for itself: lists on its material, clear, with bones… */ alone: boolean;
  members: Member[]; was: Member[]; /** For clear things: what is on the card is sorted. */ order: Uint32Array | null;
  shell: THREE.BufferGeometry | null; sorted: number; sphere: THREE.Sphere;
  /** As the material was when it was hung. */ each: Surface['each'];
}
/** The matrices of a group, times those of the groups around it. */
interface Carried { m: Float32Array; count: number; stamp: number }
interface Joint extends Carried { of: number; turn: number }
interface Lit { light: THREE.DirectionalLight | THREE.PointLight | THREE.SpotLight; turn: number }
export interface Hits { holds: { fingers: Fingers; which: number }[] }

const MOST_SHADOWS = 4, V = new THREE.Vector3(), W = new THREE.Vector3(), M = new THREE.Matrix4(), Q = new THREE.Quaternion();
let names = 0; const ids = new WeakMap<object, number>(), idOf = (o: object): number => { let i = ids.get(o); if (!i) ids.set(o, i = ++names); return i; };

/** How many things a finger can tell apart below. */
function size(e: Entity, deep = 0): number {
  if (deep > 40) return 0;
  if (isObject(e)) return 1;
  if (e.is === 'shape') return e.copies;
  return e.is === 'group' || e.is === 'touch' ? below(e.kids, deep) * (e.is === 'group' && e.m ? e.count : 1) : 0;
}
const below = (kids: Entity[], deep = 0): number => kids.reduce((n, k) => n + size(k, deep + 1), 0);

export class Stage {
  readonly scene = new THREE.Scene();
  /** Only what the patch describes: this hangs in the scene of the table. */
  readonly root = new THREE.Group();
  readonly lamps: { of: Lamps; lamp: Lamp; light: Lit['light'] }[] = [];
  soft: Fill | null = null; sky: Sky | null = null; mist: Mist | null = null;
  /** It has a light of its own. */ lit = false;
  /** All that is hung, and only what throws a shadow. */ readonly bounds = new THREE.Sphere(); readonly casters = new THREE.Sphere();
  /** What is wrong, and with which entity. */ said: { text: string; of: Entity }[] = [];
  private say(of: Entity, text: string): void { if (!this.said.some(s => s.text === text && (s.of === of || !this.table))) this.said.push({ text, of }); }
  copies = 0;
  /** The author looks: what is only a hint is seen too. */ hints = false;
  private readonly hung = new Map<string, Hung>(); private readonly members = new Map<string, Member>(); private readonly joints = new Map<string, Joint>(); private readonly lights = new Map<string, Lit>();
  private readonly guests = new Map<THREE.Object3D, number>(); private readonly guestHolds = new Map<THREE.Object3D, Hold[]>();
  private readonly hemi = new THREE.HemisphereLight();
  private turn = 0;
  private readonly table: boolean;
  private seen = '';
  constructor(table = false) { this.table = table; this.root.matrixAutoUpdate = false; this.scene.add(this.root); this.hemi.visible = false; if (!table) this.scene.add(this.hemi); }

  /** What stands in it now. */
  hang(all: Entity[]): void {
    this.at = 0; this.other = false; this.note(this.hints); for (const e of all) this.compare(e, 0);
    // Only who looks has moved, or a material has another colour.
    if (!this.other && this.last.length === this.at) return;
    this.last.length = this.at;
    this.turn++; this.said = []; this.lamps.length = 0; this.soft = this.sky = this.mist = null; this.lit = false; this.copies = 0;
    all.forEach((e, k) => this.walk(e, `${k}`, null, [], 0));
    for (const [k, h] of this.hung) if (h.turn !== this.turn) { this.drop(h); this.hung.delete(k); } else this.fill(k, h);
    for (const [k, m] of this.members) if (m.turn !== this.turn) this.members.delete(k);
    for (const [k, j] of this.joints) if (j.turn !== this.turn) this.joints.delete(k);
    for (const [k, l] of this.lights) if (l.turn !== this.turn) { this.scene.remove(l.light); if ('target' in l.light) this.scene.remove(l.light.target); l.light.dispose(); this.lights.delete(k); }
    for (const [o, t] of this.guests) if (t !== this.turn) { if (o.parent?.userData.guest === o) o.parent.removeFromParent(); this.guests.delete(o); this.guestHolds.delete(o); }
    this.hemi.visible = !!this.soft;
    const fill = this.soft as Fill | null, mist = this.mist as Mist | null;
    if (fill) { this.hemi.color.copy(fill.sky); this.hemi.groundColor.copy(fill.ground); this.hemi.intensity = fill.intensity; }
    this.scene.fog = mist ? Object.assign(this.scene.fog ?? new THREE.Fog(0), { color: mist.colour, near: mist.near, far: mist.far }) : null;
    this.measure();
  }
  /** All that a scene is made of, in one row, as it was the last time. */
  private readonly last: unknown[] = []; private at = 0; private other = false;
  private note(x: unknown): void { if (this.last[this.at] !== x) { this.last[this.at] = x; this.other = true; } this.at++; }
  private compare(e: Entity, deep: number): void {
    this.note(e);
    if (isObject(e)) { this.other = true; return; } // Whoever wrote it may have changed anything in it.
    this.note(e.stamp);
    if (e.is === 'shape') for (const { surface: s } of e.parts) { this.note(s.each); this.note(s.clear); this.note(s.none); this.note(s.material); this.note(s.material.transparent); }
    else if ((e.is === 'group' || e.is === 'touch') && deep < 40) for (const k of e.kids) this.compare(k, deep + 1);
    this.note(null);
  }
  private walk(e: Entity, path: string, over: Carried | null, holds: Hold[], deep: number): void {
    if (deep > 40) return;
    if (isObject(e)) return this.guest(e, over, holds);
    const own = `${path}.${idOf(e)}`;
    switch (e.is) {
      case 'shape': return this.shape(e, own, over, holds);
      case 'group': {
        let c = over;
        if (e.m) {
          let j = this.joints.get(own); const of = over?.stamp ?? 0, count = e.count * (over?.count ?? 1);
          if (!j || j.of !== of || j.stamp < e.stamp) {
            let m = e.m;
            if (over) { m = new Float32Array(count * 16); for (let a = 0; a < over.count; a++) for (let b = 0; b < e.count; b++) times(m, (a * e.count + b) * 16, over.m, a * 16, e.m, b * 16); }
            this.joints.set(own, j = { m, count, stamp: stamp(), of, turn: 0 });
          }
          j.turn = this.turn; c = j;
        }
        if (c && !c.count) return;
        return this.kids(e.kids, own, c, e.m && holds.length ? holds.map(h => ({ ...h, steps: [...h.steps, { count: e.count, each: below(e.kids) }] })) : holds, deep);
      }
      case 'touch': {
        const on = e.on;
        if (!on) return this.kids(e.kids, own, over, holds, deep);
        return this.kids(e.kids, own, over, [...holds, { fingers: on, from: 0, steps: over ? [{ count: over.count, each: below(e.kids) }] : [] }], deep);
      }
      case 'lamps': this.lamp(e, own, over); return;
      case 'fill': this.around('soft', e); return;
      case 'sky': this.around('sky', e); return;
      case 'mist': this.around('mist', e); return;
    }
  }
  /** Numbers go on from one wire to the next. With copies of a group: all things of its first copy, then of its second. */
  private kids(kids: Entity[], path: string, over: Carried | null, holds: Hold[], deep: number): void {
    let n = 0;
    kids.forEach((k, i) => { this.walk(k, `${path}/${i}`, over, holds.length ? holds.map(h => ({ ...h, from: h.from + n })) : holds, deep + 1); if (holds.length) n += size(k); });
  }
  private around(what: 'soft' | 'sky' | 'mist', e: Fill | Sky | Mist): void {
    if (this.table) { this.say(e, what === 'mist' ? 'On the table fog is not used: all blocks stand in one scene.' : 'On the table a light is not used: the background of the table brings it.'); return; }
    if (what !== 'mist') this.lit = true;
    (this as unknown as Record<string, unknown>)[what] = e;
  }
  private guest(o: THREE.Object3D, over: Carried | null, holds: Hold[]): void {
    if (this.guests.get(o) === this.turn) { this.say(o, 'A scene of your own code can stand in one place only: its first is drawn.'); return; }
    if ((over?.count ?? 1) > 1) this.say(o, 'A scene of your own code can stand in one place only: its first copy is drawn.');
    let frame = o.parent?.userData.guest === o ? o.parent : null;
    if (!frame) { frame = new THREE.Group(); frame.userData.guest = o; frame.matrixAutoUpdate = false; frame.add(o); }
    if (over) frame.matrix.fromArray(over.m); else frame.matrix.identity();
    frame.matrixWorldNeedsUpdate = true;
    // It was hung for another picture meanwhile.
    if (frame.parent !== this.root) this.root.add(frame);
    this.guests.set(o, this.turn); this.guestHolds.set(o, holds);
    if (!this.table) o.traverse(x => { if ((x as THREE.Light).isLight) this.lit = true; });
  }

  // ── Shapes ──
  private shape(e: Shape, path: string, over: Carried | null, holds: Hold[]): void {
    const many = over?.count ?? 1, now = Math.max(e.stamp, over?.stamp ?? 0); this.copies += e.copies * many;
    e.parts.forEach((p, i) => {
      const n = p.count * many, key = `${path}:${i}`;
      if (!n || p.surface.none) return;
      let x = this.members.get(key);
      if (!x) this.members.set(key, x = { part: p, stamp: -1, turn: 0, n, m: p.m, box: new THREE.Box3(), holds, from: 0, fresh: true });
      x.turn = this.turn; x.holds = holds;
      if (x.stamp !== now) {
        x.stamp = now; x.part = p; x.n = n; x.fresh = true;
        if (over) { if (x.m.length !== n * 16 || x.m === p.m) x.m = new Float32Array(n * 16); for (let a = 0; a < over.count; a++) for (let b = 0; b < p.count; b++) times(x.m, (a * p.count + b) * 16, over.m, a * 16, p.m, b * 16); } else x.m = p.m;
        around(x);
      }
      const s = p.surface, shadow = e.shadow && !s.clear, alone = !!(s.each || s.depth || written(s.material) || p.skin || p.forms || p.faces || s.material.transparent), kind = +shadow + 2 * +!!p.hint + 4 * +(holds.length > 0);
      // A text for each of a thousand nodes and each image costs more than all the rest.
      if (!x.with || x.with.g !== p.geometry || x.with.s !== s.material || x.with.kind !== kind) x.with = { g: p.geometry, s: s.material, kind, name: `${idOf(p.geometry)} ${idOf(s.material)} ${kind}` };
      const at = alone ? key : x.with.name;
      let h = this.hung.get(at);
      if (h && h.alone !== alone) { this.drop(h); h = undefined; }
      if (!h) { this.hung.set(at, h = this.make(p, n, alone)); }
      if (h.turn !== this.turn) { h.turn = this.turn; h.was = h.members; h.members = []; }
      h.members.push(x); h.mesh.castShadow = shadow; h.mesh.visible = !p.hint || this.hints; h.mesh.userData.touch = holds.length > 0;
    });
  }
  private make(p: Part3, n: number, alone: boolean): Hung {
    const room = n === 1 ? 1 : Math.ceil(n * 1.25), mesh = new THREE.InstancedMesh(p.geometry, p.surface.material, room);
    mesh.matrixAutoUpdate = false; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.boundingSphere = new THREE.Sphere(); mesh.receiveShadow = true;
    const h: Hung = { mesh, room, turn: 0, alone, members: [], was: [], order: null, shell: null, sorted: -1, sphere: mesh.boundingSphere, each: undefined };
    mesh.userData.hung = h; this.root.add(mesh);
    if (!alone) this.dress(h, p);
    return h;
  }
  /** Its members are known: what is new of them goes to the card. */
  private fill(key: string, h: Hung): void {
    let n = 0, moved = h.members.length !== h.was.length; const l = h.members;
    for (let i = 0; i < l.length; i++) { const x = l[i]!; if (h.was[i] !== x || x.from !== n) { moved = true; } x.from = n; n += x.n; }
    if (n > h.room) { this.drop(h); const g = this.make(l[0]!.part, n, h.alone); Object.assign(g, { turn: h.turn, members: l }); this.hung.set(key, g); g.mesh.castShadow = h.mesh.castShadow; g.mesh.visible = h.mesh.visible; g.mesh.userData.touch = h.mesh.userData.touch; h = g; moved = true; }
    const p = l[0]!.part, other = h.alone && (l[0]!.fresh || h.each !== p.surface.each || h.mesh.material !== p.surface.material);
    if (!moved && !other && !l.some(x => x.fresh)) return;
    h.mesh.count = n;
    if (h.alone) { if (other || moved) { h.each = p.surface.each; this.dress(h, p); } h.sorted = -1; h.order = null; this.lay(h, n); }
    else {
      const to = h.mesh.instanceMatrix; to.clearUpdateRanges();
      for (const x of l) if (moved || x.fresh) { (to.array as Float32Array).set(x.m, x.from * 16); if (!moved) to.addUpdateRange(x.from * 16, x.n * 16); }
      if (moved) to.addUpdateRange(0, n * 16); to.needsUpdate = true;
    }
    B.makeEmpty(); for (const x of l) { B.union(x.box); x.fresh = false; }
    B.getBoundingSphere(h.sphere);
  }
  private drop(h: Hung): void { h.mesh.removeFromParent(); this.undress(h); h.mesh.dispose(); }
  /** The shape and its material; and a shell with the lists of the material, because three.js keeps those with the shape, which others use too. */
  private dress(h: Hung, p: Part3): void {
    const m = h.mesh, s = p.surface, each = s.each, more = each && (each.opacity || each.metalness || each.roughness || each.glow);
    this.undress(h);
    m.material = s.material; m.customDepthMaterial = s.depth as THREE.Material; m.customDistanceMaterial = s.distance as THREE.Material;
    if (!s.depth) delete (m as Partial<typeof m>).customDepthMaterial; if (!s.distance) delete (m as Partial<typeof m>).customDistanceMaterial;
    if (this.table && s.material.defines && 'IX_FLAT' in s.material.defines) s.material.toneMapped = false;
    if (more) {
      const g = h.shell = new THREE.BufferGeometry();
      for (const [k, a] of Object.entries(p.geometry.attributes)) g.setAttribute(k, a);
      g.setIndex(p.geometry.index); g.setDrawRange(p.geometry.drawRange.start, p.geometry.drawRange.count); g.boundingSphere = p.geometry.boundingSphere;
      g.setAttribute('ixEach', new THREE.InstancedBufferAttribute(new Float32Array(h.room * 4), 4)); g.setAttribute('ixGlow', new THREE.InstancedBufferAttribute(new Float32Array(h.room * 3), 3));
    }
    m.geometry = h.shell ?? p.geometry;
    if (each?.colour) { m.instanceColor ??= new THREE.InstancedBufferAttribute(new Float32Array(h.room * 3), 3); } else if (m.instanceColor) m.instanceColor = null;
    const x = m as unknown as Record<string, unknown>;
    if (p.skin) Object.assign(x, { isSkinnedMesh: true, skeleton: p.skin.skeleton, bindMatrix: p.skin.bindMatrix, bindMatrixInverse: ONE, bindMode: 'detached' }); else if (x.isSkinnedMesh) for (const k of ['isSkinnedMesh', 'skeleton', 'bindMatrix', 'bindMatrixInverse', 'bindMode']) delete x[k];
    if (p.forms) { m.morphTargetInfluences = p.forms.morphTargetInfluences!; m.morphTargetDictionary = p.forms.morphTargetDictionary!; } else if (m.morphTargetInfluences) { delete (m as Partial<typeof m>).morphTargetInfluences; }
    m.frustumCulled = !p.skin && !p.forms && !s.depth;
  }
  /** three.js throws away what hangs on a shape together with it: the shared parts are taken off before. */
  private undress(h: Hung): void {
    const g = h.shell; h.shell = null;
    if (!g) return;
    for (const k of Object.keys(g.attributes)) if (k !== 'ixEach' && k !== 'ixGlow') g.deleteAttribute(k);
    g.setIndex(null); g.dispose();
  }
  /** Writes the copies of a mesh that is alone for the card, in their order. */
  private lay(h: Hung, n: number): void {
    const { part, m } = h.members[0]!, out = h.mesh.instanceMatrix, o = h.order, to = out.array as Float32Array;
    if (o) for (let i = 0; i < n; i++) { const a = o[i]! * 16; for (let k = 0; k < 16; k++) to[i * 16 + k] = m[a + k]!; } else to.set(m);
    out.clearUpdateRanges(); out.addUpdateRange(0, n * 16); out.needsUpdate = true;
    const each = part.surface.each, c = h.mesh.instanceColor, x = h.shell?.attributes.ixEach, g = h.shell?.attributes.ixGlow;
    if (!each || !c && !x) return;
    const linear = each.colour?.map(v => light(v, new THREE.Color())), pick = (l: number[] | undefined, k: number) => l ? l[k % l.length]! : 1;
    for (let i = 0; i < n; i++) {
      const at = o ? o[i]! : i, own = at % part.count, k = part.ids ? part.ids[own]! : own;
      if (c && linear) { const v = linear[k % linear.length]!; c.setXYZ(i, v.r, v.g, v.b); }
      if (x && g) { x.setXYZW(i, pick(each.opacity, k), pick(each.metalness, k), pick(each.roughness, k), 1); const v = each.glow?.[k % each.glow.length]; g.setXYZ(i, v?.r ?? 1, v?.g ?? 1, v?.b ?? 1); }
    }
    if (c) c.needsUpdate = true; if (x && g) x.needsUpdate = g.needsUpdate = true;
  }
  private measure(): void {
    const all = new THREE.Box3(), cast = new THREE.Box3(), b = new THREE.Box3();
    for (const h of this.hung.values()) { if (!h.mesh.visible || !(h.sphere.radius < 1e7)) continue; h.sphere.getBoundingBox(b); all.union(b); if (h.mesh.castShadow) cast.union(b); }
    for (const o of this.guests.keys()) { o.parent!.updateMatrixWorld(true); b.setFromObject(o); if (!b.isEmpty()) { all.union(b); cast.union(b); } }
    if (all.isEmpty()) this.bounds.set(V.set(0, 0, 0), 0); else all.getBoundingSphere(this.bounds);
    if (cast.isEmpty()) this.casters.set(V.set(0, 0, 0), 0); else cast.getBoundingSphere(this.casters);
  }

  // ── Lights ──
  private lamp(e: Lamps, path: string, over: Carried | null): void {
    if (this.table) { this.say(e, 'On the table a light is not used: the background of the table brings it.'); return; }
    this.lit = true;
    const many = over?.count ?? 1;
    for (let a = 0; a < many; a++) e.lamps.forEach((l, i) => {
      if (this.lamps.length >= 32) return;
      const key = `${path}:${a}:${i}`;
      let x = this.lights.get(key);
      if (!x) { const light = l.kind === 'sun' ? new THREE.DirectionalLight() : l.kind === 'point' ? new THREE.PointLight() : new THREE.SpotLight(); this.lights.set(key, x = { light, turn: 0 }); this.scene.add(light); if ('target' in light) this.scene.add(light.target); }
      x.turn = this.turn;
      const t = x.light, shadows = this.lamps.filter(q => q.light.castShadow).length, want = e.shadow && l.intensity > 0;
      t.color.copy(l.colour); t.intensity = l.intensity; t.position.copy(l.at); if (over) t.position.applyMatrix4(M.fromArray(over.m, a * 16));
      if ('target' in t) { t.target.position.copy(l.to); if (over) t.target.position.applyMatrix4(M); }
      t.userData.way = new THREE.Vector3().subVectors(t.position, (t as THREE.SpotLight).target?.position ?? V.set(0, 0, 0));
      if (want && shadows >= MOST_SHADOWS) this.say(e, `Only ${MOST_SHADOWS} lights can throw a shadow. The others shine without.`);
      t.castShadow = want && shadows < MOST_SHADOWS;
      if (l.kind !== 'sun') (t as THREE.PointLight).distance = l.radius;
      if (l.kind === 'spot') { (t as THREE.SpotLight).angle = THREE.MathUtils.degToRad(l.angle / 2); (t as THREE.SpotLight).penumbra = l.soft; }
      this.lamps.push({ of: e, lamp: l, light: t });
    });
  }
  /** The shadow of a sun covers what is seen, not more: else it is coarse. In steps, so it does not tremble when things move. */
  shadows(eye: Eye): void {
    for (const { light: l } of this.lamps) if (l.castShadow) this.fitted(l, eye);
  }
  fitted(l: Lit['light'], eye: Eye): void { fit(l, this.casters, eye); }

  /** Clear things from back to front, and pictures that look at who looks. */
  arrange(camera: THREE.Camera): void {
    camera.updateMatrixWorld();
    const way = V.setFromMatrixColumn(camera.matrixWorld, 2), at = `${camera.matrixWorld.elements.join()}`, moved = at !== this.seen; this.seen = at;
    Q.setFromRotationMatrix(camera.matrixWorld);
    for (const h of this.hung.values()) {
      if (!h.alone) continue;
      const x = h.members[0]!, n = h.mesh.count, faces = x.part.faces && !this.table, sort = n > 1 && x.part.surface.material.transparent;
      if (!faces && !sort || !moved && h.sorted === x.stamp) continue;
      h.sorted = x.stamp;
      if (sort) {
        const far = new Float32Array(n), order = h.order?.length === n ? h.order : Uint32Array.from({ length: n }, (_, i) => i);
        for (let i = 0; i < n; i++) far[i] = x.m[i * 16 + 12]! * way.x + x.m[i * 16 + 13]! * way.y + x.m[i * 16 + 14]! * way.z;
        h.order = order.sort((a, b) => far[a]! - far[b]! || a - b);
      }
      if (faces) {
        const m = x.m === x.part.m ? x.m = x.m.slice() : x.m, r = M.makeRotationFromQuaternion(Q).elements;
        for (let a = 0; a < n * 16; a += 16) for (let c = 0; c < 3; c++) { const s = Math.hypot(m[a + c * 4]!, m[a + c * 4 + 1]!, m[a + c * 4 + 2]!); for (let k = 0; k < 3; k++) m[a + c * 4 + k] = r[c * 4 + k]! * s; }
      }
      this.lay(h, n);
    }
  }

  // ── Fingers ──
  /** What is under this place of the picture (−1 to 1). Null: nothing that can be touched. */
  under(at: THREE.Vector2, camera: THREE.Camera): Hits | null {
    this.scene.updateMatrixWorld();
    const ray = new THREE.Raycaster(); ray.setFromCamera(at, camera); ray.params.Line = { threshold: 5 };
    for (const hit of ray.intersectObjects(this.root.children, true)) { const h = hit.object.userData.hung as Hung | undefined; if (h && !h.mesh.visible) continue; return this.hit(hit.object, hit.instanceId); }
    return null;
  }
  hit(o: THREE.Object3D, instance: number | undefined): Hits | null {
    const h = o.userData.hung as Hung | undefined;
    if (h) {
      const i = instance === undefined ? 0 : h.order ? h.order[instance] ?? 0 : instance, w = h.members.find(x => i < x.from + x.n) ?? h.members[0]!, at = i - w.from, own = at % w.part.count, copy = w.part.ids ? w.part.ids[own]! : own;
      return w.holds.length ? { holds: w.holds.map(x => { let which = x.from + copy, k = Math.floor(at / w.part.count); for (let i = x.steps.length - 1; i >= 0; i--) { const s = x.steps[i]!; which += k % s.count * s.each; k = Math.floor(k / s.count); } return { fingers: x.fingers, which }; }) } : null;
    }
    for (let x: THREE.Object3D | null = o; x; x = x.parent) { const l = this.guestHolds.get(x); if (l) return l.length ? { holds: l.map(y => ({ fingers: y.fingers, which: y.from })) } : null; }
    return null;
  }
  has(o: THREE.Object3D): boolean { for (let x: THREE.Object3D | null = o; x; x = x.parent) if (x === this.root) return true; return false; }

  /** What shines here, as far as it decides which shaders are needed: how many lamps of which kind, their shadows and pictures. */
  shine(): string { return `${this.lamps.map(l => `${l.lamp.kind}${+l.light.castShadow}${l.of.picture ? 'p' : ''}`)}|${+!!this.soft}${+!!this.scene.fog}${+!!this.scene.environment}`; }
  /** What decides which shaders are needed, in one text. */
  sign(): string {
    let s = this.shine();
    for (const h of this.hung.values()) { const p = h.members[0]!.part, m = p.surface.material as THREE.Material & { id: number; version: number }; s += `,${m.id}.${m.version}${h.mesh.instanceColor ? 'c' : ''}${p.skin ? 's' : ''}${p.forms ? 'f' : ''}${p.geometry.attributes.tangent ? 't' : ''}`; }
    for (const o of this.guests.keys()) s += `,g${o.id}`;
    return s;
  }
  materials(): THREE.Material[] { const s = new Set<THREE.Material>(); this.root.traverse(o => { for (const m of [(o as THREE.Mesh).material].flat()) if (m) s.add(m); }); return [...s]; }
  dispose(): void {
    for (const h of this.hung.values()) this.drop(h);
    for (const l of this.lights.values()) l.light.dispose();
    for (const o of this.guests.keys()) if (o.parent?.userData.guest === o && o.parent.parent === this.root) o.parent.removeFromParent();
    this.hung.clear(); this.members.clear(); this.last.length = 0; this.lights.clear(); this.joints.clear(); this.guests.clear(); this.guestHolds.clear(); this.lamps.length = 0; this.scene.clear();
  }
}
/** Code of an author counts the copies by their place in the mesh: nothing of another node may stand before them. */
const written = (m: THREE.Material): boolean => (m as THREE.ShaderMaterial).isShaderMaterial || Object.hasOwn(m, 'onBeforeCompile') && !m.userData.repeat;
const ONE = new THREE.Matrix4(), B = new THREE.Box3();
/** Around all copies: for what is seen, for the order of clear things, for shadows and for fingers. By hand, because three.js would go through all shapes. */
function around(x: Member): void {
  const s = x.part.geometry.boundingSphere!, c = s.center, m = x.m, flat = c.lengthSq() < 1e-12;
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  for (let i = 0, a = 0; i < x.n; i++, a += 16) {
    let x = m[a + 12]!, y = m[a + 13]!, z = m[a + 14]!;
    if (!flat) { x += m[a]! * c.x + m[a + 4]! * c.y + m[a + 8]! * c.z; y += m[a + 1]! * c.x + m[a + 5]! * c.y + m[a + 9]! * c.z; z += m[a + 2]! * c.x + m[a + 6]! * c.y + m[a + 10]! * c.z; }
    const r = s.radius * Math.sqrt(Math.max(m[a]! ** 2 + m[a + 1]! ** 2 + m[a + 2]! ** 2, m[a + 4]! ** 2 + m[a + 5]! ** 2 + m[a + 6]! ** 2, m[a + 8]! ** 2 + m[a + 9]! ** 2 + m[a + 10]! ** 2));
    if (x - r < x0) x0 = x - r; if (y - r < y0) y0 = y - r; if (z - r < z0) z0 = z - r; if (x + r > x1) x1 = x + r; if (y + r > y1) y1 = y + r; if (z + r > z1) z1 = z + r;
  }
  x.box.min.set(x0, y0, z0); x.box.max.set(x1, y1, z1);
}

/** How far a shadow reaches, and how fine it is. */
export function fit(l: THREE.DirectionalLight | THREE.PointLight | THREE.SpotLight, casters: THREE.Sphere, eye: Eye): void {
  const s = l.shadow, size = (l as THREE.PointLight).isPointLight ? 1024 : 2048;
  if (s.mapSize.x !== size) { s.mapSize.set(size, size); s.map?.dispose(); s.map = null; }
  s.radius = 3;
  if (!(l as THREE.DirectionalLight).isDirectionalLight) {
    const far = (l as THREE.PointLight).distance || 1e4, c = s.camera as THREE.PerspectiveCamera;
    c.near = Math.max(1, far / 1000); c.far = far; c.updateProjectionMatrix(); s.bias = -0.0008; s.normalBias = far / size * 0.6;
    return;
  }
  const c = s.camera as THREE.OrthographicCamera, away = eye.at.distanceTo(eye.to), near = away * 1.6, whole = casters.radius <= near, r0 = Math.max(1, whole ? casters.radius : near), r = 2 ** (Math.ceil(Math.log2(r0) * 4) / 4), t = (l as THREE.DirectionalLight).target.position;
  const way = V.copy(l.userData.way as THREE.Vector3 | undefined ?? W.subVectors(l.position, t)).normalize(), mid = W.copy(whole ? casters.center : eye.to), pixel = 2 * r / size;
  // The light goes from one pixel of its picture to the next, never between.
  M.lookAt(way, new THREE.Vector3(), new THREE.Vector3(0, 1, 0)); const back = M.clone().invert(); mid.applyMatrix4(back); mid.x = Math.round(mid.x / pixel) * pixel; mid.y = Math.round(mid.y / pixel) * pixel; mid.applyMatrix4(M);
  const reach = casters.radius + casters.center.distanceTo(mid) + r;
  Object.assign(c, { left: -r, right: r, top: r, bottom: -r, near: 0, far: reach * 2 }); c.updateProjectionMatrix();
  // Only its direction counts for the light itself.
  l.position.copy(mid).addScaledVector(way, reach); t.copy(mid);
  s.bias = -0.0002; s.normalBias = pixel * 1.6;
}
export const inPicture = (at: Point, width: number, height: number): THREE.Vector2 => new THREE.Vector2(at.x / 500 * height / width, -at.y / 500);
export type { Finger, Surface };
