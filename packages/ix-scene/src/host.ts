// The one three.js scene of the table (scene-host.md): a background, a layer for each block, one render per image.
// It is told everything for each image and remembers nothing that counts, so it can be thrown away and made again at any moment.
import * as THREE from 'three';
import type { Id, Ms, Picture, Point, Problem, PuckPose, RunId, TableEvent, Value } from '@artlux/ix-contracts';
import { Assets, mark, release, type Mark, type SceneFiles } from './assets.ts';
import { goodView, look, toScene, whole, type TableSize, type View } from './camera.ts';
import { count, filledIn, noteTextures, onCard, openRenders, stillOnCard, watch, type Span } from './card.ts';
import { Fader, type Share } from './fade.ts';
import type { Screen } from './film.ts';
import { endsOf, lacks, plain, readAbout, strict, valuesFor, whereIn, type SceneAbout } from './file.ts';
import { cannotDraw, doubts, drawn, nameOf, tame, whereNow, type Drawn } from './inspect.ts';
import { isGlass, Kiln, NO_GOAL, type Goal } from './kiln.ts';
import { chance, endings, FAULTS, Health, KEPT_BYTES, layerSeed, LeakWatch, plan, type LayerIn } from './life.ts';
import { byRun, layerKey, shares, weigh } from './mix.ts';
import { heightOf, placeOf, puckIn, readTransform, toLayer, viewFrom, type Place } from './place.ts';
import { Fingers, type Touched } from './touch.ts';

// ── What a scene file is given, and gives ──
export type Emit = (event: string, data?: Value) => void;
export interface Hit { /** The thing with `userData.touch = true`. */ object: THREE.Object3D; /** Which one, in an InstancedMesh. */ instance?: number; /** Where the finger meets it, in the space of the layer. */ point: THREE.Vector3 }
export interface LayerFinger { kind: 'down' | 'move' | 'up' | 'cancel'; id: number; /** On the ground of the layer: also right when the camera is zoomed, or the layer was moved by its "Transform". */ x: number; y: number; /** What is under the finger now, if it belongs to this layer. */ hit: Hit | null }
export interface LayerUpdate {
  /** The clock of the visit, and when this run started: `t - since` is the time since then. Milliseconds. */
  t: Ms; since: Ms;
  /** Since the last image of this layer; 0 for its first one. For decoration only. */
  dt: Ms;
  seed: number; weight: number; inputs: Record<string, any>;
  /** `at` and `angle` are in the space of the layer, as for fingers. */
  pucks: PuckPose[];
}
export interface SceneLayer {
  group: THREE.Object3D;
  update?(now: LayerUpdate): void;
  tap?(hit: Hit, emit: Emit): void;
  finger?(finger: LayerFinger, emit: Emit): void;
  view?: View | null;
  /** It appears and disappears by itself, from `weight`. */
  fades?: boolean;
  dispose?(): void;
}
export interface MadeScene { layer(start: { seed: number; random: () => number }): SceneLayer; dispose?(): void }
export type MakeScene = (given: { THREE: typeof THREE; assets: Assets; table: TableSize }) => Promise<MadeScene> | MadeScene;

// ── What the app gives for each image, and gets back ──
export interface SceneIn {
  t: Ms; seed: number; table: TableSize;
  /** The two inputs of the *Table* node. */
  background: Picture | null; scene: Picture | null;
  /** Every *Layer* node of every run that is alive, also those not seen now. After a reload, also what `SceneOut.ending` said last.
   * `inputs.Transform` is the pin that every *Layer* has: it moves the whole layer, and the scene file never sees it. */
  layers: LayerIn[];
  pucks: PuckPose[];
  /** The fingers that nobody else took (scene-contract.md §6). */
  touches: TableEvent[];
}
/** To send on as a hand: `{ kind: 'press', … }`. */
export interface SceneEvent { run: RunId; node: Id; pin: string; data?: Value }
export interface SceneProblem extends Problem { run?: RunId; file?: string }
export interface SceneMeasure {
  /** Processor, in ms: all updates, the render, and each layer by `<run>/<node>`. */
  update: number; render: number; layers: Record<string, number>;
  /** Graphics card, in ms, some images ago. Null: this browser does not say. */
  gpu: number | null;
  /** Films that are open, the farthest from its moment in ms, and whether all stand on the exact image. */
  films: { open: number; off: number; still: boolean };
  geometries: number; textures: number; programs: number; calls: number; triangles: number;
}
export interface SceneOut {
  events: SceneEvent[]; problems: SceneProblem[];
  /** Fingers that came down on a thing of a layer in this image. */
  touched: { id: number; run: RunId; node: Id }[];
  /** Files that are wanted and not ready, or whose films have no image yet. */
  waiting: string[];
  /**
   * Layers whose run has ended, still fading out, with their last inputs. Usually empty. The app saves it beside the visit, and
   * gives it back in `layers` after a reload: nothing else remembers what an ended block was told.
   */
  ending: LayerIn[];
  view: View; measure: SceneMeasure;
}

export const MAKE_MS = 20_000;
/** A layer waits this long for the first image of its films, then it shows without. */
const FILM_MS = 1500;

interface Loaded {
  file: string; about: SceneAbout; made: MadeScene; assets: Assets; wrong: string[];
  /** A layer nobody sees: with it the shaders are made ready (kiln.ts). */ spare: Live | null;
  /** For which lights, with glass or not, its shaders are ready. */ ready: Set<string>; /** Its layer() fails, so there is nothing to make ready. */ cold: boolean; /** Its pictures are on the card. */ sent: boolean; /** Given back. */ gone: boolean;
  /** What was made until make() was ready: it is shared by the layers. */ mark: Mark; /** While make() ran. */ span: Span;
  /** Its pictures, not yet on the card. */ textures: Set<THREE.Texture>;
  /** Shaders the card refuses. */ refused: Set<string>;
  /** What its layers left on the card, given back with the file. */ left: Set<{ dispose(): void }>;
}
interface Slot { now: Loaded | null; /** Saved again: the old one plays on until the shaders of this one are ready. */ next: Loaded | null; coming: Promise<void> | null; wrong: string | null; asked: number }
interface Live extends LayerIn {
  file: string; from: Loaded; layer: SceneLayer; /** As layer() gave it. What the author does to `layer.group` later changes nothing. */ group: THREE.Object3D; fader: Fader; health: Health; seed: number; dt0: Ms | null;
  /** Ours, around the author's group: the input "Transform" moves this one, so the author may move theirs. */
  frame: THREE.Group; place: Place | null;
  films: Screen[]; /** Its films are there: it may be seen. */ open: boolean; born: number;
  weight: number; background: boolean; fault: string | null; said: Set<string>; dead: boolean;
  /** It cannot be drawn. Tried again after so many images. */ broken: { text: string; wait: number } | null; looked: boolean;
  /** When its own code ran and made something. */ spans: Span[]; /** Looked at again when there are so many. */ check: number;
}
interface Target { live: Live; hit: Hit }
type Lamp = THREE.Light & { shadow?: THREE.LightShadow };
const lightKind = (x: Lamp): string | null => (x as THREE.AmbientLight).isAmbientLight ? null : `${x.type}${x.castShadow && x.shadow ? ' with a shadow' : ''}`;
const dot = (s: string): string => /[.?!]$/.test(s) ? s : `${s}.`;
const late = (ms: number) => new Promise<never>((_, no) => setTimeout(() => no(new Error(`It was not ready after ${ms / 1000} s.`)), ms));

/** Large things fill a card in a second: 60 of 10 MB. */
const FIRST_CHECK = 32;
const inMake = (o: THREE.Object3D): string => `${nameOf(o)} was made in make() and can stand in one block only. Copy it in layer(): assets.copy(…). Its shape and its material may stay shared.`;
/** Lights that give none, one for each place of the budget. */
function padsFor(budget: ReadonlyMap<string, number>): THREE.Light[] {
  const out: THREE.Light[] = [];
  for (const [kind, n] of budget) for (let k = 0; k < n; k++) {
    const type = kind.split(' ')[0]!, make = (THREE as unknown as Record<string, new (c: number, i: number) => Lamp>)[type];
    if (!make) continue;
    const x = new make(0, 0); // For all of them: a colour (black), then a number.
    x.intensity = 0; x.userData.kind = kind;
    // Its shadow map is drawn once, as small as can be: the shader needs one to look into.
    if (kind.endsWith('shadow')) { x.castShadow = true; x.shadow!.mapSize.set(16, 16); x.shadow!.autoUpdate = false; x.shadow!.needsUpdate = true; }
    out.push(x);
  }
  return out;
}

export class SceneHost {
  readonly canvas: HTMLCanvasElement;
  readonly renderer: THREE.WebGLRenderer;
  /** An author is at work: a name that does not exist is an error with its line, not `undefined`. */
  private readonly strict: boolean;
  private readonly busy: (file: string) => void;
  private readonly scene = new THREE.Scene();
  /** A long lens: little perspective, so things stand nearly under the finger, also at the edges of the table. */
  private readonly camera = new THREE.PerspectiveCamera(15);
  /** For a table whose background brings no light, or has no background yet. */
  private readonly lamp = new THREE.Group();
  /** Lights without light. Every shader is written for a number of lights: with these it stays the same, whatever the background does. */
  private readonly pads = new THREE.Group();
  /** For which lights the table is drawn now, and whether glass may stand on it. A file is shown only when its shaders are ready for this. */
  private active: Goal = NO_GOAL;
  private readonly kiln: Kiln;
  private warming: Promise<void> | null = null;
  /** make() that are running. */
  private readonly makes = new Set<Promise<unknown>>();
  /** For the layers nobody sees: what the last image was given. */
  private recent: { t: Ms; seed: number; pucks: PuckPose[] } = { t: 0, seed: 1, pucks: [] };
  /** Which layer each thing hangs in. */
  private readonly homes = new WeakMap<THREE.Object3D, Live>();
  private readonly files: SceneFiles;
  private readonly slots = new Map<string, Slot>();
  private readonly live = new Map<string, Live>();
  /** What the layers were given in the image before. */
  private last: LayerIn[] = [];
  private readonly fingers = new Fingers<Target>();
  private readonly leaks = new LeakWatch();
  private readonly ray = new THREE.Raycaster();
  private events: { of: Live; event: SceneEvent }[] = [];
  /** The groups in the scene, and whose they are. */
  private readonly owners = new Map<THREE.Object3D, Live>();
  private readonly open_: unknown[][];
  /** What three.js draws at this moment, and the layers that could not be drawn in this image. */
  private object: THREE.Object3D | null = null;
  private readonly caught = new Map<Live, string>();
  private readonly leaking = new Set<string>();
  private table: TableSize = { width: 1660, height: 934 };
  private view: View = whole(this.table);
  private lost = false;
  private readonly timer: { ext: { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null; q: WebGLQuery | null; ms: number | null } = { ext: null, q: null, ms: null };
  private readonly onLost = () => { this.lost = true; };
  private readonly onBack = () => {
    this.lost = false; this.clock(); this.leaks.clear();
    // Nothing is left on the card, so no file is ready: all are made again.
    for (const s of this.slots.values()) for (const f of [s.now, s.next]) if (f) this.unload(f);
    for (const s of this.slots.values()) s.now = s.next = null;
    void this.again();
  };

  constructor(canvas: HTMLCanvasElement, files: SceneFiles, o: { strict?: boolean; /** The code of this file is about to run, and nobody knows how long it takes. */ busy?: (file: string) => void } = {}) {
    watch();
    this.strict = o.strict === true; this.busy = o.busy ?? (() => {});
    this.canvas = canvas;
    this.files = files;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = true;
    this.renderer.setClearColor(0x000000, 1);
    // three.js would only write it in the console, where no author looks.
    this.renderer.debug.onShaderError = (gl, _, vertex, fragment) => {
      const why = [vertex, fragment].map(s => /ERROR: \d+:\d+: (.*)/.exec(gl.getShaderInfoLog(s as unknown as WebGLShader) ?? '')?.[1]).find(Boolean), text = `The graphics card refuses a shader${why ? `: ${why}` : ''}. What uses it is not drawn.`, l = this.object && this.owner(this.object);
      if (l) l.from.refused.add(`${text} It is on ${nameOf(this.object!)}.`); else console.error(text);
    };
    // A fault in one thing must not leave the render: three.js would stop the whole table, and stay half open.
    const r = this.renderer, direct = r.renderBufferDirect;
    r.renderBufferDirect = (camera, scene, shape, material, object, group) => {
      this.object = object;
      try { direct.call(r, camera, scene, shape, material, object, group); }
      catch (e) { const l = this.owner(object); if (!l) throw e; if (!this.caught.has(l)) this.caught.set(l, this.why(e, l, object)); }
      this.object = null;
    };
    this.open_ = openRenders(r);
    this.clock();
    const sun = new THREE.DirectionalLight(0xffffff, 2.5);
    sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0005;
    this.lamp.add(sun, sun.target, new THREE.HemisphereLight(0xffffff, 0x8090a0, 1.5));
    this.scene.add(this.lamp, this.pads);
    this.kiln = new Kiln(r);
    // After those of three.js, which come first on the same canvas and take the new card.
    canvas.addEventListener('webglcontextlost', this.onLost);
    canvas.addEventListener('webglcontextrestored', this.onBack);
    this.resize(canvas.width, canvas.height);
    this.lens();
  }
  /** The clock of the graphics card. A new card must be asked for it again. */
  private clock(): void { this.timer.ext = this.renderer.getContext().getExtension('EXT_disjoint_timer_query_webgl2'); this.timer.q = null; }
  /** In pixels of the canvas. */
  resize(width: number, height: number): void { this.renderer.setSize(width, height, false); }

  // ── Scene files ──
  /** All scene files of the project. Everything is loaded, and its shaders made, before the visit needs it: in small steps, so that the page goes on meanwhile; what is no longer in the list is given back. `table`: its size, known before the first image, so that nothing is made twice. */
  async load(files: readonly string[], table?: TableSize): Promise<void> {
    if (table && !this.slots.size) { this.table = { ...table }; this.view = whole(table); this.lens(); }
    for (const [f, s] of this.slots) if (!files.includes(f)) { this.slots.delete(f); s.asked++; for (const x of [s.now, s.next]) if (x) this.unload(x); }
    await Promise.all(files.map(f => this.want(f).coming));
  }
  /** The author saved this file. The old one plays on until the new one is ready, and stays if the new one is wrong. */
  async reload(file: string): Promise<void> { await this.open(file, this.slots.get(file) ?? this.want(file)); }
  private async again(): Promise<void> { await Promise.all([...this.slots.keys()].map(f => this.reload(f))); }
  private want(file: string): Slot {
    let s = this.slots.get(file);
    if (!s) { this.slots.set(file, s = { now: null, next: null, coming: null, wrong: null, asked: 0 }); void this.open(file, s); }
    return s;
  }
  private open(file: string, slot: Slot): Promise<void> {
    const turn = ++slot.asked, assets = new Assets(this.files, file), working = (async () => {
      const got: { made: MadeScene | null } = { made: null };
      // What comes too late is not used, but it has taken memory.
      const drop = () => { try { got.made?.dispose?.(); } catch { /* It is thrown away. */ } assets.dispose(); };
      try {
        const work = this.make(file, assets, got);
        this.makes.add(work);
        work.catch(() => {}).finally(() => this.makes.delete(work));
        const next = await Promise.race([work, late(MAKE_MS)]).catch(e => { void work.then(drop, drop); throw e; });
        if (turn !== slot.asked) { drop(); return; }
        slot.wrong = null;
        if (slot.next) this.unload(slot.next);
        if (slot.now) slot.next = next; else slot.now = next;
        while (!next.gone && !this.lost && !(slot.now === next && this.hot(next))) await this.warmAll();
      } catch (e) { if (turn === slot.asked) slot.wrong = await this.said(e, file, assets); assets.dispose(); }
      finally { if (turn === slot.asked) slot.coming = null; }
    })();
    slot.coming = working;
    return working;
  }
  private async make(file: string, assets: Assets, got: { made: MadeScene | null }): Promise<Loaded> {
    const from = mark(), noted = noteTextures();
    try {
    const { about, wrong } = readAbout(await assets.text('scene.json'));
    if (!about) throw new Error(wrong.join(' '));
    this.busy(file);
    const module = await import(/* @vite-ignore */ await assets.code()) as { default?: MakeScene };
    if (typeof module.default !== 'function') throw new Error('scene.js must begin with: export default function make({ THREE, assets, table }) { … }');
    const made = got.made = await module.default({ THREE, assets, table: this.tableFor(this.table) });
    if (typeof made?.layer !== 'function') throw new Error('make() must give back an object with a function layer().');
    if (!THREE.ColorManagement.enabled) { THREE.ColorManagement.enabled = true; wrong.push('scene.js changed THREE.ColorManagement, which belongs to all scenes: it was put back.'); }
    const to = mark();
    return { file, about, made, assets, wrong, spare: null, ready: new Set(), cold: false, sent: false, gone: false, mark: to, span: [from, to], textures: noted.textures, refused: new Set(), left: new Set() };
    } finally { noted.end(); }
  }
  private tableFor(t: TableSize): TableSize { return this.strict ? strict({ ...t }, lacks('table', ['width', 'height'])) : { ...t }; }
  /** The words of an error, and where. A mistake of writing has no trace: the page is asked to read the file once more, because only that gives the line. */
  private async said(e: unknown, file: string, assets?: Assets): Promise<string> {
    const text = e instanceof Error ? e.message : String(e);
    let at = whereIn((e as Error | null)?.stack, file);
    if (!at && e instanceof SyntaxError && assets) at = await this.line(assets).catch(() => '');
    return at ? `${text} (${at})` : text;
  }
  private async line(assets: Assets): Promise<string> {
    const src = await assets.code();
    return new Promise(res => {
      const s = document.createElement('script'), end = (at: string) => { removeEventListener('error', heard, true); s.remove(); res(at); };
      const heard = (e: ErrorEvent) => { if (!e.lineno || !(e.error instanceof SyntaxError)) return; e.preventDefault(); e.stopImmediatePropagation(); end(`${/\.js$/.test(e.filename) ? e.filename.split('/').slice(-2).join('/') : 'scene.js'}, line ${e.lineno}`); };
      addEventListener('error', heard, true);
      s.type = 'module'; s.src = src; s.onload = () => end(''); setTimeout(() => end(''), 1000);
      document.head.append(s);
    });
  }
  private unload(l: Loaded): void {
    if (l.gone) return;
    l.gone = true;
    for (const x of [...this.live.values()]) if (x.from === l) this.remove(x);
    this.leaking.delete(l.file); this.leaks.clear(l.file);
    // What the file made once for all its layers hangs on the spare one too.
    if (l.spare) { release(l.spare.group); this.end(l.spare); l.spare = null; }
    try { l.made.dispose?.(); } catch { /* It is thrown away. */ }
    l.assets.dispose();
    // What make() did not give back. (What another layer made in the same moment is not ours; it is only sent again if we are wrong.)
    const others = new Set(onCard([...this.owners.values()].flatMap(x => x.spans)));
    for (const x of [...onCard([l.span]).filter(x => !others.has(x)), ...l.left]) x.dispose();
    l.left.clear(); l.textures.clear();
  }
  /** The layer a thing belongs to. */
  private owner(o: THREE.Object3D): Live | null { let x: THREE.Object3D | null = o; while (x && !this.owners.has(x)) x = x.parent; return x ? this.owners.get(x)! : null; }
  private why(e: unknown, l: Live, o: THREE.Object3D): string { const known = drawn(o) ? doubts(o)[0] : undefined; return known?.text ?? `${nameOf(o)} cannot be drawn: ${this.brief(e, l.file)}`; }

  // ── Layers ──
  private begin(l: LayerIn & { file: string }, from: Loaded, visitSeed: number): Live {
    const seed = layerSeed(visitSeed, l.run, l.node), films: Screen[] = [], stop = () => { for (const f of films) f.close(); }, spans: Span[] = [];
    let layer: SceneLayer;
    try { layer = this.noting(spans, () => from.assets.lending(films, () => from.made.layer({ seed, random: chance(seed) }))); } catch (e) { stop(); throw e; }
    const wrong = typeof (layer as unknown as { then?: unknown } | undefined)?.then === 'function' ? 'layer() cannot be async: a block must not wait. Load everything in make().'
      : !(layer?.group as THREE.Object3D | undefined)?.isObject3D ? 'layer() must give back { group }, a THREE.Group with its things.'
      : layer.group.id <= from.mark.object ? 'layer() gives back a group that was made in make(). Each block needs its own: make the group in layer(), or copy it with assets.copy(group).'
      : [...this.owners.values()].some(x => x.group === layer.group) ? 'layer() gives back a group that another layer already has. Each block needs its own: make a new THREE.Group in layer(), each time.'
      : this.shared(layer.group, from);
    if (wrong) { stop(); throw new Error(wrong); }
    const frame = new THREE.Group(), live: Live = { ...l, from, layer, group: layer.group, fader: new Fader(), health: new Health(), films, open: false, born: performance.now(), seed, dt0: null, frame, place: null, weight: 0, background: false, fault: null, said: new Set(), dead: false, broken: null, looked: false, spans, check: FIRST_CHECK };
    frame.matrixAutoUpdate = false;
    frame.add(layer.group);
    const s = layer.group as THREE.Scene;
    if (s.isScene && (s.background || s.environment || s.fog)) live.said.add('Its group is a THREE.Scene: its background, environment and fog are not used, because all blocks stand in one scene. Take a THREE.Group, and lay a large flat thing under it for a colour.');
    this.owners.set(frame, live);
    this.scene.add(frame);
    return live;
  }
  /** A thing can hang in one group only: the second block would take it away from the first. */
  private shared(group: THREE.Object3D, from: Loaded): string | null {
    let bad: THREE.Object3D | null = null;
    group.traverse(o => { if (!bad && o.id <= from.mark.object) bad = o; });
    return bad ? inMake(bad) : null;
  }
  /** Runs code of the author, and remembers when, if it made something: so we know later whose things are on the card. */
  private noting<T>(spans: Span[], f: () => T): T {
    const a = mark();
    try { return f(); }
    finally { const b = mark(); if (b.geometry > a.geometry + 1 || b.texture > a.texture + 1 || b.material > a.material + 1) spans.push([a, b]); }
  }
  private run<T>(l: Live, f: () => T): T {
    try { return this.noting(l.spans, f); }
    finally {
      // Seldom, and each time after twice as many: to look at all of them in each image would cost more than what the author does.
      if (l.spans.length >= l.check) {
        const left = onCard(l.spans);
        if (left.length > 200 || count(left).bytes > KEPT_BYTES) l.said.add('It makes new shapes, textures or materials in each update(), and they stay on the graphics card. Make them once, in layer().');
        l.spans = stillOnCard(l.spans);
        l.check = Math.max(FIRST_CHECK, l.spans.length * 2);
      }
      this.stray(l);
    }
  }
  /** What is put outside the group would stay for ever. */
  private stray(l: Live): void {
    if (l.dead) return;
    const ours = (o: THREE.Object3D) => o === this.lamp || o === this.pads || this.owners.has(o);
    if (l.layer.group !== l.group) l.said.add('It exchanges its "group" after layer(). The first one is kept: change what is in it.');
    const lost = [...this.scene.children.filter(o => !ours(o)), ...l.frame.children].filter(o => o !== l.group);
    if (l.group.parent !== l.frame) l.frame.add(l.group);
    if (!lost.length) return;
    for (const o of lost) { o.removeFromParent(); release(o, l.from.mark); }
    l.said.add(`It puts ${nameOf(lost[0]!)} outside its group: that is not shown. Write group.add(…).`);
  }
  /** Every down has its cancel, also when a block ends under the finger. */
  private letGo(l: Live): void { for (const a of this.fingers.drop(t => t.live === l)) this.hand(a); }
  private remove(l: Live): void {
    this.letGo(l);
    this.live.delete(layerKey(l.run, l.node));
    this.end(l);
    if (this.lost) return;
    const left = onCard(l.spans);
    if (this.leaks.note(l.file, count(left))) this.leaking.add(l.file);
    // In a day a small thing becomes a full card. The first ones are kept: a file may make something late, for all its next layers.
    for (const x of left) if (this.leaking.has(l.file)) x.dispose(); else l.from.left.add(x);
  }
  private end(l: Live): void {
    l.dead = true;
    try { l.layer.dispose?.(); } catch { /* It is thrown away; the rest is given back below. */ }
    for (const f of l.films) f.close();
    l.fader.dispose();
    l.frame.removeFromParent(); this.owners.delete(l.frame);
    release(l.group, l.from.mark);
  }
  private emitter(l: Live): Emit {
    return (event, data) => {
      if (l.dead || l.ended) return; // Its run has ended: nobody waits for it any more.
      if (!l.from.about.events.includes(event)) { l.said.add(`It sends "${event}", which is not in the "events" of scene.json.`); return; }
      if (data !== undefined && !plain(data)) { l.said.add(`It sends something with "${event}" that cannot travel on a wire: use words, numbers, or lists of them.`); return; }
      this.events.push({ of: l, event: { run: l.run, node: l.node, pin: event, ...(data === undefined ? {} : { data: structuredClone(data) }) } });
    };
  }
  private guard(l: Live, what: string, f: () => void): void {
    try { this.run(l, f); } catch (e) { l.said.add(`${what}: ${this.brief(e, l.file)}`); }
  }
  private brief(e: unknown, file: string): string { const at = whereIn((e as Error | null)?.stack, file); return `${e instanceof Error ? e.message : String(e)}${at ? ` (${at})` : ''}`; }
  private update(l: Live, i: { t: Ms; pucks: PuckPose[]; table: TableSize }, inputs: Record<string, Value>): number {
    if (!l.health.tries) { l.health.skipped(); return 0; }
    const began = performance.now();
    try {
      const up = heightOf(i.table, this.camera.fov), pucks = i.pucks.flatMap(p => puckIn(p, toScene(p.at, this.view, i.table), l.place, this.view, up) ?? []);
      const now: LayerUpdate = { t: i.t, since: l.since, dt: l.dt0 === null ? 0 : Math.max(0, i.t - l.dt0), seed: l.seed, weight: l.weight, inputs, pucks };
      this.run(l, () => l.layer.update?.(this.strict ? this.watched(l, now) : now));
      l.health.good(); l.fault = null;
    } catch (e) { l.health.bad(); l.fault = `update: ${this.brief(e, l.file)}`; }
    l.dt0 = i.t;
    return performance.now() - began;
  }

  private watched(l: Live, now: LayerUpdate): LayerUpdate {
    const names = l.from.about.inputs.map(i => i.name), place = 'Its place is in "at": at.x and at.y.';
    return strict({ ...now,
      inputs: strict(now.inputs, k => k === 'Transform' ? 'inputs.Transform is not given: the app moves the whole layer by itself.' : `inputs.${k} is not in scene.json.${names.length ? lacks('', names)(k).replace(/^ has no "[^"]*"\./, '') : ' It has no inputs.'}`),
      pucks: now.pucks.map(p => strict({ ...p, at: strict({ ...p.at }, lacks('The "at" of a puck', ['x', 'y'], { z: 'The "at" of a puck has x and y. In the scene y goes down the table: position.set(at.x, height, at.y).' })) }, lacks('A puck', ['puck', 'at', 'angle', 'turned', 'state'], { x: `A puck has no "x". ${place}`, y: `A puck has no "y". ${place}`, position: `A puck has no "position". ${place}`, id: 'A puck has no "id". Its number is "puck": 1 or 2.' }))),
    }, lacks('What update() is given', Object.keys(now), { table: 'update() is not given the table: take it from make({ THREE, assets, table }).', puck: 'update() is given "pucks", a list: for (const puck of pucks) …', events: 'update() is not given events: only tap() and finger() can emit.', emit: 'update() cannot emit: only tap() and finger() can. What the scene shows must follow from its inputs.' }));
  }

  // ── Fingers ──
  private find(at: Point): Target | null {
    this.ray.setFromCamera(new THREE.Vector2(at.x / this.table.width * 2 - 1, 1 - at.y / this.table.height * 2), this.camera);
    const near = (list: Live[]): Target | null => {
      let best: Target | null = null, far = Infinity;
      for (const live of list) {
        const walk = (o: THREE.Object3D, marked: THREE.Object3D | null): void => {
          if (!o.visible) return; // three.js would find it all the same.
          const m = marked ?? (o.userData.touch === true ? o : null);
          const bones = o as THREE.Object3D & { isSkinnedMesh?: boolean; boundingSphere: unknown; boundingBox: unknown };
          if (m && bones.isSkinnedMesh) bones.boundingSphere = bones.boundingBox = null; // They have moved since the last tap.
          if (m) for (const h of this.ray.intersectObject(o, false)) if (h.distance < far) { far = h.distance; best = { live, hit: { object: m, point: h.point, ...(h.instanceId === undefined ? {} : { instance: h.instanceId }) } }; }
          for (const c of o.children) walk(c, m);
        };
        if (this.shown(live)) walk(live.group, null);
      }
      return best;
    };
    const all = [...this.live.values()].filter(l => l.weight >= 0.5 && !l.ended && l.open);
    return near(all.filter(l => !l.background)) ?? near(all.filter(l => l.background));
  }
  private hand(a: Touched<Target>): void {
    const { live } = a.on, emit = this.emitter(live), up = heightOf(this.table, this.camera.fov), ground = toScene(a.at, this.view, this.table), at = toLayer(ground, live.place, this.view, up) ?? ground;
    const near = (h: Hit): Hit => {
      const x = !live.place ? h : { ...h, point: h.point.clone().applyMatrix4(live.place.m.clone().invert()) };
      return this.strict ? strict(x, k => k === 'instance' ? 'hit.instance is only there for an InstancedMesh.' : lacks('hit', ['object', 'point', 'instance'], { name: 'hit has no "name": write hit.object.name.' })(k)) : x;
    }, hit = near(a.on.hit);
    if (a.kind === 'tap') { this.guard(live, 'tap', () => live.layer.tap?.(hit, emit)); return; }
    const kind = a.kind;
    if (!live.layer.finger) return;
    const now = kind === 'down' ? a.on : kind === 'cancel' ? null : this.find(a.at);
    this.guard(live, 'finger', () => live.layer.finger!({ kind, id: a.id, ...at, hit: now?.live === live ? near(now.hit) : null }, emit));
  }

  // ── One image ──
  draw(i: SceneIn): SceneOut {
    const problems: SceneProblem[] = [], touched: SceneOut['touched'] = [], began = performance.now(), bg = weigh(i.background), fg = weigh(i.scene);
    if (i.table.width !== this.table.width || i.table.height !== this.table.height) {
      this.table = { ...i.table }; this.view = whole(i.table); this.lens();
      if (this.slots.size) void this.again(); // `make` was told the size.
    }
    for (const text of [...bg.wrong, ...fg.wrong]) problems.push({ level: 'warning', text });

    // Who lives. A new version of a file makes its layers again, so it is one more reason to remove.
    const weights = new Map<string, number>(), back = new Set(bg.seen.map(s => layerKey(s.run, s.node)));
    for (const s of [...bg.seen, ...fg.seen]) { const k = layerKey(s.run, s.node); weights.set(k, Math.min(1, (weights.get(k) ?? 0) + s.weight)); }
    const ending = endings(this.last, i.layers, new Set(weights.keys())), layers = [...i.layers.filter(l => !l.ended), ...ending];
    this.last = layers;
    // Its run has ended: first it can say nothing more, then its fingers are let go.
    const alive = new Set(layers.filter(l => !l.ended).map(l => layerKey(l.run, l.node)));
    for (const [k, l] of this.live) if (!alive.has(k) && !l.ended) { l.ended = true; this.letGo(l); }
    this.recent = { t: i.t, seed: i.seed, pucks: i.pucks };
    const waiting = new Set<string>(), given = new Map(layers.map(l => [layerKey(l.run, l.node), l]));
    for (const gone of plan([...this.live.values()], layers, new Set()).remove) {
      const l = this.live.get(layerKey(gone.run, gone.node))!;
      // A new visit: what the old one still has to say, also the cancel of its fingers, must not reach the new one, which has the same number.
      if (given.get(layerKey(l.run, l.node))?.since !== l.since) { this.letGo(l); this.events = this.events.filter(e => e.of !== l); l.ended = true; }
      this.remove(l);
    }
    for (const l of plan([...this.live.values()], layers, new Set(weights.keys())).make) {
      const file = l.file!, slot = this.want(file), who = { node: l.node, run: l.run, file };
      if (slot.now && this.hot(slot.now)) try { this.live.set(layerKey(l.run, l.node), this.begin({ ...l, file }, slot.now, i.seed)); } catch (e) { problems.push({ level: 'error', text: `${file}: layer: ${this.brief(e, file)}`, ...who }); }
      else if (slot.coming) waiting.add(file);
    }
    // What is said of a file is said on every node that uses it.
    for (const l of [...layers].sort(byRun)) { const s = l.file === null ? undefined : this.slots.get(l.file); if (s?.wrong) problems.push({ level: 'error', text: `${l.file}: ${s.wrong}`, node: l.node, run: l.run, file: l.file! }); }

    const list = [...this.live.values()].sort((a, b) => Number(back.has(layerKey(b.run, b.node))) - Number(back.has(layerKey(a.run, a.node))) || byRun(a, b));
    for (const l of list) { const k = layerKey(l.run, l.node); l.weight = weights.get(k) ?? 0; l.background = back.has(k); l.inputs = given.get(k)!.inputs; }

    // Fingers first, on the picture the visitor has seen. Then the values and the places, then where the camera goes.
    for (const e of i.touches) if (e.kind === 'finger') for (const a of this.fingers.event(e, i.t, at => this.find(at))) { if (a.kind === 'down') touched.push({ id: a.id, run: a.on.live.run, node: a.on.live.node }); this.hand(a); }
    for (const l of list) {
      const e = readTransform(l.inputs.Transform);
      if (e === null) problems.push({ level: 'warning', text: `${l.file}: its "Transform" is not a transform: it stays where it is.`, node: l.node, run: l.run, file: l.file });
      l.place = e ? placeOf(e) : null;
      // Pressed to nothing under a finger: there is nothing left to hold.
      if (l.place?.nothing) this.letGo(l);
      if (l.place) l.frame.matrix.copy(l.place.m); else l.frame.matrix.identity();
      l.frame.matrixWorldNeedsUpdate = true;
    }
    const perLayer: Record<string, number> = {}, values = new Map<Live, Record<string, Value>>();
    this.view = this.seenFrom(list, problems);
    for (const l of list) { const v = valuesFor(l.from.about, l.inputs); values.set(l, v.inputs); for (const text of [...l.from.wrong, ...v.wrong]) problems.push({ level: 'warning', text: `${l.file}: ${text}`, node: l.node, run: l.run, file: l.file }); }
    const all = () => { for (const l of list) { const k = layerKey(l.run, l.node); perLayer[k] = (perLayer[k] ?? 0) + this.update(l, i, values.get(l)!); } };
    all();
    const after = this.seenFrom(list, []);
    // The camera moved, and the pucks were counted with where it stood: once more, or this image would differ from the one after a reload.
    if (i.pucks.length && (after.x !== this.view.x || after.y !== this.view.y || after.width !== this.view.width)) { this.view = after; all(); }
    this.view = this.seenFrom(list, []);
    this.lens();
    for (const l of list) { l.open ||= l.films.every(f => f.seen) || performance.now() - l.born > FILM_MS; if (!l.open) waiting.add(l.file); }
    const updated = performance.now();

    if (!this.lost) try { this.paint(list); } catch (e) { this.mend(); problems.push({ level: 'error', text: `This image could not be drawn: ${e instanceof Error ? e.message : String(e)}` }); }
    const info = this.renderer.info, done = performance.now();
    if (this.lost) problems.push({ level: 'error', text: 'The graphics card was lost. The scene is made again as soon as it is back.' });
    for (const l of list) {
      const say = (text: string, level: Problem['level']) => problems.push({ level, text: `${l.file}: ${text}`, node: l.node, run: l.run, file: l.file });
      if (l.fault) say(l.health.shown ? l.fault : `${dot(l.fault)} The layer is hidden until this is repaired.`, 'error');
      if (l.broken) say(`${dot(l.broken.text)} The layer is hidden until this is repaired.`, 'error');
      for (const text of l.from.refused) say(text, 'error');
      for (const f of l.films) if (f.wrong) say(f.wrong, 'error');
      for (const s of l.said) if (s !== l.broken?.text) say(s, 'warning');
      if (this.leaking.has(l.file)) say('A layer that has gone left textures or shapes behind. What layer() makes outside its group must be given back in dispose().', 'warning');
    }
    const events = this.events.filter(e => !e.of.ended).map(e => e.event), films = list.flatMap(l => l.films); this.events = [];
    return { events, problems, touched, waiting: [...waiting], ending, view: { ...this.view }, measure: { update: updated - began, render: done - updated, layers: perLayer, gpu: this.timer.ms, films: { open: films.length, off: Math.round(Math.max(0, ...films.map(f => f.off)) * 1000), still: films.every(f => f.still) }, geometries: info.memory.geometries, textures: info.memory.textures, programs: info.programs?.length ?? 0, calls: info.render.calls, triangles: info.render.triangles } };
  }

  private seenFrom(list: Live[], problems: SceneProblem[]): View {
    const pull = (l: Live) => {
      const v = l.layer.view ?? null, good = v === null || goodView(v);
      if (!good) problems.push({ level: 'warning', text: `${l.file}: its "view" must be { x, y, width } in millimetres.`, node: l.node, run: l.run, file: l.file });
      return { view: good && v ? viewFrom(v, l.place) : null, weight: l.weight };
    };
    return look(list.filter(l => l.background).map(pull), list.filter(l => !l.background).map(pull), this.table);
  }
  /** Zooms with the lens and stays at the same height: a camera that came down would run into high things, and lose precision. */
  private lens(): void {
    const c = this.camera, { width, height } = this.table, up = heightOf(this.table, c.fov);
    c.aspect = width / height; c.near = up * 0.1; c.far = up * 2; c.zoom = width / this.view.width;
    c.position.set(this.view.x, up, this.view.y); c.rotation.set(-Math.PI / 2, 0, 0);
    c.updateProjectionMatrix(); c.updateMatrixWorld();
    const sun = this.lamp.children[0] as THREE.DirectionalLight, s = sun.shadow.camera, r = Math.hypot(width, height) / 2;
    sun.position.set(width / 2 - r * 0.5, r * 1.2, height / 2 - r * 0.6); sun.target.position.set(width / 2, 0, height / 2);
    s.left = s.bottom = -r; s.right = s.top = r; s.near = 1; s.far = r * 3; s.updateProjectionMatrix();
  }

  private shown(l: Live): boolean { return l.weight > 0 && l.health.shown && l.open && !l.broken && !l.place?.nothing; }
  /** Before anything is changed: what three.js could not draw, and what it would not see by itself. */
  private look(l: Live): void {
    if (l.broken && --l.broken.wait > 0) return;
    const whole = l.broken !== null || !l.looked; let wrong: string | null = null;
    try {
      l.group.traverse(o => {
        // Also what update() has added.
        if (!wrong && o.id <= l.from.mark.object) wrong = inMake(o);
        const home = this.homes.get(o);
        if (home !== l) { if (home && !home.dead) wrong ??= `${nameOf(o)} also hangs in another layer of this scene, and can stand in one block only. Make it in layer(), each time, or copy it: assets.copy(…).`; else this.homes.set(o, l); }
        if (!drawn(o)) return;
        const bad = cannotDraw(o);
        if (bad) { wrong ??= bad; return; }
        for (const m of [o.material, o.customDepthMaterial, o.customDistanceMaterial].flat()) if (m) tame(m);
        whereNow(o);
        if (whole) for (const d of doubts(o)) if (d.stop) wrong ??= d.text; else l.said.add(d.text);
      });
    } catch (e) { wrong ??= `It cannot be drawn: ${this.brief(e, l.file)}`; }
    l.looked = true;
    l.broken = wrong === null ? null : { text: wrong, wait: FAULTS };
  }
  /** One bad thing of an author must not take the table with it: its layer is hidden, and the others are drawn, in the same image. */
  private paint(list: Live[]): void {
    for (const l of list) this.look(l);
    for (let round = 0; round <= list.length; round++) {
      this.caught.clear();
      try { this.once(list, round === 0); }
      catch (e) {
        // It came past us, from between two things: each layer alone says which one it was.
        this.mend();
        const all = list.filter(l => this.shown(l)), found = all.filter(l => { try { this.once([l], false); return false; } catch (x) { this.mend(); this.caught.set(l, `It cannot be drawn: ${this.brief(x, l.file)}`); return true; } });
        if (!found.length) throw e;
      }
      if (!this.caught.size) return;
      for (const [l, text] of this.caught) l.broken = { text, wait: FAULTS };
    }
  }
  /** After a throw in the middle of a render. */
  private mend(): void {
    for (const l of this.open_) l.length = 0;
    this.object = null;
    this.renderer.setRenderTarget(null);
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.setClearColor(0x000000, 1);
  }

  /** Changes the scene for one render, and puts everything back, whatever happens. */
  private once(list: Live[], measured: boolean): void {
    const undo: (() => void)[] = [];
    try {
      this.arrange(list, undo);
      const gl = this.renderer.getContext() as WebGL2RenderingContext, { ext } = this.timer;
      if (ext && this.timer.q && gl.getQueryParameter(this.timer.q, gl.QUERY_RESULT_AVAILABLE)) { if (!gl.getParameter(ext.GPU_DISJOINT_EXT)) this.timer.ms = gl.getQueryParameter(this.timer.q, gl.QUERY_RESULT) / 1e6; gl.deleteQuery(this.timer.q); this.timer.q = null; }
      const q = measured && ext && !this.timer.q ? gl.createQuery() : null;
      if (q) gl.beginQuery(ext!.TIME_ELAPSED_EXT, q);
      try { this.renderer.render(this.scene, this.camera); }
      finally { if (q) { gl.endQuery(ext!.TIME_ELAPSED_EXT); this.timer.q = q; } }
    } finally { for (const u of undo.reverse()) u(); }
  }
  private arrange(list: Live[], undo: (() => void)[]): void {
    const backs = list.filter(l => l.background), sum = backs.reduce((a, l) => a + l.weight, 0), on = new Map<string, number>(), here = new Set(list);
    for (const [frame, l] of this.owners) if (!here.has(l) && frame.visible) { frame.visible = false; undo.push(() => { frame.visible = true; }); }
    let lit = 0, flat = false;
    const setLights = (l: Live): boolean => {
      const lights = this.lightsOf(l);
      if (!lights.length) return false;
      if (!l.background) {
        for (const { x } of lights) if (x.visible) { x.visible = false; undo.push(() => { x.visible = true; }); }
        l.said.add(`It brings a light (${nameOf(lights[0]!.x)}). Only the background lights the table, so its light is off.`);
        return false;
      }
      // Two backgrounds in a change share the light; both stay counted, so that no shader changes.
      const k = sum > 0 ? l.weight / sum : 1 / backs.length;
      for (const { x, seen } of lights) { const was = x.intensity; x.intensity = was * k; undo.push(() => { x.intensity = was; }); const kind = lightKind(x); if (kind && seen) on.set(kind, (on.get(kind) ?? 0) + 1); }
      lit += lights.length;
      flat ||= !!l.place?.up;
      return true;
    };
    for (const some of [backs, list.filter(l => !l.background)]) {
      const fading = some.filter(l => l.layer.fades !== true && l.weight > 0 && l.weight < 1), share = new Map<Live, Share>(shares(fading.map(l => l.weight)).map((s, n) => [fading[n]!, s]));
      for (const l of some) {
        const lights = setLights(l), show = this.shown(l), g = l.group;
        if (!show && lights) g.traverse(o => { if (drawn(o)) { const m = o.layers.mask; o.layers.mask = 0; undo.push(() => { o.layers.mask = m; }); } });
        else if (!show && l.frame.visible) { l.frame.visible = false; undo.push(() => { l.frame.visible = true; }); }
        const s = share.get(l);
        if (s && show) { undo.push(() => l.fader.off()); l.fader.on(g, s); }
      }
    }
    this.lamp.visible = lit === 0;
    if (!lit) for (const x of this.lamp.children) { const kind = (x as THREE.Light).isLight ? lightKind(x as THREE.Light) : null; if (kind) on.set(kind, (on.get(kind) ?? 0) + 1); }
    for (const [kind, n] of on) if (n > (this.active.budget.get(kind) ?? 0)) for (const l of backs) if (this.lightsOf(l).some(({ x }) => lightKind(x) === kind)) l.said.add(`There are ${n} lights "${kind}" on the table at once, and only ${this.active.budget.get(kind) ?? 0} are prepared${backs.length > 1 ? ', because two backgrounds change here' : ''}. All shaders are made again in that moment, and the table stops for it. Use fewer of them.`);
    this.fill(on);
    if (!flat) return;
    // The light of a background that was pressed flat keeps its height: else the sun would lie on the ground, and all would be black.
    this.scene.updateMatrixWorld();
    this.scene.matrixWorldAutoUpdate = false;
    undo.push(() => { this.scene.matrixWorldAutoUpdate = true; });
    for (const l of backs) if (l.place?.up) for (const { x } of this.lightsOf(l)) for (const o of [x, (x as THREE.DirectionalLight).target]) if (o) { o.matrixWorld.premultiply(l.place.up); undo.push(() => { o.matrixWorldNeedsUpdate = true; }); }
  }
  /** Also those that are off now; `seen`: three.js will count it. */
  private lightsOf(l: Live): { x: THREE.Light; seen: boolean }[] {
    const out: { x: THREE.Light; seen: boolean }[] = [];
    const walk = (o: THREE.Object3D, seen: boolean) => { seen &&= o.visible; if ((o as THREE.Light).isLight) out.push({ x: o as THREE.Light, seen: seen && o.layers.test(this.camera.layers) }); for (const c of o.children) walk(c, seen); };
    walk(l.group, true);
    return out;
  }
  /** Fills up to the budget with lights that give none. */
  private fill(on: ReadonlyMap<string, number>): void {
    const free = new Map([...this.active.budget].map(([k, n]) => [k, n - (on.get(k) ?? 0)]));
    for (const p of this.pads.children) { const k = p.userData.kind as string, n = free.get(k) ?? 0; p.visible = n > 0; free.set(k, n - 1); }
  }
  // ── Before anybody sees it: shaders (kiln.ts) ──
  private hot(f: Loaded): boolean { return f.cold || f.ready.has(this.active.key); }
  /** The files as they will be: of one that was saved again, the new one. */
  private coming(): Loaded[] { return [...this.slots.values()].flatMap(s => s.next ?? s.now ?? []); }
  /**
   * Two backgrounds stand in the picture during a change, perhaps two of the same file: so twice the most of each kind of light.
   * It never becomes less: a shader more or less is not worth making all of them again.
   */
  private goal(files: Loaded[]): Goal {
    const budget = new Map(this.active.budget), most = new Map<string, number>(), put = (k: string, n: number) => budget.set(k, Math.max(n, budget.get(k) ?? 0));
    let glass = this.active.glass;
    for (const f of files) if (f.spare) {
      const n = new Map<string, number>();
      for (const { x } of this.lightsOf(f.spare)) { const k = lightKind(x); if (k) n.set(k, (n.get(k) ?? 0) + 1); }
      for (const [k, c] of n) most.set(k, Math.max(most.get(k) ?? 0, c));
      f.spare.group.traverse(o => { if (drawn(o)) for (const m of [o.material].flat()) glass ||= isGlass(m); });
    }
    // Each shadow takes one of the 16 pictures a shader can hold, so those are not doubled without end.
    for (const [k, n] of most) put(k, k.endsWith('shadow') ? Math.max(n, Math.min(4, n * 2)) : n * 2);
    for (const x of this.lamp.children) { const k = (x as THREE.Light).isLight ? lightKind(x as THREE.Light) : null; if (k) put(k, 1); }
    return { key: JSON.stringify([[...budget].sort(), glass]), budget, glass };
  }
  /** From here on the table is drawn for these lights, and what was saved again and is ready takes the place of the old one. */
  private settle(goal: Goal): void {
    if (this.active.key !== goal.key) {
      const used = [...this.live.values()].flatMap(l => { const s = this.slots.get(l.file); return s?.next ?? s?.now ?? []; });
      if (used.some(f => !f.cold && !f.ready.has(goal.key))) return; // They play on with the shaders they have.
      this.active = goal;
      for (const p of [...this.pads.children]) { p.removeFromParent(); (p as THREE.Light).dispose(); }
      this.pads.add(...padsFor(goal.budget));
    }
    for (const s of this.slots.values()) if (s.next && this.hot(s.next)) { const old = s.now; s.now = s.next; s.next = null; if (old) this.unload(old); }
  }
  private warmAll(): Promise<void> { return this.warming ??= this.heat().finally(() => { this.warming = null; }); }
  private async heat(): Promise<void> {
    const pace = this.kiln.pace;
    // All files of a project arrive together. Which lights there are is known only when all are here; one that takes long is not waited for.
    if (!this.live.size && this.makes.size) await Promise.race([Promise.allSettled([...this.makes]), new Promise(q => setTimeout(q, 1500))]);
    while (!this.lost && !this.kiln.closed) {
      const files = this.coming(), seen = new Set(this.last.map(l => l.file)), first = (l: Loaded[]) => l.find(f => seen.has(f.file)) ?? l[0], bare = first(files.filter(f => !f.spare && !f.cold));
      if (bare) {
        await pace();
        if (bare.gone) continue;
        try { const s = bare.spare = this.begin({ run: -1, node: 'spare', file: bare.file, since: this.recent.t, inputs: {} }, bare, this.recent.seed); s.weight = 1; s.open = true; this.kiln.take(s.frame); }
        catch { bare.cold = true; /* The real layer will say what is wrong, with its node. */ }
        continue;
      }
      const goal = this.goal(files), next = first(files.filter(f => !f.cold && !f.ready.has(goal.key)));
      this.settle(goal);
      if (!next) return;
      await this.bake(next, goal);
    }
  }
  /** Everything of one file: with each input at its two ends, whole and fading. Also what only another value of an input shows. */
  private async bake(f: Loaded, goal: Goal): Promise<void> {
    const s = f.spare!, defaults = valuesFor(f.about, {}).inputs, { pace } = this.kiln, off = () => f.gone || this.lost || this.kiln.closed, parts: (Share | null)[] = [null, { from: 0, to: 0.5 }];
    this.busy(f.file); this.kiln.light(goal, padsFor);
    const give = (e: Record<string, Value>): boolean => { this.update(s, { t: this.recent.t, pucks: this.recent.pucks, table: this.table }, { ...defaults, ...e }); s.looked = false; this.look(s); if (!s.broken) return true; s.broken = null; return false; };
    const each = async (work: (o: { group: THREE.Object3D; things: Drawn[] }, part: Share | null) => Promise<void>) => {
      for (const e of [{}, ...endsOf(f.about)]) {
        await pace();
        if (off()) return;
        if (!give(e)) continue;
        const things: Drawn[] = [];
        s.group.traverse(o => { if (drawn(o)) things.push(o); });
        for (const part of parts) { if (off()) return; await work({ group: s.group, things }, part); }
      }
    };
    const fading = (part: Share | null) => ({ on: () => { if (part) s.fader.on(s.group, part); }, off: () => { if (part) s.fader.off(); } }), mend = () => this.mend();
    if (give({})) for (const t of f.textures) { await pace(); if (off()) return; if (filledIn(t)) this.renderer.initTexture(t); }
    f.textures.clear();
    // First all are begun: the driver makes them beside us, several at once. Then each is used once, when it is ready.
    await each(({ things }, part) => this.kiln.begin(things, this.camera, goal.glass, fading(part), off, mend));
    if (off()) return;
    await this.kiln.ready(off);
    await each(({ group, things }, part) => this.kiln.draw(s.frame, group, things, this.camera, goal.glass, fading(part), off, mend));
    if (off()) return;
    give({});
    for (const x of s.films) x.close();
    this.caught.clear();
    f.ready.add(goal.key);
  }

  dispose(): void {
    this.canvas.removeEventListener('webglcontextlost', this.onLost);
    this.canvas.removeEventListener('webglcontextrestored', this.onBack);
    this.kiln.dispose();
    for (const s of this.slots.values()) { s.asked++; for (const f of [s.now, s.next]) if (f) this.unload(f); }
    this.slots.clear();
    for (const x of this.pads.children) (x as THREE.Light).dispose();
    this.renderer.dispose();
  }
}
