// All that authors draw for screens, lights and previews (draw.md): every Renderer, shader and filter, and the nodes *ThreeJS*. One graphics card context, each picture drawn once.
// ix-draw knows the nodes and the order. Here is what runs the code of a *ThreeJS* (loaded, watched and thrown away as on the table, host.ts), and what brings the finished pictures onto the canvas.
import * as THREE from 'three';
import { SHADER, SHADER_MATERIAL, THREE_CODE } from '@artlux/ix-contracts';
import type { Id, Ms, Picture, Point, Problem, PuckPose, RunId, Value } from '@artlux/ix-contracts';
import { createDrawer, Finish, noCard, PLAIN } from '@artlux/ix-draw';
import type { Ctx, Drawer, DrawTimes, Finger, Key, Maker, Texture, View } from '@artlux/ix-draw/api';
import type { SceneFiles } from './assets.ts';
import type { TableSize } from './camera.ts';
import { tidy } from './code.ts';
import type { CodeText } from './code.ts';
import { endsOf, valuesFor } from './file.ts';
import { SceneHost } from './host.ts';
import type { Busy, Glow, Live, Loaded, Met, SceneEvent, SceneGave, SceneLayer, SceneProblem } from './host.ts';
import { freeCopies, Lender, type Copies } from './lend.ts';
import { plan, type LayerIn } from './life.ts';
import { layerKey } from './mix.ts';
import { Orbit } from './orbit.ts';
import type { LiveSaid } from './pictures.ts';
import { Fingers } from './touch.ts';

/** What the page is told of one node. */
export interface Told { run: RunId; node: Id; use: string; in: Record<string, Value>; set: Record<string, Value>; since: Ms; /** Of a *ThreeJS*: the name of its code (`codeKey`) and its size; its `in` holds only what the code reads, its `set` nothing. */ code?: { file: string; width: number; height: number }; /** Its run has ended, and somebody still shows it. */ ended?: true }
export interface StudioIn {
  t: Ms; seed: number; table: TableSize; pucks: PuckPose[];
  /** Pictures that somebody sees; `<key>#view` as the author turned it. */ see: string[];
  /** Nobody sees them, but something reads what their code says. */ run: Key[];
  /** Things on a wire, drawn alone. */ look?: { id: string; ref: Value; size: number }[];
}
export interface StudioOut {
  pictures: Map<string, Texture>; events: SceneEvent[]; gave: SceneGave[]; problems: SceneProblem[];
  /** Names of code, and nodes, that are not ready. */ waiting: string[];
  /** Films on their exact image, pictures opened. */ still: boolean;
  measure: ReturnType<Drawer['stats']> & { /** The whole image on the processor. */ image: number; programs: number; /** Only while somebody asks (`probe`). */ times?: DrawTimes };
}
/** A picture on the canvas, from its top left corner, in pixels. */
export interface Place { from: Texture; x: number; y: number; width: number; height: number }

const splitKey = (key: Key): { run: RunId; node: Id } => { const i = key.indexOf('/'); return { run: Number(key.slice(0, i)), node: key.slice(i + 1) }; };
/** Only these can keep the page for ever, beside code, which says it itself: to say it of a thousand boxes in each image would cost more than to draw them. */
const ENDLESS = new Set([SHADER, SHADER_MATERIAL]);
/** What belongs to the code of one node, beside its group. */
interface Own { scene: THREE.Scene; camera: THREE.Camera; lamp: THREE.Group }
interface Node { key: Key; /** Stable: what is in it may be made again. */ holder: THREE.Group; at: number; /** What is wrong with it, since its last update. */ said: SceneProblem[]; /** Pictures for its code, by the name of the input. */ copies: Copies; fingers: Fingers<Held> }
/** What a finger in the picture of a code has. `deep`: the plane it moves on, as far away as what it came down on. */
interface Held { live: Live; hit: Met | null; deep: THREE.Plane; /** Only to tap, or for the camera too. */ orbits: boolean }
/** From units, 1000 to the height and from the middle, to the pixels of a sheet. */
const pixels = ({ width, height }: { width: number; height: number }) => (p: Point) => ({ x: width / 2 + p.x * height / 1000, y: height / 2 + p.y * height / 1000 });
const READY = 'its own light', AT_ONCE_MS = 12;
const WHOLE = ['background', 'environment', 'fog', 'backgroundBlurriness', 'backgroundIntensity', 'environmentIntensity'] as const;

export class Studio extends SceneHost {
  readonly drawer: Drawer;
  private readonly own = new Map<Live, Own>();
  private readonly nodes = new Map<Key, Node>();
  /** The nodes that may never end. */
  private readonly endless = new Set<Key>();
  private readonly codes = new Map<Key, LayerIn>();
  /** The image that is made now. */
  private now: StudioIn = { t: 0, seed: 1, table: this.table, pucks: [], see: [], run: [] };
  private turn = 0;
  private before: Ms | null = null;
  /** Its code runs, and nothing is drawn. */
  private dry = false;
  /** Something arrives by itself (an image, a code): then the same moment is drawn again. */
  private calm = false;
  private readonly lender: Lender;
  private render: (scene: THREE.Scene, camera: THREE.Camera, glow: Glow | null) => void = () => {};
  private finish: Finish | null = null;

  constructor(canvas: HTMLCanvasElement, files: SceneFiles, o: { strict?: boolean; /** The name of a code, or `<run>/<node>`. */ busy?: Busy; /** The 3D may be drawn smaller where the card is too slow. */ fit?: true } = {}) {
    super(canvas, files, { ...o, clear: true });
    this.lender = new Lender(this.pictures);
    const maker: Maker<Node> = {
      use: THREE_CODE, moves: true,
      make: ctx => { const n: Node = { key: ctx.key, holder: new THREE.Group(), at: 0, said: [], copies: new Map(), fingers: new Fingers() }; this.nodes.set(ctx.key, n); return n; },
      update: (ctx, n) => this.step(ctx, n),
      gives: n => n.holder,
      draw: (ctx, n, _, into) => this.shoot(ctx, n, into),
      tap: (ctx, n, _, at, kind, finger) => this.finger(ctx, n, at, kind, finger),
      free: n => { freeCopies(n.copies); n.holder.removeFromParent(); n.holder.clear(); if (this.nodes.get(n.key) === n) this.nodes.delete(n.key); },
    };
    this.drawer = createDrawer({ renderer: this.renderer, makers: [maker], ownCanvas: true, ...(o.fit ? { fit: true } : noCard(this.renderer) && { cost: () => 0 }), leaf: (p, _, say) => this.pictures.single(p, say ?? (() => {}), true), read: f => files.read(f), busy: key => { if (this.endless.has(key)) this.runsNow(key); } });
  }

  // ── What there is ──
  /** The nodes that are needed, only what is new or changed. */
  told(changed: readonly Told[], gone: readonly Key[]): void {
    for (const k of gone) { this.codes.delete(k); this.endless.delete(k); }
    this.drawer.tell(changed.map(({ code, ended, ...d }) => {
      const key = layerKey(d.run, d.node);
      if (ENDLESS.has(d.use)) this.endless.add(key);
      if (d.use !== THREE_CODE) return d;
      this.codes.set(key, { run: d.run, node: d.node, file: code?.file ?? null, since: d.since, inputs: d.in, ...(ended && { ended: true }) });
      // The names of its inputs are the author's own: "Enabled" or "Width" would mean something there.
      return { ...d, in: {}, set: { Width: code?.width ?? 1, Height: code?.height ?? 1 } };
    }), [...gone]);
  }
  /** The code of all nodes. That of the table is made only when somebody shows it here. True: a text was exchanged. */
  codesAre(all: ReadonlyMap<string, CodeText>): { other: boolean; files: string[] } { return { other: this.write(all), files: [...all].filter(([k, c]) => c.space !== 'Table' || this.slots.has(k)).map(([k]) => k) }; }
  override changed(names: readonly string[]): void { super.changed(names); this.drawer.changed([...names]); this.calm = false; }
  /** Which picture has the finger that lies over several of them. */
  private readonly pressed = new Map<number, { key: Key; at: Point }>();
  press(finger: number, kind: Finger, ways: { key: Key; at: Point }[]): void {
    const was = this.pressed.get(finger), now = was && ways.find(w => w.key === was.key);
    if (kind === 'down') { if (was) this.tap(was.key, was.at, 'cancel', finger); this.pressed.delete(finger); const w = ways.find(w => this.tap(w.key, w.at, 'down', finger)); if (w) this.pressed.set(finger, w); return; }
    if (!was) return;
    if (now) was.at = now.at;
    // Not shown there any more: a finger that is lifted then has pressed nothing.
    if (kind === 'move') { if (now) this.tap(was.key, was.at, 'move', finger); } else { this.pressed.delete(finger); this.tap(was.key, was.at, now ? kind : 'cancel', finger); }
  }
  tap(key: Key, at: Point, kind: Finger, finger: number): boolean { this.calm = false; return this.drawer.tap(key, at, kind, finger); }

  // ── The code of a node ──
  protected override begin(l: LayerIn & { file: string }, from: Loaded, visitSeed: number): Live {
    const live = super.begin(l, from, visitSeed), { space, width, height } = from.text!, scene = new THREE.Scene();
    // Here a THREE.Scene of the author is one, and not only a group.
    for (const x of live.said) if (x.startsWith('Its group is a THREE.Scene')) live.said.delete(x);
    live.weight = 1; live.open = true;
    let camera: THREE.Camera;
    if (space === '2D') { camera = new THREE.OrthographicCamera(-width / 2, width / 2, height / 2, -height / 2, 0, 20_000); camera.position.z = 10_000; } else { camera = new THREE.PerspectiveCamera(45, width / height, 0.05, 2000); camera.position.z = 5; }
    const lamp = new THREE.Group(), sun = new THREE.DirectionalLight(0xffffff, 2.5);
    sun.position.set(2, 4, 3); lamp.add(sun, new THREE.HemisphereLight(0xffffff, 0x8090a0, 1.5));
    // Of the table: the real one hangs where the wires say. The one nobody sees stays here, to make its shaders.
    if (space === 'Table' && !live.spare) live.frame.removeFromParent(); else scene.add(live.frame, lamp);
    this.own.set(live, { scene, camera, lamp });
    return live;
  }
  protected override end(l: Live): void { super.end(l); this.own.delete(l); }

  /** The camera of the author, or ours. And our light, as long as there is none. */
  private ready(l: Live, say: boolean): { own: Own; camera: THREE.Camera } {
    const own = this.own.get(l)!, theirs = (l.layer as SceneLayer).camera ?? null, good = (theirs as THREE.Camera | null)?.isCamera === true;
    if (theirs && !good && say) this.warn(l, '"camera" of layer() is not a camera: THREE.PerspectiveCamera or THREE.OrthographicCamera.');
    // Many write `const scene = new THREE.Scene()` and give that as the group: here its background and its fog are used.
    const g = l.group as THREE.Scene;
    if (g.isScene) for (const k of WHOLE) (own.scene as unknown as Record<string, unknown>)[k] = g[k];
    own.lamp.visible = l.from.text!.space !== '2D' && !own.scene.environment && this.lightsOf(l).length === 0;
    return { own, camera: good ? theirs! : own.camera };
  }
  private warn(l: LayerIn, text: string, level: Problem['level'] = 'warning'): void {
    const p: SceneProblem = { level, ...tidy(l.file!, text), node: l.node, run: l.run, file: l.file! }, said = this.nodes.get(layerKey(l.run, l.node))?.said;
    if (said && !said.some(x => x.text === p.text)) said.push(p);
  }
  private made(key: Key): Live | null {
    const l = this.codes.get(key);
    if (!l?.file) return null;
    const file = l.file, slot = this.want(file), live = this.live.get(key);
    if (live) return live;
    if (slot.now && this.hot(slot.now)) try { const x = this.begin({ ...l, file }, slot.now, this.now.seed); this.live.set(key, x); return x; } catch (e) { this.warn(l, `layer: ${this.brief(e, file)}`, 'error'); }
    return null;
  }
  /** Once in each image, when somebody needs it. */
  private step(ctx: Ctx, n: Node): void {
    if (n.at === this.turn) return;
    n.at = this.turn; n.said = [];
    const l = this.made(n.key), thing = l?.from.text!.space === 'Table' ? l.frame : null;
    // Another text, another layer: who holds the group does not notice.
    if (n.holder.children[0] !== (thing ?? undefined)) { n.holder.clear(); if (thing) n.holder.add(thing); }
    if (!l) return;
    l.inputs = this.codes.get(n.key)!.inputs;
    const v = valuesFor(l.from.about, l.inputs);
    for (const text of [...l.from.wrong, ...v.wrong]) this.warn(l, text);
    for (const i of l.from.about.inputs) if (i.kind === 'picture') {
      const p = (v.inputs[i.name] ?? null) as Picture | null;
      v.inputs[i.name] = (p && this.lender.give(ctx, n.copies, i.name, p)) as unknown as Value;
    }
    if (l.layer.camera instanceof Orbit) l.layer.camera.step(this.now.t, l.dt0 === null ? 0 : Math.max(0, this.now.t - l.dt0));
    this.update(l, this.now, v.inputs);
    // Another one draws it: what cannot be drawn is taken out before.
    if (thing) { this.look(l); thing.visible = this.shown(l); }
  }
  private shoot(ctx: Ctx, n: Node, into: THREE.WebGLRenderTarget): void {
    const l = this.live.get(n.key);
    // Its old picture stays, and it is asked again as soon as somebody looks.
    if (this.dry) { ctx.wait(); return; }
    const wipe = () => { this.renderer.setRenderTarget(into); this.renderer.setClearColor(0x000000, 0); this.renderer.clear(); this.renderer.setRenderTarget(null); };
    if (!l || l.from.text!.space === 'Table') { wipe(); return; }
    this.render = (scene, camera, glow) => { const c = this.eye(ctx, l, camera, into); if (glow) this.shine(ctx, scene, c, glow, into); else ctx.render(scene, c, into); };
    try { this.during(l.file, () => this.paint([l])); } catch (e) { this.mend(); this.warn(l, `This image could not be drawn: ${e instanceof Error ? e.message : String(e)}`, 'error'); }
    if (!this.shown(l)) wipe();
  }
  protected override once(list: Live[]): void {
    const l = list[0]!;
    if (!this.shown(l)) return;
    const { own, camera } = this.ready(l, true);
    this.render(own.scene, camera, this.glowOf(l, true));
  }
  private eye(ctx: Ctx, l: Live, camera: THREE.Camera, size: { width: number; height: number }): THREE.Camera { return l.from.text!.space === '3D' && ctx.view?.camera ? this.author(ctx.view, size) : camera; }
  /** Null: none is wanted, and the picture goes the short way. */
  private glowOf(l: Live, say: boolean): Required<Glow> | null {
    const g = (l.layer as SceneLayer).glow; if (g === undefined || g === null || l.from.text!.space === 'Table') return null;
    const { strength = 0.5, from = PLAIN.from } = typeof g === 'object' ? g : { strength: g };
    if (!Number.isFinite(strength) || !Number.isFinite(from)) { if (say) this.warn(l, '"glow" of layer() is a number from 0 to 1, or { strength: 0.5, from: 0.8 }.'); return null; }
    return strength > 0 ? { strength: Math.min(1, strength), from: Math.max(0, from) } : null;
  }
  /** As the Renderer does it: drawn in light, where more than white is possible, and coded for the screen at the end. */
  private shine(ctx: Ctx, scene: THREE.Scene, camera: THREE.Camera, g: Glow, into: THREE.WebGLRenderTarget): void {
    const r = this.renderer, finish = this.finish ??= new Finish(), room = finish.room(into.width, into.height, false), was = r.getRenderTarget();
    r.setRenderTarget(room); r.setClearColor(0x000000, 0);
    try { r.render(scene, camera); } finally { r.setRenderTarget(was); }
    // Three times that of the node Effects: its scene is lit and brighter than white, the plain colours of a small code are not.
    finish.run(ctx, room, { ...PLAIN, bloom: g.strength! * 3, from: g.from! }, camera as THREE.PerspectiveCamera, 1, into);
  }

  // ── Fingers in the picture of a code ──
  /** `at`: in units, from its middle, y down. */
  private finger(ctx: Ctx, n: Node, at: Point, kind: Finger, id: number): boolean {
    const l = this.live.get(n.key), text = l?.from.text;
    if (!l || !text || text.space === 'Table') return false;
    const { width, height } = text, px = pixels(text), camera = this.eye(ctx, l, this.ready(l, false).camera, text);
    const aim = (p: Point) => { const { x, y } = px(p); camera.updateMatrixWorld(); this.ray.setFromCamera(new THREE.Vector2(x / width * 2 - 1, 1 - y / height * 2), camera); };
    const find = (p: Point): Held | null => {
      aim(p);
      const { tap, finger } = l.layer, hit = tap || finger ? this.meets(l.group, false)?.hit ?? null : null, orbit = l.layer.camera instanceof Orbit && camera === l.layer.camera;
      // What nobody wants goes on to what lies under this picture.
      if (!finger && !orbit && !(tap && hit)) return null;
      return { live: l, hit, deep: new THREE.Plane().setFromNormalAndCoplanarPoint(camera.getWorldDirection(new THREE.Vector3()), hit?.point ?? (orbit ? l.layer.camera as Orbit : { target: new THREE.Vector3() }).target), orbits: orbit && !(finger && hit) };
    };
    const all = n.fingers.event({ kind: 'finger', phase: kind, id, at } as never, ctx.now.t, find, ctx.hand);
    for (const a of all) {
      const { live, hit, deep, orbits } = a.on;
      if (orbits && a.kind !== 'tap') (live.layer.camera as Orbit).press(a.kind, id, a.at);
      if (a.kind === 'tap' ? !live.layer.tap : !live.layer.finger) continue;
      aim(a.at);
      this.gives(live, a.kind, id, { ...px(a.at), point: this.ray.ray.intersectPlane(deep, new THREE.Vector3()) ?? new THREE.Vector3() }, a.kind === 'down' || a.kind === 'tap' ? hit : a.kind === 'cancel' ? null : this.meets(live.group, false)?.hit ?? null, () => aim(a.at));
    }
    return kind !== 'down' || all.some(a => a.kind === 'down');
  }
  protected override letGo(l: Live): void {
    super.letGo(l);
    for (const a of this.nodes.get(layerKey(l.run, l.node))?.fingers.drop(h => h.live === l) ?? []) this.gives(l, 'cancel', a.id, { ...pixels(l.from.text!)(a.at), point: new THREE.Vector3() }, null, () => {});
  }
  /** From where the author looks in the window. */
  private author(v: View, { width, height }: { width: number; height: number }): THREE.Camera {
    const c = new THREE.PerspectiveCamera(v.angle ?? 45, width / height, 0.01, 10_000);
    new THREE.Matrix4().fromArray(v.camera!.m).decompose(c.position, c.quaternion, c.scale);
    return c;
  }

  // ── Before anybody sees it: with a light of its own there is nothing to agree on, so each file is made ready alone ──
  protected override hot(f: Loaded): boolean { return f.cold || f.ready.has(READY); }
  protected override async heat(): Promise<void> {
    const rest = () => new Promise(q => setTimeout(q, 0));
    for (;;) {
      const f = this.coming().find(x => !x.gone && !this.hot(x));
      for (const s of this.slots.values()) if (s.next && this.hot(s.next)) { const old = s.now; s.now = s.next; s.next = null; if (old) this.unload(old); }
      if (!f || this.lost) return;
      try {
        const s = f.spare ??= this.begin({ run: -1, node: 'spare', file: f.file, since: this.recent.t, inputs: {} }, f, this.recent.seed), first = valuesFor(f.about, {}).inputs;
        let began = performance.now();
        for (const e of [{}, ...endsOf(f.about), ...this.sampled(f.about), {}]) {
          this.update(s, { t: this.recent.t, pucks: this.recent.pucks, table: this.table }, { ...first, ...e });
          s.looked = false; this.look(s);
          if (s.broken) { s.broken = null; continue; }
          const { own, camera } = this.ready(s, false), glow = this.glowOf(s, false), was = this.renderer.getRenderTarget();
          // Another kind of picture, another shader.
          if (glow) this.renderer.setRenderTarget((this.finish ??= new Finish()).room(f.text!.width, f.text!.height, false));
          // The driver makes the shaders beside us; one that is refused is said when it is drawn.
          const made = this.renderer.compileAsync(own.scene, camera).catch(() => {});
          if (glow) this.renderer.setRenderTarget(was);
          await Promise.race([made, new Promise(q => setTimeout(q, 3000))]);
          if (f.gone || this.lost) break;
          if (performance.now() - began > AT_ONCE_MS) { await rest(); began = performance.now(); }
        }
        this.caught.clear();
      } catch { f.cold = true; /* The real one will say what is wrong, with its node. */ }
      f.ready.add(READY);
    }
  }

  // ── One image ──
  image(i: StudioIn): StudioOut {
    this.drawing = true;
    try { return this.all(i); } finally { this.drawing = false; this.runs = ''; }
  }
  private all(i: StudioIn): StudioOut {
    const began = performance.now(), now = { t: i.t, dt: this.before === null ? 0 : Math.max(0, i.t - this.before), seed: i.seed };
    this.now = i; this.turn++; this.before = i.t;
    if (i.table.width !== this.table.width || i.table.height !== this.table.height) { this.table = { ...i.table }; for (const [f, s] of this.slots) if ((s.next ?? s.now)?.text?.space === 'Table') void this.reload(f); }
    this.recent = { t: i.t, seed: i.seed, pucks: i.pucks };
    this.last = [...this.codes.values()];
    for (const l of this.live.values()) if (this.codes.get(layerKey(l.run, l.node))?.ended) l.ended = true;
    for (const gone of plan([...this.live.values()], this.last, new Set()).remove) { const l = this.live.get(layerKey(gone.run, gone.node))!; this.events = this.events.filter(e => e.of !== l); this.remove(l); }

    this.pictures.begin();
    const pictures = new Map<string, Texture>(), problems: SceneProblem[] = [], waiting = new Set<string>();
    // A code that was not there yet is there now, or was exchanged.
    if ([...this.nodes.keys()].some(k => !this.live.has(k) && this.codes.get(k)?.file)) this.calm = false;
    if (!this.calm) this.drawer.changed([]);
    const rest = i.run.filter(k => !i.see.includes(k));
    if (this.lost) { this.finish?.dispose(); this.finish = null; problems.push({ level: 'error', text: 'The graphics card was lost.' }); }
    else {
      for (const [k, t] of this.drawer.pictures(i.see, now)) pictures.set(k, t);
      for (const x of i.look ?? []) { const t = this.drawer.look(x.ref, x.size, now); if (t) pictures.set(x.id, t); }
      this.dry = true;
      try { if (rest.length) this.drawer.pictures(rest.filter(k => this.nodes.get(k)?.at !== this.turn), now); } finally { this.dry = false; }
    }
    // Also when the same moment is drawn again, and nothing had to be done for it.
    const list = [...this.live.values()].filter(l => this.nodes.has(layerKey(l.run, l.node)));
    for (const [key, n] of this.nodes) {
      const l = this.codes.get(key), s = l?.file ? this.slots.get(l.file) : undefined;
      problems.push(...n.said);
      if (s?.wrong && !l!.ended) problems.push({ level: 'error', ...tidy(l!.file!, s.wrong), node: l!.node, run: l!.run, file: l!.file! });
      if (s?.coming) { waiting.add(l!.file!); if (!this.live.has(key)) waiting.add(key); }
    }
    for (const l of list) this.speak(l, problems);
    for (const text of this.loose) problems.push({ level: 'warning', text });
    const events = this.events.filter(e => !e.of.ended).map(e => e.event), gave = this.giving(list), said = this.drawer.said(), outs = new Map<Key, SceneGave>();
    this.events = [];
    for (const { key, text, line } of said.problems) problems.push({ level: 'error', text, ...splitKey(key), ...(line !== undefined && { line }) });
    for (const { key, pin, value } of said.outs) { let g = outs.get(key); if (!g) outs.set(key, g = { ...splitKey(key), values: {} }); g.values[pin] = value; }
    for (const { key, pin, data } of said.events) events.push({ ...splitKey(key), pin, ...(data !== undefined && { data }) });
    for (const k of this.drawer.waiting()) if (!rest.includes(k)) waiting.add(k);
    const still = this.pictures.screens.every(s => s.still) && !this.pictures.opening && list.every(l => l.films.every(f => f.still));
    this.calm = still && !waiting.size;
    this.finish?.end();
    return { pictures, events, gave: [...gave, ...outs.values()], problems, waiting: [...waiting], still, measure: { ...this.drawer.stats(), image: performance.now() - began, programs: this.renderer.info.programs?.length ?? 0, ...(this.drawer.times() && { times: this.drawer.times()! }) } };
  }
  /** A live picture has arrived. */
  heard(m: LiveSaid): void { this.pictures.hear(m); this.calm = false; }

  /** The finished pictures on the canvas, each in its place; what is between them is empty. */
  show(width: number, height: number, places: readonly Place[]): void {
    const r = this.renderer, c = this.canvas;
    if (c.width !== width || c.height !== height) this.resize(width, height);
    r.setRenderTarget(null); r.setScissorTest(false); r.setViewport(0, 0, width, height); r.setClearColor(0x000000, 0); r.clear();
    for (const p of places) this.drawer.show(p.from, p.x, p.y, p.width, p.height);
  }
  override dispose(): void { this.finish?.dispose(); this.drawer.dispose(); this.lender.dispose(); super.dispose(); }
}
