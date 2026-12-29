// A scene of three.js for one renderer: it hangs what the entities describe, and changes only what is new. Every shape is an InstancedMesh, also
// when there is one copy: then a second copy needs no other shader, and nobody waits. Nodes with the same form and the same material share one mesh:
// a thousand boxes cost the processor as much as one.
import * as THREE from 'three';
import { MAX_COPIES, type Point } from '@artlux/ix-contracts';
import type { Finger, Surface } from '../api.ts';
import { FROM, MOST_ASKED, told, type Card, type Job, type OnCard } from './card.ts';
import { inPixels } from '../core/pass.ts';
import { boxOf, roomOf } from './crowd.ts';
import { byDepth, thingOf, touch } from './crowd-touch.ts';
import { isObject, light, stamp, times, type Copies, type Entity, type Eye, type Fill, type Lamp, type Lamps, type Mist, type Part3, type Particles, type Sea, type Shape, type Sky, type World } from './entity.ts';
import type { Hears, Hits } from './fingers.ts';
import type { Laid } from './foam.ts';
import type { Land } from '../sdf/land.ts';
import { piece } from '../sdf/world.ts';
import type { Hanging } from './particle-dots.ts';
import { Ground, type Met } from './places.ts';
import { ballOf, ballsOf, around as ballAround, cellBalls, cellsOf, choose, listed, CULL, eyesOf, piecesOf, sameEyes, sorted, whole, type Cells, type Cut, type Eyes } from './seen.ts';
import { moved as movedRows, ROW, rowsOf, swimming } from './swim.ts';

/** Which Touchables a thing belongs to, where its numbers begin in each, and by how much they grow with each copy of the groups around it. */
interface Hold { fingers: Hears; from: number; steps: { count: number; each: number; /** Not their place counts but their number: the points of a CopyToPoints. */ ids?: Uint32Array }[]; /** It learns the number of the point alone, not which part of the thing there. */ point?: true }
/** The copies of one part of one node. */
interface Member { part: Part3; stamp: number; turn: number; n: number; /** Its matrices, also of the groups around it. */ m: Float32Array; box: THREE.Box3; holds: Hold[]; from: number; fresh: boolean; /** Of each place of the things around it: the number of its point, and its colour. */ nums: Uint32Array | null; tint: Float32Array | null; /** How each of these places swims. */ swim: Float32Array | null; /** How many copies the node has by itself. */ each: number; /** The card places it: then `m` is empty. */ job: Job | null; /** Whose mesh it shares. */ with?: { g: THREE.BufferGeometry; s: THREE.Material; kind: number; name: string } }
interface Hung {
  mesh: THREE.InstancedMesh; room: number; turn: number; /** One node has it for itself: lists on its material, clear, with bones… */ alone: boolean;
  members: Member[]; was: Member[]; /** For clear things: what is on the card is sorted. */ order: Uint32Array | null;
  /** How many copies there are; `mesh.count` is less while a picture or a shadow is drawn. */ n: number;
  /** All matrices in the order of the members, when `may`. */ all: Float32Array; /** Only a part of its copies may be drawn. */ may: boolean; /** Its places are new since somebody looked. */ news: boolean; /** The ball around each copy. */ balls: Float32Array | null; cut: Cut | null; /** From back to front, for clear things. */ base: Uint32Array | null; /** Of what looks at who looks: the lengths of its sides. Measured again after each turn they would drift. */ sizes: Float32Array | null;
  /** Of a crowd: its cells, for the points they were made of, and the balls in the scene. */ cells: { of: Float32Array; cells: Cells | null; at: { balls: Float32Array; counts: Uint32Array } | null } | null; /** The numbers of all copies, while only some of them lie on the card. */ full: Float32Array[] | null;
  /** Around it as it moves in itself; else three.js uses `sphere`. */ pose: THREE.Sphere | null;
  shell: THREE.BufferGeometry | null; sorted: number; sphere: THREE.Sphere;
  /** As the material was when it was hung. */ each: Surface['each'];
  /** The matrices, when the card writes them. */ card: OnCard | null; /** What its shape, material and colours were made of: with a hundred thousand copies they are not made again because something moves. */ dressed: unknown[]; laid: unknown[]; /** It waits for who looks. */ due: boolean; /** From where its order was made. */ seen?: string; /** Its copies bend as they swim: the twins of its materials, and the numbers of each copy. */ swims?: { of: THREE.Material; material: THREE.Material; depth: THREE.Material; distance: THREE.Material; rows: ReturnType<typeof rowsOf> } | null;
}
/** The matrices of a group, times those of the groups around it. */
interface Carried { m: Float32Array; count: number; stamp: number; nums?: Uint32Array | null; tint?: Float32Array | null; swim?: Float32Array | null; /** For the card: then `m` is empty. */ job?: Job | null; /** What `nums` and `tint` were made of. */ of2?: unknown[] }
interface Joint extends Carried { of: number; turn: number }
interface Lit { light: THREE.DirectionalLight | THREE.PointLight | THREE.SpotLight; turn: number }

const MOST_SHADOWS = 4, MOST_CLOUDS = 16, V = new THREE.Vector3(), W = new THREE.Vector3(), M = new THREE.Matrix4(), Q = new THREE.Quaternion();
let names = 0; const ids = new WeakMap<object, number>(), idOf = (o: object): number => { let i = ids.get(o); if (!i) ids.set(o, i = ++names); return i; };

/** How many things a finger can tell apart below. */
function size(e: Entity, deep = 0): number {
  if (deep > 40) return 0;
  if (isObject(e)) return 1;
  if (e.is === 'shape' || e.is === 'copies') return e.is === 'shape' ? e.copies : e.size;
  return e.is === 'group' || e.is === 'touch' ? below(e.kids, deep) * (e.is === 'group' && e.m ? e.count : 1) : 0;
}
const below = (kids: Entity[], deep = 0): number => kids.reduce((n, k) => n + size(k, deep + 1), 0);

export class Stage {
  readonly scene = new THREE.Scene();
  /** Only what the patch describes: this hangs in the scene of the table. */
  readonly root = new THREE.Group();
  readonly lamps: { of: Lamps; lamp: Lamp; light: Lit['light'] }[] = [];
  soft: Fill | null = null; sky: Sky | null = null; mist: Mist | null = null; sea: Sea | null = null; world: World | null = null;
  /** Sky, fog and water as the patch has them: a World brings its own, or makes them fit. */ base: { sky: Sky | null; mist: Mist | null; sea: Sea | null } = { sky: null, mist: null, sea: null };
  /** The land of its World, where it is seen from now. */ land: Land | null = null; private onLand: Hold[] = [];
  /** It has a light of its own. */ lit = false;
  /** All that is hung, and only what throws a shadow. */ readonly bounds = new THREE.Sphere(); readonly casters = new THREE.Sphere();
  /** What is wrong, and with which entity. */ said: { text: string; of: Entity }[] = [];
  private say(of: Entity, text: string): void { if (!this.said.some(s => s.text === text && (s.of === of || !this.table))) this.said.push({ text, of }); }
  copies = 0; /** Drawn after the scene. */ readonly clouds: Hanging[] = []; /** Foam for its Sea. */ readonly foam: Laid[] = [];
  /** Those of its things that also want to know of a tap beside them. */ readonly hears = new Set<Hears>();
  /** Those that want to know which place of them is under a finger, and what is around each. */ readonly grounds = new Map<Ground, Carried | null>();
  /** The author looks: what is only a hint is seen too. */ hints = false;
  private readonly hung = new Map<string, Hung>(); private readonly members = new Map<string, Member>(); private readonly joints = new Map<string, Joint>(); private readonly lights = new Map<string, Lit>();
  private readonly guests = new Map<THREE.Object3D, number>(); private readonly guestHolds = new Map<THREE.Object3D, Hold[]>();
  private readonly hemi = new THREE.HemisphereLight();
  private turn = 0;
  private readonly table: boolean;
  private seen = '';
  /** Places the copies of large crowds. */ private readonly card: Card | null;
  constructor(table = false, card: Card | null = null) { this.table = table; this.card = card; this.root.matrixAutoUpdate = false; this.scene.add(this.root); this.hemi.visible = false; if (!table) this.scene.add(this.hemi); }

  /** What stands in it now. */
  hang(all: Entity[]): void {
    this.at = 0; this.other = false; this.note(this.hints); for (const e of all) this.compare(e, 0);
    // Only who looks has moved, or a material has another colour.
    if (!this.other && this.last.length === this.at) return;
    this.last.length = this.at;
    this.turn++; this.said = []; this.lamps.length = 0; this.soft = this.sky = this.mist = this.sea = this.world = null; this.onLand = []; this.lit = false; this.copies = 0; this.clouds.length = this.foam.length = 0; this.hears.clear(); this.grounds.clear();
    all.forEach((e, k) => this.walk(e, `${k}`, null, [], 0));
    for (const [k, h] of this.hung) if (h.turn !== this.turn) { this.drop(h); this.hung.delete(k); } else this.fill(k, h);
    for (const [k, m] of this.members) if (m.turn !== this.turn) this.members.delete(k);
    for (const [k, j] of this.joints) if (j.turn !== this.turn) this.joints.delete(k);
    for (const [k, l] of this.lights) if (l.turn !== this.turn) { this.scene.remove(l.light); if ('target' in l.light) this.scene.remove(l.light.target); l.light.dispose(); this.lights.delete(k); }
    for (const [o, t] of this.guests) if (t !== this.turn) { if (o.parent?.userData.guest === o) o.parent.removeFromParent(); this.guests.delete(o); this.guestHolds.delete(o); }
    if (this.foam.length && !this.sea) this.say(this.foam[0]!.of, 'Foam lies on water: this scene has no Sea.');
    this.base = { sky: this.sky, mist: this.mist, sea: this.sea }; if (this.land) this.guestHolds.set(this.land.object, this.onLand);
    this.cast();
    this.hemi.visible = !!this.soft;
    const fill = this.soft as Fill | null, mist = this.mist as Mist | null;
    if (fill) { this.hemi.color.copy(fill.sky); this.hemi.groundColor.copy(fill.ground); this.hemi.intensity = fill.intensity; }
    this.scene.fog = mist ? Object.assign(this.scene.fog ?? new THREE.Fog(0), { color: new THREE.Color().copy(mist.colour), near: mist.near, far: mist.far }) : null;
    this.measure();
  }
  /** All that a scene is made of, in one row, as it was the last time. */
  private readonly last: unknown[] = []; private at = 0; private other = false;
  private note(x: unknown): void { if (this.last[this.at] !== x) { this.last[this.at] = x; this.other = true; } this.at++; }
  private compare(e: Entity, deep: number): void {
    this.note(e);
    if (isObject(e)) { this.other = true; return; } // Whoever wrote it may have changed anything in it.
    if (e.is === 'sea' || e.is === 'foam') return; // It moves in each image, and nothing hangs from it.
    this.note(e.stamp);
    if (e.is === 'shape') for (const { surface: s } of e.parts) { this.note(s.each); this.note(s.clear); this.note(s.none); this.note(s.material); this.note(s.material.transparent); }
    else if ((e.is === 'group' || e.is === 'touch') && deep < 40) for (const k of e.kids) this.compare(k, deep + 1);
    else if (e.is === 'copies' && deep < 40) for (const s of e.sets) for (const k of s.kids) this.compare(k, deep + 1);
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
          if (over?.job) {
            if (!j || j.of !== of || j.stamp < e.stamp) { const a = over.job.inner, m = new Float32Array(a.count * e.count * 16), of2 = [over.nums, over.tint, count]; for (let x = 0; x < a.count; x++) for (let b = 0; b < e.count; b++) times(m, (x * e.count + b) * 16, a.m, x * 16, e.m, b * 16); this.joints.set(own, j = { m: EMPTY, count, stamp: stamp(), of, turn: 0, job: { ...over.job, inner: { m, count: a.count * e.count } }, of2, ...(j && alike(j.of2, of2) ? { nums: j.nums ?? null, tint: j.tint ?? null } : along(over, e.count, null, null)) }); }
          } else if (!j || j.of !== of || j.stamp < e.stamp || j.job) {
            let m = e.m;
            if (over) { m = new Float32Array(count * 16); for (let a = 0; a < over.count; a++) for (let b = 0; b < e.count; b++) times(m, (a * e.count + b) * 16, over.m, a * 16, e.m, b * 16); }
            this.joints.set(own, j = { m, count, stamp: stamp(), of, turn: 0, ...along(over, e.count, null, null), ...(over?.swim && { swim: each(over.swim, e.count) }) });
          }
          j.turn = this.turn; c = j;
        }
        if (c && !c.count) return;
        return this.kids(e.kids, own, c, e.m && holds.length ? holds.map(h => ({ ...h, steps: [...h.steps, { count: e.count, each: h.point ? 0 : below(e.kids) }] })) : holds, deep);
      }
      case 'copies': return e.sets.forEach((s, k) => this.points(e, s, `${own}/${k}`, over, holds, deep));
      case 'touch': {
        const on = e.on;
        if (!on) return this.kids(e.kids, own, over, holds, deep);
        if (on.beside) this.hears.add(on); if (on instanceof Ground && !this.grounds.has(on)) this.grounds.set(on, over);
        return this.kids(e.kids, own, over, [...holds, { fingers: on, from: 0, steps: over ? [{ count: over.count, each: below(e.kids), ...(over.nums && { ids: over.nums }) }] : [] }], deep);
      }
      case 'lamps': this.lamp(e, own, over); return;
      case 'fill': this.around('soft', e); return;
      case 'sky': this.around('sky', e); return;
      case 'mist': this.around('mist', e); return;
      case 'particles': return this.cloud(e, over);
      case 'sea': if (this.table) this.say(e, 'On the table a Sea is not drawn: wire it to a Renderer, and that picture to the table.'); else if (this.sea && this.sea !== e) this.say(e, 'A scene has one Sea: the first one is drawn.'); else this.sea = e; return;
      case 'world': if (this.table) this.say(e, 'On the table a World is not drawn: wire it to a Renderer, and that picture to the table.'); else if (this.world && this.world !== e) this.say(e, 'A scene has one World: the first one is drawn.'); else { this.world = e; this.onLand = holds; if (over) this.say(e, 'A World stands still: a Group or a copy does not move it.'); } return;
      case 'foam':
        if (this.table) this.say(e, 'On the table itself no foam is drawn: it lies on a Sea, in the picture of a Renderer.'); else if (over?.job) this.say(e, 'Foam cannot stand on points that the graphics card places. Give its Transform a list of places.'); else this.foam.push({ of: e, over }); return;
    }
  }
  private cloud(e: Particles, over: Carried | null): void {
    if (this.table) { if (e.look) this.say(e, 'On the table itself the dots of a ParticleSystem are not drawn: wire them to a Renderer, or put things on its Points.'); return; }
    if (over?.job) { this.say(e, 'A ParticleSystem cannot stand on points that the graphics card places. Put it beside them, or use a Group with a few Transforms.'); return; }
    if (over && over.count > MOST_CLOUDS) this.say(e, `Only the first ${MOST_CLOUDS} copies of a ParticleSystem are drawn.`);
    this.clouds.push({ of: e, m: over?.m ?? null, count: Math.min(MOST_CLOUDS, over?.count ?? 1) });
  }
  /** Things at points: as the copies of a group, but each knows the number of its point. */
  private points(e: Copies, s: Copies['sets'][number], own: string, over: Carried | null, holds: Hold[], deep: number): void {
    let j = this.joints.get(own); const of = over?.stamp ?? 0, count = s.count * (over?.count ?? 1);
    if (!count) return;
    const no = this.refuses(s, over); if (no !== null && s.crowd?.seats.live) { this.say(e, `Only the graphics card knows where these particles are, and it cannot put this on them: ${no || 'they swim, or stand on what swims.'}`); return; }
    if (no === null) {
      const of2 = [s.ids, s.tint, count, e.size];
      if (!j || j.of !== of || j.stamp < e.stamp || !j.job) this.joints.set(own, j = { m: EMPTY, count, stamp: stamp(), of, turn: 0, job: { crowd: s.crowd!, outer: over && { m: over.m, count: over.count }, inner: SELF, look: null, order: null }, of2, ...(j && alike(j.of2, of2) ? { nums: j.nums ?? null, tint: j.tint ?? null } : along(over, s.count, s.ids, s.tint, e.size)) });
    } else if (!j || j.of !== of || j.stamp < e.stamp || j.job) {
      if (no && s.count > MAX_COPIES) this.say(e, `The processor has to place these ${s.count} copies, and that is slow: ${no}`);
      let m = s.m;
      if (over) { m = new Float32Array(count * 16); for (let a = 0; a < over.count; a++) for (let b = 0; b < s.count; b++) times(m, (a * s.count + b) * 16, over.m, a * 16, s.m, b * 16); }
      this.joints.set(own, j = { m, count, stamp: stamp(), of, turn: 0, ...along(over, s.count, s.ids, s.tint, e.size), ...(s.swim ? { swim: over ? movedRows(s.swim, over.m, over.count) : s.swim } : over?.swim && { swim: each(over.swim, s.count) }) });
    }
    j.turn = this.turn;
    this.kids(s.kids, own, j, holds.map(h => ({ ...h, point: true as const, steps: [...h.steps, { count: s.count, each: h.point ? 0 : 1, ids: s.ids }] })), deep);
  }
  /** The one place that decides who places the copies: null is the graphics card. Else why not: said when there are so many that one feels it. */
  private refuses(s: Copies['sets'][number], over: Carried | null): string | null {
    if (!s.crowd || s.swim || s.count < FROM && !s.crowd.seats.live) return ''; // A Flock is new in each image, and its members are few.
    if (over?.swim) return '';
    if (over && (over.job || over.nums || over.tint)) return 'they are copies on copies.';
    const around = over?.count ?? 1, look = (k: Entity, many: number, deep: number): string | null => {
      if (deep > 40) return null;
      if (isObject(k) || k.is === 'lamps') return 'a light or a scene of your own code is copied.'; if (k.is === 'copies') return 'they are copies on copies.';
      if (k.is === 'group' || k.is === 'touch') { const n = many * (k.is === 'group' && k.m ? k.count : 1); for (const x of k.kids) { const no = look(x, n, deep + 1); if (no !== null) return no; } return null; }
      if (k.is !== 'shape') return null;
      for (const p of k.parts) { const n = many * p.count; if (n > MOST_ASKED) return `one copy is made of ${n} things.`; if (n > 1 && (p.surface.material.transparent || written(p.surface.material))) return 'one copy is made of several things that are clear or have a code of their own.'; }
      return null;
    };
    for (const k of s.kids) { const no = look(k, around, 0); if (no !== null) return no; }
    return this.card?.can ? null : 'this graphics card cannot do it.';
  }
  /** Numbers go on from one wire to the next. With copies of a group: all things of its first copy, then of its second. */
  private kids(kids: Entity[], path: string, over: Carried | null, holds: Hold[], deep: number): void {
    let n = 0;
    kids.forEach((k, i) => { this.walk(k, `${path}/${i}`, over, holds.length ? holds.map(h => h.point ? h : { ...h, from: h.from + n }) : holds, deep + 1); if (holds.length) n += size(k); });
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
      if (!x) this.members.set(key, x = { part: p, stamp: -1, turn: 0, n, m: p.m, box: new THREE.Box3(), holds, from: 0, fresh: true, nums: null, tint: null, swim: null, each: 1, job: null });
      x.turn = this.turn; x.holds = holds; x.nums = over?.nums ?? null; x.tint = over?.tint ?? null; x.swim = over?.swim ?? null; x.each = e.copies;
      if (x.stamp !== now) {
        x.stamp = now; x.part = p; x.n = n; x.fresh = true;
        const job = x.job = over?.job ? { ...over.job, inner: over.job.inner === SELF ? { m: p.m, count: p.count } : { m: product(over.job.inner, p), count: over.job.inner.count * p.count } } : null;
        if (job) x.m = EMPTY; else if (over) { if (x.m.length !== n * 16 || x.m === p.m) x.m = new Float32Array(n * 16); for (let a = 0; a < over.count; a++) for (let b = 0; b < p.count; b++) times(x.m, (a * p.count + b) * 16, over.m, a * 16, p.m, b * 16); } else x.m = p.m;
        if (job) shell(x, job); else around(x);
      }
      const s = p.surface, shadow = e.shadow && !s.clear, alone = !!(x.job || s.each || x.tint || x.swim || s.depth || written(s.material) || p.skin || p.forms || p.faces || s.material.transparent), kind = +shadow + 2 * +!!p.hint + 4 * +(holds.length > 0);
      // A text for each of a thousand nodes and each image costs more than all the rest.
      if (!x.with || x.with.g !== p.geometry || x.with.s !== s.material || x.with.kind !== kind) x.with = { g: p.geometry, s: s.material, kind, name: `${idOf(p.geometry)} ${idOf(s.material)} ${kind}` };
      const at = alone ? key : x.with.name;
      let h = this.hung.get(at);
      if (h && (h.alone !== alone || !!h.card !== !!x.job)) { this.drop(h); h = undefined; }
      if (!h) { this.hung.set(at, h = this.make(p, n, alone, !!x.job)); }
      if (h.turn !== this.turn) { h.turn = this.turn; h.was = h.members; h.members = []; }
      h.members.push(x); h.mesh.castShadow = shadow; h.mesh.visible = !p.hint || this.hints; h.mesh.userData.touch = holds.length > 0;
    });
  }
  private make(p: Part3, n: number, alone: boolean, card = false): Hung {
    const room = n === 1 ? 1 : Math.ceil(n * 1.25), mesh = new THREE.InstancedMesh(p.geometry, p.surface.material, card ? 0 : room);
    mesh.matrixAutoUpdate = false; if (card) mesh.instanceMatrix = this.card!.room(room); else mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.boundingSphere = new THREE.Sphere(); mesh.receiveShadow = true;
    const h: Hung = { mesh, room, turn: 0, alone, members: [], was: [], order: null, shell: null, sorted: -1, sphere: mesh.boundingSphere, each: undefined, card: card ? mesh.instanceMatrix as OnCard : null, dressed: [], laid: [], due: false, n: 0, all: EMPTY, may: false, news: true, balls: null, cut: null, base: null, sizes: null, cells: null, full: null, pose: null };
    mesh.onBeforeRender = () => { if (h.cut) mesh.count = h.cut.seen; }; mesh.onBeforeShadow = (_r, _o, _c, _s, _g, deep) => { if (h.cut) mesh.count = h.cut.seen + h.cut.thrown; if (!mesh.customDepthMaterial) noPicture(deep); }; mesh.onAfterRender = mesh.onAfterShadow = () => { mesh.count = h.n; };
    // Nobody can read these matrices here: what three.js would find out from them is told.
    if (card) { mesh.raycast = (ray, out) => { const job = h.members[0]?.job; if (job && !job.crowd.seats.live && ray.ray.intersectsSphere(BALL.copy(h.sphere).applyMatrix4(mesh.matrixWorld))) touch(mesh, job, ray, out); }; mesh.computeBoundingSphere = () => { mesh.boundingSphere = h.sphere; }; mesh.computeBoundingBox = () => { mesh.boundingBox = h.sphere.getBoundingBox(mesh.boundingBox ?? new THREE.Box3()); }; }
    // A finger asks for the thing at rest.
    else mesh.raycast = (ray, out) => { const was = mesh.boundingSphere; mesh.boundingSphere = h.sphere; try { THREE.InstancedMesh.prototype.raycast.call(mesh, ray, out); } finally { mesh.boundingSphere = was; } };
    mesh.userData.hung = h; this.root.add(mesh);
    if (!alone) this.dress(h, p, false);
    return h;
  }
  /** Its members are known: what is new of them goes to the card. */
  private fill(key: string, h: Hung): void {
    let n = 0, moved = h.members.length !== h.was.length; const l = h.members;
    for (let i = 0; i < l.length; i++) { const x = l[i]!; if (h.was[i] !== x || x.from !== n) { moved = true; } x.from = n; n += x.n; }
    if (n > h.room) { this.drop(h); const g = this.make(l[0]!.part, n, h.alone, !!h.card); Object.assign(g, { turn: h.turn, members: l }); this.hung.set(key, g); g.mesh.castShadow = h.mesh.castShadow; g.mesh.visible = h.mesh.visible; g.mesh.userData.touch = h.mesh.userData.touch; h = g; moved = true; }
    const p = l[0]!.part, other = h.alone && (l[0]!.fresh || h.each !== p.surface.each || h.mesh.material !== p.surface.material);
    if (!moved && !other && !l.some(x => x.fresh)) return;
    const t = p.surface, g = p.geometry, triangles = (g.index?.count ?? g.attributes.position?.count ?? 0) / 3;
    // Code of an author counts the copies, or moves the points who knows where: such a thing is drawn as it is.
    h.may = !this.table && n > 1 && (!!h.card || n <= CULL.most) && n * triangles >= CULL.from && !t.depth && !written(t.material) && !(h.card && (t.material.transparent || l[0]!.job!.crowd.seats.live));
    if (h.n !== n || !h.may) { if (h.order) moved = true; h.cut = null; h.order = h.base = null; } h.mesh.count = h.n = n; h.news = true; h.sizes = null;
    if (h.card) {
      const x = l[0]!, now = [p.geometry, t.material, t.depth, t.distance, t.each, !!x.tint, p.skin, p.forms];
      if (!alike(h.dressed, now)) { h.dressed = now; h.laid = []; h.full = null; h.each = t.each; this.dress(h, p, !!x.tint); }
      if (h.order?.length !== n || !t.material.transparent && !h.may) h.order = null;
      h.sorted = -1; h.due = !this.table && (!!p.faces || t.material.transparent || h.may); if (!h.due) this.lay(h, n);
    } else if (h.alone) {
      // What swims is new in each image: only its places, not its dress.
      if (other || moved) { const x = l[0]!, now = [p.geometry, t.material, t.depth, t.distance, t.each, !!x.tint, p.skin, p.forms, !!x.swim]; if (!x.swim || !alike(h.dressed, now)) { h.dressed = now; h.each = t.each; this.dress(h, p, !!x.tint, !!x.swim); } } h.sorted = -1; if (t.material.transparent) { h.cut = null; h.order = h.base = null; } h.all = l[0]!.m; this.lay(h, n); }
    else if (h.may) { if (l.length === 1) h.all = l[0]!.m; else { h.all = new Float32Array(n * 16); for (const x of l) h.all.set(x.m, x.from * 16); } this.lay(h, n); }
    else {
      const to = h.mesh.instanceMatrix; if (moved || to.updateRanges.length > 32) { moved = true; to.clearUpdateRanges(); } // What nobody has drawn yet still waits to be sent.
      for (const x of l) if (moved || x.fresh) { (to.array as Float32Array).set(x.m, x.from * 16); if (!moved) to.addUpdateRange(x.from * 16, x.n * 16); }
      if (moved) to.addUpdateRange(0, n * 16); to.needsUpdate = true;
    }
    B.makeEmpty(); for (const x of l) { B.union(x.box); x.fresh = false; }
    B.getBoundingSphere(h.sphere); this.posed(h);
  }
  /** What moves in itself, or bends as it swims, reaches further than at rest: three.js gets a ball that holds it as it is now, and can leave it out. */
  private posed(h: Hung): void {
    const x = h.members[0]!, p = x.part, moves = p.skin || p.forms, s = moves ? ballOf(p, BALL) : p.geometry.boundingSphere!; h.pose = null; h.mesh.boundingSphere = h.sphere;
    if (moves) { h.mesh.frustumCulled = !p.surface.depth && !!s; if (!s) h.may = false; } else if (!x.swim) return; if (!s) return;
    h.pose = new THREE.Sphere(); h.mesh.boundingSphere = h.pose;
    if (x.job) { const b = boxOf(x.job.crowd, thingOf(x.job.inner, s), new THREE.Box3()), o = x.job.outer, all = o ? new THREE.Box3() : b; if (o) for (let k = 0; k < o.count; k++) all.union(B.copy(b).applyMatrix4(N.fromArray(o.m, k * 16))); all.getBoundingSphere(h.pose); }
    else ballAround(h.balls = ballsOf(x.m, h.n, s, null, x.swim, p.count), h.n, h.pose);
  }
  private drop(h: Hung): void { h.mesh.removeFromParent(); this.undress(h); h.mesh.dispose(); if (h.card) this.card!.drop(h.card); }
  /** The shape and its material; and a shell with the lists of the material, because three.js keeps those with the shape, which others use too. */
  private dress(h: Hung, p: Part3, tinted: boolean, swims = false): void {
    const m = h.mesh, s = p.surface, each = s.each, more = each && (each.opacity || each.metalness || each.roughness || each.glow);
    this.undress(h);
    m.material = s.material; m.customDepthMaterial = s.depth as THREE.Material; m.customDistanceMaterial = s.distance as THREE.Material;
    if (!s.depth) delete (m as Partial<typeof m>).customDepthMaterial; if (!s.distance) delete (m as Partial<typeof m>).customDistanceMaterial;
    if (this.table && s.material.defines && 'IX_FLAT' in s.material.defines) s.material.toneMapped = false;
    if (swims) { const w = h.swims = { of: s.material, material: swimming(s.material), depth: swimming(s.depth ?? DEPTH), distance: swimming(s.distance ?? DISTANCE), rows: rowsOf(h.room) }; m.material = w.material; m.customDepthMaterial = w.depth; m.customDistanceMaterial = w.distance; }
    if (more || swims) {
      const g = h.shell = new THREE.BufferGeometry();
      for (const [k, a] of Object.entries(p.geometry.attributes)) g.setAttribute(k, a);
      g.setIndex(p.geometry.index); g.setDrawRange(p.geometry.drawRange.start, p.geometry.drawRange.count); g.boundingSphere = p.geometry.boundingSphere;
      h.swims?.rows.put(g);
      if (more) { g.setAttribute('ixEach', new THREE.InstancedBufferAttribute(new Float32Array(h.room * 4), 4)); g.setAttribute('ixGlow', new THREE.InstancedBufferAttribute(new Float32Array(h.room * 3), 3)); }
    }
    m.geometry = h.shell ?? p.geometry;
    if (each?.colour || tinted) { m.instanceColor ??= new THREE.InstancedBufferAttribute(new Float32Array(h.room * 3), 3); } else if (m.instanceColor) m.instanceColor = null;
    const x = m as unknown as Record<string, unknown>;
    if (p.skin) Object.assign(x, { isSkinnedMesh: true, skeleton: p.skin.skeleton, bindMatrix: p.skin.bindMatrix, bindMatrixInverse: ONE, bindMode: 'detached' }); else if (x.isSkinnedMesh) for (const k of ['isSkinnedMesh', 'skeleton', 'bindMatrix', 'bindMatrixInverse', 'bindMode']) delete x[k];
    if (p.forms) { m.morphTargetInfluences = p.forms.morphTargetInfluences!; m.morphTargetDictionary = p.forms.morphTargetDictionary!; } else if (m.morphTargetInfluences) { delete (m as Partial<typeof m>).morphTargetInfluences; }
    m.frustumCulled = !p.skin && !p.forms && !s.depth;
  }
  /** three.js throws away what hangs on a shape together with it: the shared parts are taken off before. */
  private undress(h: Hung): void {
    const g = h.shell, w = h.swims; h.shell = null; h.swims = null; if (w) for (const m of [w.material, w.depth, w.distance]) m.dispose();
    if (!g) return;
    for (const k of Object.keys(g.attributes)) if (!k.startsWith('ix')) g.deleteAttribute(k);
    g.setIndex(null); g.dispose();
  }
  /** Writes the copies of a mesh that is alone for the card, in their order. */
  private lay(h: Hung, n: number): void {
    const { part, nums, tint, swim, each: own1, job } = h.members[0]!, m = h.all, sent = h.cut ? h.cut.seen + h.cut.thrown : n;
    if (job) { job.order = h.order; job.cut = h.cut && h.cells?.cells ? { cells: h.cells.cells, pieces: piecesOf(h.cut.has, h.cells.cells, job.inner.count) } : null; this.card!.write(job, h.card!); const now = [nums, tint, part.surface.each, part.ids, h.order, h.order && h.seen]; if (alike(h.laid, now)) return this.some(h); h.laid = now; }
    const out = h.mesh.instanceMatrix, o = h.order, to = out.array as Float32Array;
    if (!job) { if (o) for (let i = 0; i < n; i++) { const a = o[i]! * 16; for (let k = 0; k < 16; k++) to[i * 16 + k] = m[a + k]!; } else to.set(m); out.clearUpdateRanges(); out.addUpdateRange(0, sent * 16); out.needsUpdate = true; }
    if (h.swims && swim) { const { data } = h.swims.rows, to = data.array as Float32Array; for (let i = 0; i < n; i++) { const r = Math.floor((o ? o[i]! : i) / part.count) * ROW; for (let k = 0; k < ROW; k++) to[i * ROW + k] = swim[r + k]!; } data.clearUpdateRanges(); data.addUpdateRange(0, n * ROW); data.needsUpdate = true; }
    const each = part.surface.each, c = h.mesh.instanceColor, x = h.shell?.attributes.ixEach, g = h.shell?.attributes.ixGlow;
    if (!each && !tint || !c && !x) return;
    const linear = each?.colour?.map(v => light(v, new THREE.Color())), pick = (l: number[] | undefined, k: number) => l ? l[k % l.length]! : 1;
    for (let i = 0; i < n; i++) {
      const at = job ? told(job, i) : o ? o[i]! : i, own = at % part.count, p = (at - own) / part.count, k = (part.ids ? part.ids[own]! : own) + (nums ? nums[p]! * own1 : 0);
      if (c) { const v = linear?.[k % linear.length], q = p * 3; c.setXYZ(i, (v?.r ?? 1) * (tint?.[q] ?? 1), (v?.g ?? 1) * (tint?.[q + 1] ?? 1), (v?.b ?? 1) * (tint?.[q + 2] ?? 1)); }
      if (each && x && g) { x.setXYZW(i, pick(each.opacity, k), pick(each.metalness, k), pick(each.roughness, k), 1); const v = each.glow?.[k % each.glow.length]; g.setXYZ(i, v?.r ?? 1, v?.g ?? 1, v?.b ?? 1); }
    }
    if (c) c.needsUpdate = true; if (x && g) x.needsUpdate = g.needsUpdate = true;
    if (job) { h.full = h.cut ? this.numbers(h).map(a => (a.array as Float32Array).slice()) : null; this.some(h); }
  }
  private numbers(h: Hung): THREE.InstancedBufferAttribute[] { return [h.mesh.instanceColor, h.shell?.attributes.ixEach, h.shell?.attributes.ixGlow].filter(x => !!x) as THREE.InstancedBufferAttribute[]; }
  /** The numbers of a crowd (colours and so on) go the way of its copies: only those that are drawn, close together. */
  private some(h: Hung): void {
    const job = h.members[0]!.job!, l = job.cut?.pieces, n = job.crowd.seats.count; if (!l || !h.full) return;
    for (const [i, a] of this.numbers(h).entries()) { const from = h.full[i]!, to = a.array as Float32Array, w = a.itemSize; let at = 0; for (let k = 0; k < l.length; k += 3) { const o = (l[k]! * n + l[k + 1]!) * w, many = l[k + 2]! * w; to.set(from.subarray(o, o + many), at); at += many; } a.clearUpdateRanges(); a.addUpdateRange(0, at); a.needsUpdate = true; }
  }
  /** Around all that is hung, without the air that `bounds` has: to look at the scene from its sides. */
  tight(): THREE.Box3 {
    const all = new THREE.Box3(), b = new THREE.Box3();
    for (const { mesh, sphere } of this.hung.values()) if (mesh.visible && sphere.radius < 1e7) { mesh.computeBoundingBox(); if (mesh.boundingBox && !mesh.boundingBox.isEmpty()) all.union(b.copy(mesh.boundingBox).applyMatrix4(mesh.matrixWorld)); }
    for (const c of this.clouds) if (c.of.look) for (let k = 0; k < c.count; k++) { b.copy(c.of.swarm.box); if (c.m) b.applyMatrix4(N.fromArray(c.m, k * 16)); all.union(b); }
    for (const o of this.guests.keys()) { o.parent!.updateMatrixWorld(true); b.setFromObject(o); if (!b.isEmpty()) all.union(b); }
    if (this.land) all.union(piece(this.land, b));
    return all.isEmpty() ? all.set(new THREE.Vector3(-50, -50, -50), new THREE.Vector3(50, 50, 50)) : all;
  }
  /** Hangs this land, and no other. */
  put(land: Land | null): void { if (this.land && this.land !== land) { this.guestHolds.delete(this.land.object); if (this.land.object.parent === this.root) this.land.object.removeFromParent(); } this.land = land; if (!land) return; if (land.object.parent !== this.root) this.root.add(land.object); this.guestHolds.set(land.object, this.onLand); }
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
      const t = x.light;
      t.color.copy(l.colour); t.intensity = l.intensity; t.position.copy(l.at); if (over) t.position.applyMatrix4(M.fromArray(over.m, a * 16));
      if ('target' in t) { t.target.position.copy(l.to); if (over) t.target.position.applyMatrix4(M); }
      t.userData.shadow = e; t.userData.way = new THREE.Vector3().subVectors(t.position, (t as THREE.SpotLight).target?.position ?? V.set(0, 0, 0));
      if (l.kind !== 'sun') (t as THREE.PointLight).distance = l.radius;
      if (l.kind === 'spot') { (t as THREE.SpotLight).angle = THREE.MathUtils.degToRad(l.angle / 2); (t as THREE.SpotLight).penumbra = l.soft; }
      this.lamps.push({ of: e, lamp: l, light: t });
    });
  }
  /** Who throws a shadow. With another number of them three.js makes every shader again, and the picture stands still for a moment: so a lamp that is dimmed to nothing keeps its shadow, as long as no other needs the place, and only its picture is not drawn. */
  private cast(): void {
    let left = MOST_SHADOWS; for (const l of this.lamps) l.light.castShadow = false;
    for (const lit of [true, false]) for (const { of, lamp, light: t } of this.lamps) if (of.shadow && lamp.intensity > 0 === lit) {
      t.castShadow = left > 0; if (left > 0) { left--; const s = t.shadow; s.autoUpdate = lit; if (!lit && !s.map) s.needsUpdate = true; } else if (lit) this.say(of, `Only ${MOST_SHADOWS} lights can throw a shadow. The others shine without.`);
    }
  }
  /** The shadow of a sun covers what is seen, not more: else it is coarse. In steps, so it does not tremble when things move. */
  shadows(eye: Eye): void {
    for (const { light: l } of this.lamps) if (l.castShadow) this.fitted(l, eye);
  }
  fitted(l: Lit['light'], eye: Eye): void { fit(l, this.casters, eye, !!this.world); }

  private eyes: Eyes | null = null;
  /** For this eye: clear things from back to front, pictures that look at who looks, and only the copies that it sees or whose shadow it may see. `sun`: the light of a scene that has none (null: it has). Without it all copies are drawn. */
  arrange(camera: THREE.Camera, sun?: THREE.DirectionalLight | null): void {
    camera.updateMatrixWorld();
    const way = V.setFromMatrixColumn(camera.matrixWorld, 2), at = `${camera.matrixWorld.elements.join()}`, moved = at !== this.seen; this.seen = at;
    const eyes = CULL.use && sun !== undefined && !this.table ? eyesOf(camera, sun ? [...this.lamps.map(l => l.light), sun] : this.lamps.map(l => l.light)) : null, other = !sameEyes(eyes, this.eyes); this.eyes = eyes;
    Q.setFromRotationMatrix(camera.matrixWorld);
    for (const h of this.hung.values()) {
      if (h.card) { this.seek(h, way, moved, eyes, other); continue; }
      const x = h.members[0]!, n = h.n, faces = h.alone && x.part.faces && !this.table, sort = h.alone && n > 1 && x.part.surface.material.transparent; let lay = false;
      if ((faces || sort) && (moved || h.sorted !== x.stamp)) {
        h.sorted = x.stamp; lay = true;
        if (sort) {
          const far = new Float32Array(n), order = h.base?.length === n ? h.base : Uint32Array.from({ length: n }, (_, i) => i);
          for (let i = 0; i < n; i++) far[i] = x.m[i * 16 + 12]! * way.x + x.m[i * 16 + 13]! * way.y + x.m[i * 16 + 14]! * way.z;
          h.base = order.sort((a, b) => far[a]! - far[b]! || a - b);
        }
        if (faces) {
          const m = x.m === x.part.m ? x.m = h.all = x.m.slice() : x.m, r = M.makeRotationFromQuaternion(Q).elements; h.news = true;
          const sizes = h.sizes ??= Float32Array.from({ length: n * 3 }, (_, i) => { const a = Math.floor(i / 3) * 16 + i % 3 * 4; return Math.hypot(m[a]!, m[a + 1]!, m[a + 2]!); });
          for (let a = 0, i = 0; a < n * 16; a += 16) for (let c = 0; c < 3; c++, i++) { const s = sizes[i]!; for (let k = 0; k < 3; k++) m[a + c * 4 + k] = r[c * 4 + k]! * s; }
        }
      }
      if (h.may && (h.news || other || lay)) {
        if (eyes && (h.news || !h.balls) && !h.pose) h.balls = ballsOf(h.all, n, x.part.geometry.boundingSphere!, h.balls);
        const cut = eyes ? choose(h.balls!, n, null, eyes, h.mesh.castShadow, h.cut) : h.cut ? null : 'same'; if (cut !== 'same') { h.cut = cut; lay = true; }
      }
      if (eyes) h.news = false; if (!lay) continue;
      h.order = h.cut ? sorted(h.cut.has, h.base) : h.base; this.lay(h, n);
    }
  }

  /** The same for a crowd on the card: it gets the way to who looks, and the order. Sorted by where the points were laid: what the movement adds is not seen in it. */
  private seek(h: Hung, way: THREE.Vector3, moved: boolean, eyes: Eyes | null, other: boolean): void {
    const x = h.members[0]!, job = x.job!, n = h.n, sort = n > 1 && x.part.surface.material.transparent && !this.table && !job.crowd.seats.live;
    const chose = h.may && (h.news || other || !h.cells?.cells) && this.cells(h, job, eyes); if (eyes) h.news = false;
    if (!chose && !h.due && !(moved && (sort || x.part.faces))) return;
    h.due = false; if (x.part.faces && !this.table) job.look = new Float32Array(new THREE.Matrix3().setFromMatrix4(M.makeRotationFromQuaternion(Q)).elements);
    if (sort) { const to = job.outer ? M.fromArray(job.outer.m) : M.identity(); if (job.crowd.over) to.multiply(N.fromArray(job.crowd.over)); const e = to.elements, a = [0, 4, 8].map(c => e[c]! * way.x + e[c + 1]! * way.y + e[c + 2]! * way.z), key = `${idOf(job.crowd.seats)} ${a.join()}`; if (key !== h.seen || h.order?.length !== n) { h.order = byDepth(job.crowd.seats.a, n, a[0]!, a[1]!, a[2]!, h.order); h.seen = key; } }
    this.lay(h, n);
  }
  /** Which cells of a crowd this eye sees. True: others than before. */
  private cells(h: Hung, job: Job, eyes: Eyes | null): boolean {
    const { seats, own, over } = job.crowd;
    // Points that are new in each image are not put in cells: that costs more than it saves. So when others come in their place they wait until they are seen a second time.
    if (h.cells && h.cells.of !== seats.a) { const was = !!h.cut; h.cells = { of: seats.a, cells: null, at: null }; h.cut = h.order = null; return was; }
    if (!h.cells?.cells) { h.cells = { of: seats.a, cells: cellsOf(seats.a, seats.count), at: null }; h.cut = null; }
    const p = h.members[0]!.part, c = h.cells.cells!; let cut: Cut | 'same' | null = null; listed(c, own);
    if (eyes) {
      if (h.news || !h.cells.at) { const s = (p.skin || p.forms) && ballOf(p, BALL) || p.geometry.boundingSphere!; let far = thingOf(job.inner, s); if (p.faces) far += 2 * thingOf(job.inner, BALL.set(s.center, 0)); h.cells.at = cellBalls(c, over, job.outer, roomOf(job.crowd, far)); }
      const { balls, counts } = h.cells.at; cut = choose(balls, counts.length, counts, eyes, h.mesh.castShadow, h.cut); if (cut === 'same' && h.cut) return false;
    }
    if (cut && cut !== 'same') { cut.seen *= job.inner.count; cut.thrown *= job.inner.count; }
    // All of them, but still in the order of the cells: where two surfaces lie in each other the first that is drawn wins, and that must not change as the eye goes by.
    else { if (h.cut?.seen === h.n) return false; cut = whole(c.counts.length * (job.outer?.count ?? 1), h.n); }
    h.cut = cut; h.order = c.order; return true;
  }

  // ── Fingers ──
  /** What is under this place of the picture (−1 to 1). Null: nothing that can be touched. */
  under(at: THREE.Vector2, camera: THREE.Camera): Hits | null {
    const hit = this.first(at, camera, o => { const h = o.userData.hung as Hung | undefined; return h ? h.members.some(m => m.holds.length > 0) : !!this.guestHolds.get(o.userData.guest as THREE.Object3D)?.length; }); return hit && this.hit(hit.object, hit.instanceId);
  }
  /** What is in front there, if it is one of those that `may` be touched. These are asked first, for three.js tries every triangle: a table with a million of them and nothing to touch would stop at each finger. */
  private first(at: THREE.Vector2, camera: THREE.Camera, may: (o: THREE.Object3D) => boolean): THREE.Intersection | null {
    const own: THREE.Object3D[] = [], others: THREE.Object3D[] = []; for (const o of this.root.children) { const h = o.userData.hung as Hung | undefined; if (!h || h.mesh.visible) (may(o) ? own : others).push(o); }
    if (!own.length) return null;
    this.scene.updateMatrixWorld(); const ray = new THREE.Raycaster(); ray.setFromCamera(at, camera); ray.params.Line = { threshold: 5 };
    const hit = ray.intersectObjects(own, true)[0]; if (!hit) return null;
    ray.far = hit.distance; for (const o of others) if (ray.intersectObject(o, true).some(x => x.distance < hit.distance)) return null;
    return hit;
  }
  /** The fingers that a picture on a *Quad* has taken. `i`: which of its copies, however they are sorted. */
  private readonly pressed = new Map<number, { key: string; part: Part3; i: number; at: Point }>();
  /** A finger on a picture that stands in the scene. False: there is none, or nothing in it wants the finger. */
  onQuad(finger: number, kind: Finger, at: THREE.Vector2, camera: THREE.Camera): boolean {
    let c = this.pressed.get(finger); const tell = (kind: Finger): boolean => c!.part.tap?.(c!.at, kind, finger) ?? false;
    if (kind === 'down') {
      if (c) { this.pressed.delete(finger); tell('cancel'); }
      const hit = this.first(at, camera, o => !!(o.userData.hung as Hung | undefined)?.members.some(m => m.part.tap)), h = hit?.object.userData.hung as Hung | undefined;
      // Those that the graphics card places are not known one by one here.
      if (!h || h.card) return false;
      const key = [...this.hung].find(x => x[1] === h)?.[0], i = h.order?.[hit!.instanceId ?? 0] ?? hit!.instanceId ?? 0, part = h.members.find(x => i < x.from + x.n)?.part; if (key === undefined || !part?.tap) return false;
      c = { key, part, i, at: { x: 0, y: 0 } }; if (!this.place(c, at, camera) || !tell('down')) return false; this.pressed.set(finger, c); return true;
    }
    if (!c) return false;
    if (kind !== 'move') this.pressed.delete(finger);
    const there = this.place(c, at, camera); if (there || kind !== 'move') tell(there ? kind : 'cancel');
    return true;
  }
  /** Where on the picture, also beside its edge. */
  private place(c: { key: string; part: Part3; i: number; at: Point }, at: THREE.Vector2, camera: THREE.Camera): boolean {
    const h = this.hung.get(c.key), part = h?.members.find(x => c.i < x.from + x.n)?.part, n = h?.order ? h.order.indexOf(c.i) : c.i; if (!h || !part?.tap || n < 0 || n >= h.n) return false;
    c.part = part;
    this.scene.updateMatrixWorld(); const ray = new THREE.Raycaster(), m = new THREE.Matrix4(); ray.setFromCamera(at, camera); h.mesh.getMatrixAt(n, m); m.premultiply(h.mesh.matrixWorld);
    if (!m.determinant()) return false;
    if (!part.geometry.boundingBox) part.geometry.computeBoundingBox();
    const flat = part.geometry.boundingBox!, up = flat.max.y - flat.min.y < 0.5, r = ray.ray.applyMatrix4(m.invert()), k = up ? -r.origin.y / r.direction.y : -r.origin.z / r.direction.z;
    if (!(k > 0) || !Number.isFinite(k)) return false;
    const p = r.at(k, new THREE.Vector3()); c.at = { x: p.x, y: up ? p.z : -p.y }; return true;
  }
  /** Where this line meets the thing of *TouchPlaces*, whatever stands before it. Only its own meshes are asked: a hundred thousand blades cost nothing here. */
  meet(g: Ground, ray: THREE.Raycaster): Met | null {
    const own = (l: Hold[]): boolean => l.some(x => x.fingers === g), all: THREE.Object3D[] = []; for (const h of this.hung.values()) if (h.mesh.visible && h.members.some(m => own(m.holds))) all.push(h.mesh); for (const [o, l] of this.guestHolds) if (own(l)) all.push(o);
    if (!all.length) return null; this.root.updateWorldMatrix(true, true);
    for (const hit of ray.intersectObjects(all, true)) {
      const x = this.hit(hit.object, hit.instanceId)?.holds.find(x => x.fingers === g); if (!x) continue;
      // Of several copies of the thing each counts for itself.
      const over = this.grounds.get(g), each = Math.max(1, below(g.e.kids)), n = Math.floor(x.which / each), k = over?.nums ? over.nums.indexOf(n) : n, back = new THREE.Matrix4().copy(this.root.matrixWorld); if (over?.m.length) back.multiply(new THREE.Matrix4().fromArray(over.m, Math.min(over.count - 1, Math.max(0, k)) * 16)); back.invert();
      const mesh = hit.object as THREE.InstancedMesh, turned = hit.object.matrixWorld.clone(), out = hit.face?.normal.clone() ?? new THREE.Vector3(0, 1, 0); if (hit.instanceId !== undefined && !(mesh.userData.hung as Hung | undefined)?.card) turned.multiply(new THREE.Matrix4().fromArray(mesh.instanceMatrix.array, hit.instanceId * 16));
      out.applyNormalMatrix(new THREE.Matrix3().getNormalMatrix(turned)); if (out.dot(ray.ray.direction) > 0) out.negate(); out.applyNormalMatrix(new THREE.Matrix3().getNormalMatrix(back)); return { at: hit.point.clone().applyMatrix4(back), out };
    }
    return null;
  }
  hit(o: THREE.Object3D, instance: number | undefined): Hits | null {
    const h = o.userData.hung as Hung | undefined;
    if (h) {
      const i = instance === undefined ? 0 : h.members[0]?.job ? told(h.members[0].job, instance) : h.order ? h.order[instance] ?? 0 : instance, w = h.members.find(x => i < x.from + x.n) ?? h.members[0]!, at = i - w.from, own = at % w.part.count, copy = w.part.ids ? w.part.ids[own]! : own;
      return w.holds.length ? { holds: w.holds.map(x => { let which = x.from + (x.point ? 0 : copy), k = Math.floor(at / w.part.count); for (let i = x.steps.length - 1; i >= 0; i--) { const s = x.steps[i]!, n = k % s.count; which += (s.ids ? s.ids[n]! : n) * s.each; k = Math.floor(k / s.count); } return { fingers: x.fingers, which, ...(w.part.names && { part: w.part.names }) }; }) } : null;
    }
    for (let x: THREE.Object3D | null = o; x; x = x.parent) { const l = this.guestHolds.get(x); if (l) return l.length ? { holds: l.map(y => ({ fingers: y.fingers, which: y.from })) } : null; }
    return null;
  }
  has(o: THREE.Object3D): boolean { for (let x: THREE.Object3D | null = o; x; x = x.parent) if (x === this.root) return true; return false; }

  /** The sun of its sky shines. */ sunny = false;
  /** What shines here, as far as it decides which shaders are needed: how many lamps of which kind, their shadows and pictures. */
  shine(): string { return `${this.lamps.map(l => `${l.lamp.kind}${+l.light.castShadow}${l.of.picture ? 'p' : ''}`)}|${+this.sunny}${+!!this.soft}${+!!this.scene.fog}${+!!this.scene.environment}`; }
  /** What decides which shaders are needed, in one text. */
  sign(): string {
    let s = this.shine();
    for (const h of this.hung.values()) { const p = h.members[0]!.part, m = p.surface.material as THREE.Material & { id: number; version: number }; s += `,${m.id}.${m.version - (turned.get(m) ?? 0)}${h.mesh.instanceColor ? 'c' : ''}${p.skin ? 's' : ''}${p.forms ? 'f' : ''}${p.geometry.attributes.tangent ? 't' : ''}${h.mesh.castShadow ? 'd' : ''}`; }
    for (const o of this.guests.keys()) s += `,g${o.id}`;
    return this.land ? `${s},w${+this.land.object.castShadow}` : s;
  }
  /** Draws, or asks for shaders. What three.js counts on a material while it does so is no change of ours. */
  steady<T>(draw: () => T): T {
    const l: [THREE.Material, number][] = []; for (const h of this.hung.values()) { const m = h.members[0]!.part.surface.material as THREE.Material; if (m.side === THREE.DoubleSide && (m.transparent || (m as THREE.MeshPhysicalMaterial).transmission > 0)) l.push([m, m.version]); }
    try { return draw(); } finally { for (const [m, was] of new Map(l)) if (m.version !== was) turned.set(m, (turned.get(m) ?? 0) + m.version - was); }
  }
  /** What in it counts in pixels of its own: drawn smaller and enlarged, it would look coarser. Null: nothing. */
  coarse(): string | null {
    let why: string | null = null;
    this.root.traverseVisible(o => {
      const x = o as THREE.Mesh & { isPoints?: true; isLine?: true; isLineSegments2?: true }; if (why || !x.material) return;
      const all = [x.material].flat();
      why = x.isPoints ? 'own code draws points' : x.isLine || x.isLineSegments2 ? 'own code draws lines' : all.some(m => (m as THREE.MeshBasicMaterial).wireframe) ? 'a Wireframe has thin lines'
        : all.some(m => { const s = m as THREE.ShaderMaterial; return s.userData.pixels || s.isShaderMaterial && inPixels(`${s.vertexShader}${s.fragmentShader}`); }) ? 'own code counts pixels' : null;
    });
    return why;
  }
  materials(): THREE.Material[] { const s = new Set<THREE.Material>(); this.root.traverse(o => { for (const m of [(o as THREE.Mesh).material].flat()) if (m) s.add(m); }); return [...s]; }
  dispose(): void {
    this.put(null); for (const h of this.hung.values()) this.drop(h);
    for (const l of this.lights.values()) l.light.dispose();
    for (const o of this.guests.keys()) if (o.parent?.userData.guest === o && o.parent.parent === this.root) o.parent.removeFromParent();
    this.hung.clear(); this.members.clear(); this.last.length = 0; this.clouds.length = 0; this.lights.clear(); this.joints.clear(); this.guests.clear(); this.guestHolds.clear(); this.lamps.length = 0; this.scene.clear();
  }
}
/** What one sees through and has two sides is drawn twice, and three.js counts each time as a change of the material. Taken as ours, all shaders were asked for again in every image, and nothing was ever made ready. */
const turned = new WeakMap<THREE.Material, number>();
/** What the things around a copy tell it: with points in points the numbers go on, and the colours lie over each other. */
function along(over: Carried | null, count: number, ids: Uint32Array | null, tint: Float32Array | null, most = 1): { nums: Uint32Array | null; tint: Float32Array | null } {
  const many = over?.count ?? 1; if (many === 1 && !over?.nums && !over?.tint) return { nums: ids, tint };
  const nums = ids || over?.nums ? new Uint32Array(many * count) : null, all = tint || over?.tint ? new Float32Array(many * count * 3) : null;
  for (let a = 0, i = 0; a < many; a++) for (let b = 0; b < count; b++, i++) {
    if (nums) nums[i] = ids ? (over?.nums?.[a] ?? 0) * most + ids[b]! : over!.nums![a]!;
    if (all) for (let k = 0; k < 3; k++) all[i * 3 + k] = (over?.tint?.[a * 3 + k] ?? 1) * (tint?.[b * 3 + k] ?? 1);
  }
  return { nums, tint: all };
}
/** The things in one copy swim as that copy does. */
const each = (rows: Float32Array, count: number): Float32Array => { const out = new Float32Array(rows.length * count); for (let k = 0, at = 0; k < rows.length; k += ROW) for (let b = 0; b < count; b++, at += ROW) out.set(rows.subarray(k, k + ROW), at); return out; };
/** A picture on a thing changes its shadow only when it cuts holes. Without this three.js, which has one material for all plain shadows, needs a shader with a picture or one without, after what it drew before. */
export function noPicture(deep: THREE.Material): void { const d = deep as THREE.MeshDepthMaterial; if (!d.alphaTest) d.map = d.alphaMap = null; }
const DEPTH = new THREE.MeshDepthMaterial(), DISTANCE = new THREE.MeshDistanceMaterial();
/** Code of an author counts the copies by their place in the mesh: nothing of another node may stand before them. */
const written = (m: THREE.Material): boolean => (m as THREE.ShaderMaterial).isShaderMaterial || Object.hasOwn(m, 'onBeforeCompile') && !m.userData.repeat;
const ONE = new THREE.Matrix4(), B = new THREE.Box3(), N = new THREE.Matrix4(), BALL = new THREE.Sphere(), EMPTY = new Float32Array(0), SELF = { m: new Float32Array(ONE.elements), count: 1 };
const alike = (a: readonly unknown[] | undefined, b: readonly unknown[]): boolean => a?.length === b.length && b.every((x, k) => x === a[k]);
const product = (a: { m: Float32Array; count: number }, p: Part3): Float32Array => { const m = new Float32Array(a.count * p.count * 16); for (let x = 0; x < a.count; x++) for (let b = 0; b < p.count; b++) times(m, (x * p.count + b) * 16, a.m, x * 16, p.m, b * 16); return m; };
/** Around a crowd that the card places: not counted, but never too small. */
function shell(x: Member, job: Job): void {
  boxOf(job.crowd, thingOf(job.inner, x.part.geometry.boundingSphere!), x.box); const o = job.outer; if (!o) return;
  const one = x.box.clone(), b = new THREE.Box3(); x.box.makeEmpty(); for (let k = 0; k < o.count; k++) x.box.union(b.copy(one).applyMatrix4(N.fromArray(o.m, k * 16)));
}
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
export function fit(l: THREE.DirectionalLight | THREE.PointLight | THREE.SpotLight, casters: THREE.Sphere, eye: Eye, /** There is a land, far wider than any stage. */ wide = false): void {
  const s = l.shadow, own = l.userData.shadow as Partial<Lamps> | undefined, size = (l as THREE.PointLight).isPointLight ? 1024 : own?.fine ? 4096 : 2048;
  if (s.mapSize.x !== size) { s.mapSize.set(size, size); s.map?.dispose(); s.map = null; s.needsUpdate = true; }
  // As three.js makes it, but for the colours, which nobody reads: a quarter of the bytes, and 48 MB less for a fine shadow.
  if (!s.map && !(l as THREE.PointLight).isPointLight) {
    const deep = new THREE.DepthTexture(size, size, THREE.UnsignedIntType); deep.format = THREE.DepthFormat; deep.compareFunction = THREE.LessEqualCompare; deep.minFilter = deep.magFilter = THREE.LinearFilter;
    s.map = new THREE.WebGLRenderTarget(size, size, { format: THREE.RedFormat, depthTexture: deep }); s.needsUpdate = true;
  }
  s.radius = own?.blur === undefined ? 3 : own.blur * 10;
  if (!(l as THREE.DirectionalLight).isDirectionalLight) {
    const far = (l as THREE.PointLight).distance || 1e4, c = s.camera as THREE.PerspectiveCamera;
    c.near = Math.max(1, far / 1000); c.far = far; c.updateProjectionMatrix(); s.bias = -0.0008; s.normalBias = far / size * 0.6;
    return;
  }
  const c = s.camera as THREE.OrthographicCamera, away = eye.at.distanceTo(eye.to), near = own?.area || away * 1.6, whole = casters.radius <= near, r0 = Math.max(1, whole ? casters.radius : near), r = 2 ** (Math.ceil(Math.log2(r0) * 4) / 4), t = (l as THREE.DirectionalLight).target.position;
  const way = V.copy(l.userData.way as THREE.Vector3 | undefined ?? W.subVectors(l.position, t)).normalize(), mid = W.copy(whole ? casters.center : own?.area ? own.lamps?.[0]?.to ?? eye.to : eye.to), pixel = 2 * r / size;
  // The light goes from one pixel of its picture to the next, never between.
  M.lookAt(way, new THREE.Vector3(), new THREE.Vector3(0, 1, 0)); const back = M.clone().invert(); mid.applyMatrix4(back); mid.x = Math.round(mid.x / pixel) * pixel; mid.y = Math.round(mid.y / pixel) * pixel; mid.applyMatrix4(M);
  const reach = casters.radius + casters.center.distanceTo(mid) + r;
  Object.assign(c, { left: -r, right: r, top: r, bottom: -r, near: 0, far: reach * 2 }); c.updateProjectionMatrix();
  // Only its direction counts for the light itself.
  l.position.copy(mid).addScaledVector(way, reach); t.copy(mid);
  // A share of the whole depth: over kilometres of land it would push the shadow of a house meters away from it.
  s.bias = wide ? -Math.min(0.0002, 4 * pixel / reach) : -0.0002; s.normalBias = pixel * 1.6;
}
/** What this camera shows of its whole picture: beside the middle (`shift`, as a lens that is pushed aside: nothing turns, and what is flat stays flat), or a part of it, larger. */
export function offAxis(c: THREE.PerspectiveCamera | THREE.OrthographicCamera, w: number, h: number, shift: Eye['shift'] | null, part?: { x: number; y: number; scale: number }): void {
  const x = shift?.x ?? 0, y = shift?.y ?? 0, k = part ? 1 / part.scale : 1;
  if (part || x || y) c.setViewOffset(w, h, w / 2 + (part?.x ?? 0) * h / 1000 - w * k / 2 + x * w, h / 2 + (part?.y ?? 0) * h / 1000 - h * k / 2 - y * h, w * k, h * k); else c.clearViewOffset();
}
/** For the shadows: an eye that looks at what the middle of the picture shows. */
export function middleOf(eye: Eye, aspect: number): Eye {
  const { x, y } = eye.shift; if (!x && !y) return eye;
  const way = new THREE.Vector3().subVectors(eye.to, eye.at), high = 2 * way.length() * Math.tan(THREE.MathUtils.degToRad(eye.angle / 2)), { right, up } = sides(eye);
  return { ...eye, to: eye.to.clone().addScaledVector(right, x * high * aspect).addScaledVector(up, y * high) };
}
/** To the right and up in the picture of this eye. */
export function sides(eye: Eye): { right: THREE.Vector3; up: THREE.Vector3 } {
  const c = new THREE.PerspectiveCamera(); point(c, eye); return { right: new THREE.Vector3().setFromMatrixColumn(c.matrixWorld, 0), up: new THREE.Vector3().setFromMatrixColumn(c.matrixWorld, 1) };
}
export function point(c: THREE.Camera, eye: Eye): void {
  c.position.copy(eye.at); c.up.set(0, 1, 0); if (Math.abs(eye.at.x - eye.to.x) + Math.abs(eye.at.z - eye.to.z) < 1e-6) c.up.set(0, 0, eye.at.y > eye.to.y ? -1 : 1); c.lookAt(eye.to); if (eye.roll) c.rotateZ(THREE.MathUtils.degToRad(eye.roll));
  c.updateMatrixWorld();
}
export const inPicture = (at: Point, width: number, height: number): THREE.Vector2 => new THREE.Vector2(at.x / 500 * height / width, -at.y / 500);
export type { Finger, Surface };
