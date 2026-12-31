// Keeps the nodes, and brings each up to date when somebody asks for it: first what it reads, then itself, then its picture. So the order
// comes from the wires, everything is done once for an image, and what nobody asks for costs nothing.
import * as THREE from 'three';
import { DRAW, UNITS_PER_MM, isRef, SHADER, SHADER_MATERIAL, THREE_CODE, type Drawn, type Id, type Picture, type Point, type RunId, type Value } from '@artlux/ix-contracts';
import { VIEW, type Ctx, type Drawer, type DrawerIn, type DrawTimes, type Finger, type Key, type Maker, type Now, type Part, type Texture, type View } from '../api.ts';
import { hiddenIn, isCode, isOff, madeOf } from './ahead.ts';
import { Bytes } from './bytes.ts';
import { num } from './copies.ts';
import { Files, type As } from './files.ts';
import { Fit } from './fit.ts';
import { Passes } from './pass.ts';
import { colourOf, isPicture, leavesOf, matrixOf, mixed, partsOf, placeOf, share, STEPS, THROUGH, under, VISIBLE, type Size, type Through } from './picture.ts';
import { Sender } from './send.ts';
import { Targets } from './targets.ts';

type Input = Record<string, Value>;
interface Said { text: string; line?: number; /** It is about another node. */ key?: Key }
type Say = (text: string) => void;
/** How a finger came from one node to the next: through which pin, and where in the mix on it. */
interface Step { pin: string; part: string; to: Key }
/** What a node read when it was last updated or drawn: if one of these is another thing now, it is done again. */
interface Read { key?: Key; p?: Picture; slot?: string; mips?: boolean; given: unknown }
/** What the clock of the card says about one drawing of a node: its picture, or the author's own view. */
interface Guard { measured: boolean; /** Its last measured picture took too long. */ slow: boolean; /** It is not drawn any more: since when, and when it may be tried again. */ heavy: { clock: number; until: number; text: string } | null; tries: number }
interface Entry {
  key: Key; run: RunId; node: Id; since: number; maker: Maker | null; /** For the maker, see `Ctx.set`. */ input: Input; set: Input; ctx: Ctx;
  made: boolean; state: unknown; /** What others get. */ given: unknown; off: boolean;
  dirty: boolean; busy: boolean; /** Of which image it is. */ image: number;
  /** When it, or something it reads, changed last. And when its two pictures were drawn. */ touched: number; drawn: number; drawnView: number; drawnImage: number;
  picture: Texture | null; view: Texture | null; mips: boolean; /** A shader is not ready. */ waits: boolean; /** A file is not there. */ pending: boolean; /** All is ready, and something still moves. */ goes: boolean;
  reads: Read[]; drawReads: Read[]; files: Set<string>; owned: { dispose(): void }[]; copies: number;
  said: Said[]; saidDraw: Said[]; drawing: boolean; /** It reads its own picture. */ self: boolean; other: THREE.WebGLRenderTarget | null; asked: number; outs: Map<string, string>;
  /** When it was told something new itself, or a file of it was; and when the author's view moved. */ told: number; looked: number; /** The page does not want it drawn now. */ aside: boolean;
  guards: { out: Guard; view: Guard }; /** Its size, for one image. */ size: Size | null; sized: number;
  /** How large its last picture was drawn, when that can be less than whole; and why it cannot. */ scale: number; can: boolean; whole: string | null;
  /** Since when it is wanted and nothing whole was in its picture yet. 0: something was; NaN: it is switched off, or nobody asked. */ blank: number; /** Some of its files were not there when it was drawn. */ half: boolean;
  /** The image in which somebody goes on showing it. */ wanted: number; /** When it was asked for last, see `moments`. */ moment: number; /** It stays, but things in it are gone: its last picture. */ frozen: boolean; /** What it shows on each pin. */ shown: Map<string, Picture>; /** A picture that is switched off is nothing on the wire: what was on that pin, as long as it stays. */ left: Map<string, Picture>;
}
/** A picture that is no node: a film taken in, or a mix. */
interface Shown extends Texture { target: THREE.WebGLRenderTarget; touched: number; used: number; seen: number; p?: Picture; /** Of a mix: its pictures, each with when it changed. */ of?: unknown[] }

/** No graphics card: the processor draws, slowly, and what its clock says of one picture says nothing about the picture. For who only takes pictures of a copy: a plain colour was refused there as "too heavy", and the assistant saw black. */
export const noCard = (r: THREE.WebGLRenderer): boolean => { const gl = r.getContext(), x = gl.getExtension('WEBGL_debug_renderer_info'); return /swiftshader|llvmpipe|softpipe|basic render|\bwarp\b|software/i.test(String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER))); };
/** A picture that takes the card this long (ms) is not drawn again: once, or twice after each other. The driver itself gives up at 2 s, and then every window of this PC stands still. */
const FAR_TOO_HEAVY = 1000, TOO_HEAVY = 250, NO_ANSWER = 400;
/** Nodes after each other. More would fill the memory of the program that walks through them. */
/** So many things are made ready beside each other. */
const FIRST_ANSWER = 2000, BESIDE = 6; /** So many files of one such thing may be on their way. */ const FILES = 4;
/** So long an opening piece waits for its flat layers at most. */ const FIRST_MS = 1000;
/** Times the room that `prepare` gives: until there what is begun is finished, and nothing goes. */ const OVER = 1.15;
/** So long what was seen stays while the next is made: a large shader takes the driver 10 s and more. And who was asked for in one of so many last moments is seen: counted and not by the clock, for a PC may hang just then. */ const STAY_MS = 20_000, SEEN = 3;
const DEEPEST = 256, TOO_DEEP = `Too many nodes after each other: only the last ${DEEPEST} are drawn.`;
const KEEP_MS = 10_000, SWEEP_MS = 1000, DEEP = 12, MANY = 64;
const words = (e: unknown) => e instanceof Error ? e.message : String(e), side = (v: number) => Math.min(4096, Math.max(16, Math.round(v))), quiet: Say = () => {};
/** Both sides together, so that a large picture keeps its shape. */
const within = (w: number, h: number): { width: number; height: number } => { const k = Math.min(1, 4096 / Math.max(w, h)); return { width: Math.max(1, Math.round(w * k)), height: Math.max(1, Math.round(h * k)) }; };
const larger = (m: Size | null, s: Size | null): Size | null => s && (!m || s.w * s.h > m.w * m.h) ? s : m;
const targetOf = (t: Texture | null): THREE.WebGLRenderTarget | null => (t as { target?: THREE.WebGLRenderTarget } | null)?.target ?? null;
const guard = (): Guard => ({ measured: false, slow: false, heavy: null, tries: 0 });
const hasSize = (use: string): boolean => Object.hasOwn(DRAW, use) && !!DRAW[use]!.set?.some(p => p.name === 'Width');
const pinsOf = new Map<string, string[]>();
const MASK = 'artlux/mask-fx@1';
const picturePins = (use: string): string[] => { let l = pinsOf.get(use); if (!l) pinsOf.set(use, l = Object.hasOwn(DRAW, use) ? DRAW[use]!.in.filter(p => p.kind === 'picture').map(p => p.name) : []); return l; };
const shows = (m: Maker<any>): string[] => m.pictures ?? picturePins(m.use);

/** Their authors name the pins: a uniform may be called as a setting is. */
const OWN = new Set([SHADER, SHADER_MATERIAL, THREE_CODE]);
const both = (d: Drawn): { input: Input; set: Input } => OWN.has(d.use) ? { input: d.in, set: d.set ?? d.in } : { input: d.set ? { ...d.in, ...d.set } : d.in, set: d.set ?? {} };

export function makeDrawer(o: DrawerIn, parts: Part[]): Drawer { return new Core(o, parts); }

class Core implements Drawer {
  private readonly o: DrawerIn;
  private readonly parts: Part[];
  private readonly r: THREE.WebGLRenderer;
  private readonly makers = new Map<string, Maker>();
  private readonly all = new Map<Key, Entry>();
  private readonly views = new Map<Key, View>();
  private readonly targets = new Targets();
  private readonly files: Files;
  private pass: Passes;
  /** Films and images, by the texture they come in. */
  private readonly leaves = new Map<THREE.Texture, Shown>();
  /** Mixes, by who reads them. */
  private readonly mixes = new Map<string, Shown>();
  private readonly looks = new Map<string, Shown>();
  /** `clock`: goes up with everything that changes, so two changes can be compared. */
  hand = UNITS_PER_MM;
  private image = 0; /** So many different moments were drawn. */ private moments = 0; private news = true; private clock = 1;
  private now: Now = { t: 0, dt: 0, seed: 0 };
  private outs: { key: Key; pin: string; value: Value }[] = []; private events: { key: Key; pin: string; data?: Value }[] = [];
  private readonly held = new Map<string, { to: Key; way: Step[]; at: Point }>();
  /** Problems that the scene of the table has with its nodes, by list of names. */
  private readonly atTable = new Map<string, { image: number; said: Map<Key, string[]> }>();
  /** What a node gave, and which. */ private readonly givers = new WeakMap<object, Key>();
  /** How many nodes wait for each other just now. */ private deep = 0; private far = false;
  private lost = false; private swept = 0;
  private readonly numbers = { calls: 0, triangles: 0, ms: 0, gpu: null as number | null };
  /** What was measured in one image, piece by piece, each for the node that drew it; the answer comes some images later. */
  private asked: { q: WebGLQuery; e: Entry | null; view: boolean; /** Spent on what is made ready beforehand. */ side: boolean }[] = []; private side = false; private askedAt = 0; private askedClock = 0; private programs = -1; private measures = false; private who: Entry | null = null; private whoView = false;
  /** The card has not even finished that image: nothing more is given to it by those who drew it. */ private drowns = false;
  private ext: { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null;
  private readonly flat = new THREE.WebGLRenderTarget(1, 1, { samples: 4, colorSpace: THREE.SRGBColorSpace, internalFormat: 'RGBA8' });

  private flatUsed = 0;
  private bytes: Bytes; private sender: Sender;
  /** Chooses how large the 3D pictures are. Of the image that is made now: its moment, our processor, whether nothing new was made or sent in it, and whether a picture was drawn that can be smaller. */
  private readonly fit: Fit | null; private moment = NaN; private spent = 0; private calm = true; /** Nothing was made ready beforehand in it: that costs time too, but the card tells it apart. */ private even = true; private drew = false; /** Of the image that the card is asked about. */ private askedCalm = false; /** Behind the last image: has the card come there? */ private end: WebGLSync | null = null;

  constructor(o: DrawerIn, parts: Part[]) {
    this.o = o; this.r = o.renderer; this.parts = parts;
    for (const m of [...parts.flatMap(p => p.makers), ...o.makers ?? []]) this.makers.set(m.use, m);
    this.pass = new Passes(this.r);
    this.files = new Files(o.read, id => { this.news = true; this.saved(id); });
    this.fit = o.fit ? new Fit() : null;
    this.bytes = Bytes.of(this.gl); this.sender = new Sender(this.r);
    this.ext = this.gl.getExtension('EXT_disjoint_timer_query_webgl2');
    // three.js then writes the same shaders as for a canvas: coded for the screen.
    (this.flat as unknown as { isXRRenderTarget: boolean }).isXRRenderTarget = true;
    this.r.domElement.addEventListener('webglcontextlost', this.gone);
    this.r.domElement.addEventListener('webglcontextrestored', this.back);
  }
  private get scale(): number { const f = this.o.fit; return (typeof f === 'function' ? f() : null) ?? this.fit?.scale ?? 1; }
  private get gl(): WebGL2RenderingContext { return this.r.getContext() as WebGL2RenderingContext; }
  /** The nodes are still known: all is made again when the card is back. */
  private readonly gone = () => { this.lost = true; this.asked = []; this.end = null; this.measures = this.drowns = false; this.empty(); this.bytes.empty(); };
  private readonly back = () => { this.lost = false; this.news = true; this.ext = this.gl.getExtension('EXT_disjoint_timer_query_webgl2'); };
  private empty(): void {
    for (const e of this.all.values()) this.free(e);
    for (const m of this.graves.splice(0)) m.dispose();
    for (const m of [this.leaves, this.mixes, this.looks] as Map<unknown, Shown>[]) m.clear();
    for (const p of this.parts) p.dispose?.();
    this.sender.dispose(); this.plan = null; this.ready.clear(); this.held2.clear(); this.shape = true;
    this.fit?.forget(); this.files.dispose(); this.targets.dispose(); this.pass.dispose(); this.flat.dispose(); this.pass = new Passes(this.r);
  }

  // ── What there is ──
  tell(changed: Drawn[], gone: Key[]): void {
    for (const k of gone) { const e = this.all.get(k); if (e) { this.free(e); this.all.delete(k); this.views.delete(k); this.shape = true; } }
    if (!this.all.size) { this.firstTill = NaN; this.first.clear(); this.fit?.forget(); } // Another piece opens.
    for (const d of changed) {
      const key = `${d.run}/${d.node}`, was = this.all.get(key);
      this.news = true;
      if (was && was.maker?.use === d.use && was.since === d.since) { const before = was.input; Object.assign(was, both(d)); this.leave(was, before); was.told = ++this.clock; was.ctx.set = was.set; was.dirty = true; continue; }
      if (was) this.free(was);
      this.shape = true;
      this.all.set(key, this.entry(key, d));
    }
  }
  private entry(key: Key, d: Drawn): Entry {
    const e: Entry = { key, run: d.run, node: d.node, since: d.since, maker: this.makers.get(d.use) ?? null, ...both(d), ctx: null as never, made: false, state: undefined, given: null, off: false, dirty: true, busy: false, image: -1, touched: 0, drawn: 0, drawnView: 0, drawnImage: -1, picture: null, view: null, mips: false, waits: false, pending: false, goes: false, reads: [], drawReads: [], files: new Set(), owned: [], copies: 0, said: [], saidDraw: [], drawing: false, self: false, other: null, asked: 0, outs: new Map(), told: ++this.clock, looked: 0, aside: false, guards: { out: guard(), view: guard() }, size: null, sized: -1, scale: 1, can: false, whole: null, blank: NaN, half: false, wanted: -1, moment: -Infinity, frozen: false, shown: new Map(), left: new Map() };
    const core = this, say = (text: string, line?: number, of?: object) => { if (core.hidden && !e.drawing) { e.dirty = true; return; } const l = e.drawing ? e.saidDraw : e.said, own = of && core.givers.get(of); if (!l.some(s => s.text === text && s.line === line && s.key === own)) l.push({ text, ...(line !== undefined && { line }), ...(own && { key: own }) }); };
    e.ctx = {
      three: THREE, renderer: this.r, key, run: d.run, node: d.node, since: d.since, set: e.set, view: null, get viewed() { return !!e.view; }, get now() { return core.now; },
      get: <T>(ref: Value | undefined) => core.get(e, ref) as T | null,
      all: <T>(refs: Value | undefined) => (Array.isArray(refs) ? refs : refs == null ? [] : [refs]).flatMap(r => { const x = core.get(e, r); return x == null ? [] : [x as T]; }),
      picture: (p, w) => core.read(e, p, !!w?.mips, say),
      image: p => core.forCanvas(e, p, say),
      pass: (m, into) => core.pass.run(m, into), passes: all => core.pass.ready(all), sent: all => core.sender.send(all),
      copy: (from, into) => core.pass.copy(from, into),
      render: (scene, camera, into) => core.whole(scene, camera, into),
      step: (w, h, want) => core.targets.step(w, h, want), done: t => core.targets.done(t),
      get coming() { return e.pending; },
      smaller: !this.fit ? null : why => { if (e.ctx.view) return 1; e.whole = why; e.can = why === null; if (e.can) this.drew = true; return e.scale = e.can ? this.scale : 1; },
      file: <T>(path: Value | undefined, as: As) => {
        const ours = as === 'letters' || as === 'font';
        if (typeof path !== 'string' && !ours || path === '' && !ours) return null;
        const p = typeof path === 'string' ? path : '', h = core.files.ask(p, as, !!core.hidden); e.files.add(core.files.id(p, as));
        if (h.wrong) say(h.wrong); if (h.coming) e.pending = true;
        return h.value as T | null;
      },
      own: t => { e.owned.push(t); return t; },
      fresh: () => { for (const t of e.owned.splice(0)) core.bury(t); },
      drop: t => { const i = e.owned.indexOf(t); if (i >= 0) core.bury(e.owned.splice(i, 1)[0]!); },
      get hand() { return core.hand; }, tap: (p, at, kind, finger) => core.into(e, p, at, kind, finger),
      wait: () => { if (e.drawing) e.waits = true; else e.pending = true; }, goOn: () => { e.goes = true; }, copies: n => { e.copies = n; }, problem: say,
      out: (pin, value) => { if (core.hidden) return; const j = JSON.stringify(value); if (e.outs.get(pin) !== j) { e.outs.set(pin, j); core.outs.push({ key, pin, value }); } },
      emit: (pin, data) => { if (!core.hidden) core.events.push({ key, pin, ...(data !== undefined && { data }) }); },
    };
    return e;
  }
  private free(e: Entry): void {
    if (e.made) try { e.maker!.free?.(e.state); } catch { /* It is thrown away. */ }
    for (const t of e.owned.splice(0)) this.bury(t);
    for (const [name, x] of this.ready) if (x.root === e || x.of.has(e)) { this.ready.delete(name); if (x.root !== e && x.root.made) x.root.maker!.forget?.(x.root.state, name); this.shape = true; } this.held2.delete(e);
    for (const t of [e.picture, e.view]) this.targets.give(targetOf(t)); this.targets.give(e.other);
    Object.assign(e, { made: false, state: undefined, given: null, picture: null, view: null, other: null, dirty: true, image: -1, drawn: 0, drawnView: 0, drawnImage: -1, reads: [], drawReads: [], waits: false, pending: false, goes: false, copies: 0, self: false, aside: false, guards: { out: guard(), view: guard() }, sized: -1, blank: NaN, half: false, frozen: false }); e.shown.clear(); e.left.clear();
    e.files.clear(); this.news = true;
  }

  /** Materials that nobody uses any more, but the driver still makes their shaders. The browser goes on asking it for them, so they go when they are made. */
  private graves: THREE.Material[] = [];
  private bury(t: { dispose(): void }): void {
    const m = t as THREE.Material, l = m.isMaterial && !this.lost ? (this.r.properties.get(m) as { programs?: Map<string, { isReady(): boolean }> }).programs : undefined;
    if (l && [...l.values()].some(p => !p.isReady())) { this.graves.push(m); return; }
    try { t.dispose(); } catch { /* It is thrown away. */ }
  }

  // ── One node ──
  private guarded<T>(e: Entry, what: string, f: () => T): T | undefined {
    this.o.busy?.(e.key);
    try { return f(); } catch (x) { this.r.setRenderTarget(null); e.ctx.problem(`${what}: ${words(x)}`); return undefined; }
  }
  private settle(e: Entry): void {
    const before = e.moment; e.asked = performance.now(); e.moment = this.moments;
    if (e.image === this.image || e.busy) return;
    const m = e.maker; e.frozen = false;
    if (!m || this.hidden && isCode(e)) { e.image = this.image; return; }
    const off = isOff(e) && !this.hidden?.has(e), stays = off && this.moments - before <= SEEN && this.stays(e);
    // What was switched off inside of it too would be missing: then its last picture, else it goes on living.
    if (stays && hiddenIn(this.all, e).some(d => !d.off || d.touched > e.drawn)) { e.frozen = true; e.image = this.image; return; }
    if (off && !stays) {
      e.blank = NaN; e.image = this.image; e.dirty = true; e.said = []; e.saidDraw = []; e.given = null; e.copies = 0;
      if (!e.off) { e.off = true; e.touched = ++this.clock; }
      return;
    }
    // It is seen from now on, perhaps with a picture that is only half there.
    if (e.off && !this.hidden && this.sender.busy && !this.sender.sky) this.sender.finish();
    e.off = false; e.busy = true;
    try {
      if (e.left.size && this.deep < DEEPEST) this.keepLeft(e);
      let stale = e.dirty || !e.made || e.pending || e.goes || (typeof m.moves === 'function' ? m.moves(e.input, e.set) : m.moves === true);
      if (!stale) for (const r of e.reads) { const n = this.again(r); if (n.given !== r.given || m.copies && n.touched > e.touched) { stale = true; break; } if (n.touched > e.touched) e.touched = n.touched; }
      if (stale) this.update(e, m);
      // What it reads only while it draws: then the picture is old, but nothing else.
      for (const r of e.drawReads) { const n = this.again(r); if (n.given !== r.given) { e.touched = ++this.clock; break; } if (n.touched > e.touched) e.touched = n.touched; }
      e.image = this.image;
    } finally { e.busy = false; }
  }
  private update(e: Entry, m: Maker): void {
    e.said = []; e.reads = []; e.files.clear(); e.pending = e.goes = false; e.dirty = false; e.self = false;
    const no = this.o.aside?.(e.key, e.input);
    if (no) { e.ctx.problem(no); e.dirty = true; return; }
    if (!e.made) {
      const s = this.guarded(e, 'It could not be made', () => ({ s: m.make(e.ctx, e.input) }));
      if (!s) { e.ctx.fresh(); e.touched = ++this.clock; return; }
      e.state = s.s; e.made = true;
    }
    const before = this.who, beforeView = this.whoView; if (m.computes) this.turn(e, false);
    this.guarded(e, 'It could not be drawn', () => { m.update(e.ctx, e.state, e.input); });
    if (m.computes) this.turn(before, beforeView);
    e.given = this.guarded(e, 'It gives nothing', () => m.gives(e.state)) ?? null; if (typeof e.given === 'object' && e.given) this.givers.set(e.given, e.key);
    e.touched = ++this.clock;
  }
  /** What is wrong with it was said in the update, and is still there: so it is not said again. */
  private again(r: Read): { given: unknown; touched: number } {
    if (r.key !== undefined) { const d = this.all.get(r.key); if (!d || this.deep >= DEEPEST) return { given: null, touched: 0 }; this.below(() => this.settle(d)); return d; }
    const before = this.opens, t = this.see(r.p!, r.slot!, !!r.mips, quiet); this.far = false; this.opens = before;
    return { given: t, touched: this.stamp(t) };
  }
  private below<T>(f: () => T): T { this.deep++; try { return f(); } finally { this.deep--; } }
  /** Of the picture of a node: when that node changed. */
  private readonly owner = new WeakMap<Texture, Entry>();
  private stamp(t: Texture | null): number { return t ? this.owner.get(t)?.touched ?? (t as Shown).touched ?? 0 : 0; }
  private note(e: Entry, r: Read, touched: number): void { if (e.drawing) e.drawReads.push(r); else { e.reads.push(r); if (touched > e.touched) e.touched = touched; } }
  private get(e: Entry, ref: Value | undefined): unknown {
    if (isPicture(ref)) return this.read(e, ref, false, e.ctx.problem);
    if (!isRef(ref)) return null;
    const key = `${ref.run}/${ref.node}`, d = this.all.get(key);
    if (d?.busy) { e.ctx.problem('Its wires go in a circle. Only pictures can do that.'); return null; }
    if (d && this.deep >= DEEPEST) { e.ctx.problem(TOO_DEEP); return null; }
    if (d) this.below(() => this.settle(d));
    this.note(e, { key, given: d?.given ?? null }, d?.touched ?? 0);
    return d?.given ?? null;
  }
  private slot(e: Entry, p: Picture): string { if (!mixed(p)) return e.key; for (const k in e.input) if (e.input[k] === p) return `${e.key}#${k}`; return `${e.key}#${e.reads.length + e.drawReads.length}`; }
  private read(e: Entry, p: Value | undefined, mips: boolean, say: Say): Texture | null {
    if (!isPicture(p)) return null;
    if (p.kind === 'scene' && `${p.run}/${p.node}` === e.key) e.self = true;
    const slot = this.slot(e, p), before = this.opens; this.far = this.opens = false;
    const old = this.instead(e, p, mips), t = old ? this.see(old.p, old.slot, mips, say) : this.see(p, slot, mips, say); if (this.far) { this.far = false; say(TOO_DEEP); }
    if (this.opens) e.pending = true; this.opens = before;
    this.note(e, { p, slot, mips, given: t }, this.stamp(t));
    return t;
  }

  // ── Pictures ──
  /** Its own Width and Height; without them that of the first picture on its pins that has one, else that of the table (draw.md). Nothing is drawn for it. */
  private size(e: Entry): Size { if (e.sized !== this.image) this.measure(e); return e.size ?? { w: 1920, h: 1080 }; }
  /** The sizes of all that it needs, those first that need nothing. Who stands in a ring together has one size: the largest that comes in from outside, whoever is asked first (after Tarjan; without calling itself, a chain may be long). */
  private measure(root: Entry): void {
    interface Seen { e: Entry; to: Entry[]; i: number; at: number; low: number; own: boolean; open: boolean }
    const seen = new Map<Entry, Seen>(), open: Seen[] = [], walk: Seen[] = [];
    const enter = (e: Entry): Seen => {
      const own = this.ownSize(e), to = own ? [] : shows(e.maker!).flatMap(p => { const v = e.input[p]; return isPicture(v) ? leavesOf(v).map(x => this.drawnBy(x)).filter(d => !!d) : []; });
      const x: Seen = { e, to, i: 0, at: seen.size, low: seen.size, own: !!own, open: true };
      e.size = own; e.sized = this.image; seen.set(e, x); open.push(x); walk.push(x); return x;
    };
    enter(root);
    while (walk.length) {
      const x = walk.at(-1)!, d = x.to[x.i++];
      if (d) { const y = seen.get(d); if (y) { if (y.open) x.low = Math.min(x.low, y.at); } else if (d.sized !== this.image) enter(d); continue; }
      walk.pop(); const by = walk.at(-1); if (by) by.low = Math.min(by.low, x.low);
      if (x.low !== x.at) continue;
      const ring = open.splice(open.lastIndexOf(x)); for (const y of ring) y.open = false; if (x.own) continue;
      const come = (y: Seen) => shows(y.e.maker!).map(p => this.sizeOf(y.e.input[p])).filter(s => !!s);
      const size = ring.length > 1 || x.to.includes(x.e) ? ring.flatMap(come).reduce<Size | null>(larger, null) : come(x)[0] ?? null;
      for (const y of ring) y.e.size = size;
    }
  }
  private ownSize(e: Entry): Size | null { const { Width: w, Height: h } = e.set.Width === undefined ? e.input : e.set; return typeof w === 'number' && typeof h === 'number' || hasSize(e.maker!.use) ? { w: side(num(w, 0, 1920)), h: side(num(h, 0, 1080)) } : null; }
  private drawnBy(p: Picture): Entry | null { const e = p.kind === 'scene' ? this.all.get(`${p.run}/${p.node}`) : null; return e?.maker?.draw ? e : null; }
  /** A colour has no size, and a mix that of its largest part. */
  private sizeOf(p: Value | undefined): Size | null {
    if (!isPicture(p)) return null;
    const e = this.drawnBy(p); if (e) { if (e.sized !== this.image) this.measure(e); return e.size; }
    if (mixed(p)) return leavesOf(p).map(x => this.sizeOf(x)).reduce<Size | null>(larger, null);
    const t = this.leaf(p, quiet);
    return t && { w: t.width, h: t.height };
  }
  /** Up to date, with its picture. */
  private bring(e: Entry, view: View | null = null): Texture | null { if (this.deep >= DEEPEST) { this.far = true; return null; } return this.below(() => this.brought(e, view)); }
  private brought(e: Entry, view: View | null): Texture | null {
    this.settle(e);
    const m = e.maker;
    // In a ring of wires: that of the image before.
    if (!m?.draw || e.drawing || e.busy || e.frozen) return e.picture;
    const { w, h } = this.size(e), mips = e.mips && !view, was = view ? e.view : e.picture, old = was && was.width === w && was.height === h && targetOf(was)!.texture.generateMipmaps === mips ? was : null;
    if (old && !e.waits && !e.aside && (view ? e.drawnView : e.drawn) >= e.touched && !(e.self && !view && e.drawnImage !== this.image) && !(e.can && !view && e.scale < this.scale)) return old; // A still picture gets whole again as soon as it can.
    if (!view && !e.off && (Number.isNaN(e.blank) || !was && !e.blank)) e.blank = performance.now();
    if (!e.off && this.stopped(e, !!view) && was) return was;
    let into = targetOf(old);
    // It reads what it writes: two targets by turns.
    if (e.self && !view && into) { const t = e.other ?? this.targets.take(w, h, { mips }); e.other = into; into = t; }
    into ??= this.targets.take(w, h, { mips });
    const waited = e.waits, back = () => { if (into !== targetOf(was)) { if (e.self && into) { e.other = into; } else this.targets.give(into); } return was; };
    e.drawing = true; e.waits = false; if (!e.aside) e.saidDraw = []; e.drawReads = []; e.ctx.view = view; const before = this.who, beforeView = this.whoView, lent = this.targets.lentNow; this.turn(e, !!view);
    try {
      if (e.off || e.aside || !e.made) this.pass.clear(into);
      else if (!this.guarded(e, 'Its picture could not be drawn', () => { m.draw!(e.ctx, e.state, e.input, into!); return true; })) { if (was) { this.mark(e, view); return back(); } this.pass.clear(into); }
    } finally { e.drawing = false; e.ctx.view = null; this.turn(before, beforeView); this.targets.back(lent); }
    // The old picture stays until the new one is whole. The first one is empty: never what somebody else left in this target.
    if (e.waits) { if (was) return back(); this.pass.clear(into); } else if (waited) { this.news = true; e.guards.out.measured = e.guards.view.measured = false; /* A driver ends its work on a new shader in its first drawing: that time says nothing about the next one. */ }
    if (mips) this.mip(into);
    if (!view && e.blank && !e.waits) { e.half = this.halfOf(e); if (!e.half) e.blank = 0; }
    this.mark(e, view);
    // It is still empty. `waits` alone does not keep that: the same node as its author sees it may be whole a moment later, and in a scene that stands still the empty one would stay for ever.
    if (e.waits) { if (view) e.drawnView = 0; else e.drawn = 0; }
    // Who holds a picture asks once if it is whole: when that changes, it is another picture.
    const opaque = m.use === 'artlux/renderer-3d@1' && !e.off && e.made && !(typeof e.input.Opacity === 'number' && e.input.Opacity < 1);
    if (targetOf(was) !== into || !was!.opaque === opaque) {
      if (was && targetOf(was) !== into && targetOf(was) !== e.other) this.targets.give(targetOf(was));
      if (e.other && (e.other.width !== w || e.other.height !== h)) { this.targets.give(e.other); e.other = null; }
      const t = { texture: into.texture, width: w, height: h, target: into, ...(opaque && { opaque }), get version() { return e.touched; } } as Texture;
      this.owner.set(t, e);
      if (view) e.view = t; else e.picture = t;
    }
    return view ? e.view : e.picture;
  }
  private mark(e: Entry, view: View | null): void { if (view) e.drawnView = Math.max(++this.clock, e.touched); else { e.touched = e.drawn = ++this.clock; e.drawnImage = this.image; } }
  private mip(t: THREE.WebGLRenderTarget): void {
    const gl = this.gl, id = (this.r.properties.get(t.texture) as { __webglTexture?: WebGLTexture }).__webglTexture;
    if (!id) return;
    this.r.state.bindTexture(gl.TEXTURE_2D, id); gl.generateMipmap(gl.TEXTURE_2D); this.r.state.unbindTexture();
  }

  // ── What was seen stays until the next is there ──
  /** Wanted, and there is nothing whole to show yet. Not for ever, and not what will not come. */
  private unready(e: Entry): boolean { return !isOff(e) && e.blank !== 0 && !(performance.now() - e.blank > STAY_MS) && !e.guards.out.heavy && !e.aside; }
  /** Files of its things are still on their way, or pictures in it are not whole. */
  private halfOf(e: Entry): boolean { return madeOf(this.all, e, false).some(d => d.pending || this.picturesIn(d).some(x => x !== e && !x.off && (x.waits || x.half))); }
  private picturesIn(e: Entry): Entry[] { return Object.values(e.input).flatMap(v => (Array.isArray(v) ? v : [v]) as Value[]).flatMap(v => isPicture(v) ? leavesOf(v) : []).flatMap(p => this.drawnBy(p) ?? []); }
  /** Switched off in the middle of being seen, and what comes in its place is not ready: then it is as if it were still on. */
  private stays(e: Entry): boolean {
    if (this.hidden || !e.maker!.draw || e.off || !e.picture || e.blank !== 0) return false;
    if (e.wanted === this.image) return true;
    const size = (x: Entry) => { const { w, h } = this.size(x); return w * h; };
    const next = [...this.all.values()].filter(x => x !== e && !!x.maker?.draw && this.unready(x) && size(x) * 2 >= size(e)); if (!next.length) return false;
    const together = [...this.all.values()].filter(x => x !== e && !!x.maker?.draw && !isOff(x) && this.moments - x.moment <= SEEN).map(x => this.seenIn(x)).filter(l => l.has(e));
    return next.some(x => { if (!together.some(l => l.has(x))) return false; if (x.image !== this.image && !x.drawing) this.bring(x); return this.unready(x); });
  }
  /** The pictures that meet in the picture of this one, also through filters. */
  private seenIn(e: Entry): Set<Entry> {
    const out = new Set<Entry>(), todo = [e];
    while (todo.length) for (const d of madeOf(this.all, todo.pop()!, false)) for (const x of this.picturesIn(d)) if (x !== e && !out.has(x)) { out.add(x); if (shows(x.maker!).length) todo.push(x); }
    return out;
  }
  /** On these pins there was a picture, and now there is nothing. Whether it stays is seen when it is asked for. */
  private leave(e: Entry, before: Input): void {
    for (const k in before) { const v = before[k]; if (e.input[k] != null) e.left.delete(k); else if (e.made && isPicture(v) && leavesOf(v).some(p => this.drawnBy(p))) e.left.set(k, v); }
    if (e.left.size) e.input = { ...e.input, ...Object.fromEntries(e.left) };
  }
  private keepLeft(e: Entry): void {
    for (const [k, p] of e.left) {
      const all = leavesOf(p).flatMap(x => this.drawnBy(x) ?? []); let stay = !this.hidden && all.length > 0;
      for (const d of all) { if (!stay) break; if (d !== e) this.below(() => this.settle(d)); stay = isOff(d) ? !d.off : d.left.size > 0; }
      if (!stay) { e.left.delete(k); e.input = { ...e.input, [k]: null }; e.dirty = true; }
    }
  }
  /** Another picture came onto a pin and has nothing to show yet: the one before. */
  private instead(e: Entry, p: Picture, mips: boolean): { p: Picture; slot: string } | null {
    if (this.hidden) return null;
    let pin: string | undefined; for (const k in e.input) if (e.input[k] === p) { pin = k; break; }
    if (pin === undefined) return null;
    const old = e.shown.get(pin), next = this.drawnBy(p);
    if (old && next && next !== e && !(old.kind === 'scene' && this.drawnBy(old) === next)) {
      const l = leavesOf(old).filter(x => x.kind === 'scene').map(x => this.drawnBy(x));
      if (l.length && l.every(x => x?.picture && x.blank === 0 && x !== next)) { if (mips) next.mips = true; this.bring(next); if (this.unready(next)) { for (const x of l) x!.wanted = this.image; return { p: old, slot: `${e.key}#${pin}` }; } }
    }
    // Another file on the same pin, as from a folder of pictures: while it is read, the one before. What cannot be read says so at once.
    if (old?.kind === 'image' && p.kind === 'image' && old.file !== p.file) { let wrong = false; if (!this.leaf(p, () => { wrong = true; }) && !wrong) return { p: old, slot: e.key }; }
    e.shown.set(pin, p); return null;
  }
  /** Any picture value, ready to be read. */
  private opens = false; // An image that `see` looked for is still on its way: who reads it is not ready.
  private see(p: Picture, slot: string, mips: boolean, say: Say): Texture | null {
    if (p.kind === 'scene') { const e = this.all.get(`${p.run}/${p.node}`); if (e?.maker?.draw) { if (mips) e.mips = true; return this.bring(e); } }
    if (mixed(p)) return this.mix(p, slot, mips, say);
    let wrong = false; const from = this.leaf(p, x => { wrong = true; say(x); });
    if (!from) { if (p.kind === 'image' && !wrong) this.opens = true; return null; }
    let s = this.leaves.get(from.texture);
    // For later: a piece in each image.
    if (this.hidden && p.kind === 'image' && s?.seen !== from.texture.version && !this.sender.send([from.texture])) { this.opens = true; return null; }
    if (s && (s.width !== from.width || s.height !== from.height || mips && !s.target.texture.generateMipmaps)) { this.targets.give(s.target); this.leaves.delete(from.texture); s = undefined; }
    if (!s) {
      const target = this.targets.take(from.width, from.height, { mips });
      this.leaves.set(from.texture, s = { target, texture: target.texture, width: from.width, height: from.height, touched: 0, used: 0, seen: -1, get version() { return this.touched; }, ...((p.kind === 'film' || from.opaque) && { opaque: true as const }) });
    }
    const v = from.texture.version;
    if (s.seen !== v) { this.pass.take(from.texture, s.target); if (p.kind === 'image') from.texture.dispose(); // The card needs only the copy.
      if (s.target.texture.generateMipmaps) this.mip(s.target); s.seen = v; s.touched = ++this.clock; }
    s.used = performance.now();
    return s;
  }
  private leaf(p: Picture, say: Say): Texture | null {
    try { const t = this.o.leaf?.(p, this.now, say) ?? null; return t && t.width > 0 && t.height > 0 ? { ...t, ...within(t.width, t.height) } : null; } catch (e) { say(words(e)); return null; }
  }
  /** Several pictures over each other, by the rules of a screen: each whole and in the middle; a mix is added, so there is no dark moment in it. */
  private mix(p: Picture, slot: string, mips: boolean, say: Say): Texture | null {
    let many = 0, touched = 0, w = 0, h = 0, coming = false, filled = false;
    const got = new Map<Picture, Texture | null>(), looked = new Set<Picture>(), sheets = new Map<Picture, THREE.WebGLRenderTarget>(), given: unknown[] = [];
    const broken = () => say('A part of this picture is broken. That part is not shown.');
    const look = (q: Picture | null, deep: number): void => {
      if (!q || looked.has(q)) return;
      if (deep > DEEP || ++many > MANY) { say('This mix is too large: a part of it is not shown.'); return; }
      looked.add(q);
      if (mixed(q)) { const { parts, wrong } = partsOf(q); if (wrong) broken(); for (const x of parts) look(x.picture, deep + 1); if (q.kind === 'fill' && !wrong) filled = true; }
      else { const t = this.see(q, slot, false, say); got.set(q, t); given.push(t, this.stamp(t)); if (!t) coming = true; else { touched = Math.max(touched, this.stamp(t)); if (t.width * t.height > w * h) { w = t.width; h = t.height; } } }
    };
    look(p, 0);
    if (!w) { if (coming && !filled) return null; [w, h] = p.kind === 'fill' ? [32, 18] : [960, 540]; }
    let s = this.mixes.get(slot);
    if (s && (s.width !== w || s.height !== h || s.target.texture.generateMipmaps !== mips)) { this.targets.give(s.target); s = undefined; }
    if (!s) { const target = this.targets.take(w, h, { mips }); this.mixes.set(slot, s = { target, texture: target.texture, width: w, height: h, touched: -1, used: 0, seen: 0, get version() { return this.touched; } }); }
    s.used = performance.now();
    if (s.p === p && s.of?.length === given.length && given.every((x, i) => x === s!.of![i])) return s;
    const draw = (q: Picture, into: THREE.WebGLRenderTarget, deep: number): void => {
      this.pass.clear(into);
      if (deep > DEEP) return;
      const put = (x: Picture | null, amount: number, add: boolean, move: THREE.Matrix3 | null) => {
        if (!x || !looked.has(x) || !(amount > VISIBLE)) return;
        const a = Math.min(1, amount), to = new THREE.Matrix3();
        if (x.kind === 'fill') { const c = colourOf(x.colour); if (c) this.pass.lay(c, a, move ?? to, add, into); return; }
        let t = got.get(x) ?? null;
        // A part that is a mix itself has a sheet of its own first (one, also when it comes again), or fading it would show what lies under it.
        if (mixed(x)) { let step = sheets.get(x); if (!step) { sheets.set(x, step = this.targets.step(w, h)); draw(x, step, deep + 1); } t = { texture: step.texture, width: w, height: h }; }
        if (!t) return;
        const k = Math.min(w / t.width, h / t.height); to.set(t.width * k / w, 0, 0, 0, t.height * k / h, 0, 0, 0, 1);
        this.pass.lay(t.texture, a, move ? to.premultiply(move) : to, add, into);
      };
      const { parts } = partsOf(q);
      if (q.kind === 'mix') { const none = (x: unknown) => isPicture(x) && !!this.drawnBy(x) && this.unready(this.drawnBy(x)!), a = none(q.a), b = none(q.b), k = a === b || !isPicture(q.a) || !isPicture(q.b) ? share(q.amount) : a ? 1 : 0; /* From one that is there to one that is not yet: it stays with the first. */ if (isPicture(q.a)) put(q.a, 1 - k, false, null); if (isPicture(q.b)) put(q.b, k, true, null); }
      else if (q.kind === 'stack') for (const x of parts) put(x.picture, x.opacity, false, null);
      // Seen from above, around the middle: a thousand stands for the height of the picture.
      else if (q.kind === 'placed') { const m = matrixOf(q.transform); if (m && parts[0]) put(parts[0].picture, 1, false, new THREE.Matrix3().set(m[0]!, -m[8]! * h / w, m[12]! * h / 500 / w, -m[2]! * w / h, m[10]!, -m[14]! / 500, 0, 0, 1)); }
      else put(q, 1, false, null);
    };
    draw(p, s.target, 0);
    if (mips) this.mip(s.target);
    s.p = p; s.of = given; s.touched = Math.max(++this.clock, touched);
    return s;
  }

  private forCanvas(e: Entry, p: Value | undefined, say: Say): ReturnType<Ctx['image']> {
    const t = this.read(e, p, false, say);
    if (!t || !isPicture(p)) return null;
    // A film or an image already stands in the page: the card is not asked.
    if (p.kind === 'film' || p.kind === 'image' || p.kind === 'live') { const l = this.leaf(p, say), i: unknown = l?.texture.userData.upright ?? l?.texture.image; /* `upright`: the picture of a bitmap that lies upside down. */ if (l && (i instanceof HTMLVideoElement || i instanceof HTMLImageElement || i instanceof HTMLCanvasElement || i instanceof ImageBitmap)) return { image: i, x: 0, y: 0, width: (i as HTMLVideoElement).videoWidth || (i as HTMLImageElement).naturalWidth || i.width, height: (i as HTMLVideoElement).videoHeight || (i as HTMLImageElement).naturalHeight || i.height }; }
    const c = this.r.domElement;
    if (this.o.ownCanvas && (c.width < t.width || c.height < t.height)) { this.r.setPixelRatio(1); this.r.setSize(Math.max(c.width, t.width), Math.max(c.height, t.height), false); }
    const k = Math.min(1, c.width / t.width, c.height / t.height), w = Math.max(1, Math.floor(t.width * k)), h = Math.max(1, Math.floor(t.height * k));
    this.show(t, 0, 0, w, h);
    return { image: c, x: 0, y: 0, width: w, height: h };
  }
  show(p: Texture | THREE.Texture, x: number, y: number, w: number, h: number): void {
    const r = this.r, c = r.domElement, was = r.getRenderTarget(), v = r.getViewport(new THREE.Vector4()), s = r.getScissor(new THREE.Vector4()), test = r.getScissorTest(), ratio = r.getPixelRatio();
    r.setRenderTarget(null); r.setScissorTest(false); r.setViewport(x / ratio, (c.height - y - h) / ratio, w / ratio, h / ratio);
    try { this.pass.copy('texture' in p ? p.texture : p, null); } finally { r.setViewport(v); r.setScissor(s); r.setScissorTest(test); r.setRenderTarget(was); }
  }
  private whole(scene: THREE.Object3D, camera: THREE.Camera, into: THREE.WebGLRenderTarget): void {
    const r = this.r, was = r.getRenderTarget(), auto = r.autoClear, c = r.getClearColor(new THREE.Color()), a = r.getClearAlpha();
    this.flat.setSize(into.width, into.height); this.flatUsed = performance.now();
    r.setRenderTarget(this.flat); r.autoClear = true; r.setClearColor(0, 0);
    try { r.render(scene, camera); } finally { r.setRenderTarget(was); r.autoClear = auto; r.setClearColor(c, a); }
    this.pass.copy(this.flat.texture, into);
  }

  // ── One image ──
  /** Everything of ours happens in here: the settings of the page's renderer are put back. */
  private work<T>(now: Now, or: T, f: () => T): T {
    if (this.lost || this.gl.isContextLost()) return or;
    const r = this.r, sm = r.shadowMap, target = r.getRenderTarget(), c = r.getClearColor(new THREE.Color()), a = r.getClearAlpha(), test = r.getScissorTest(), v = r.getViewport(new THREE.Vector4()), s = r.getScissor(new THREE.Vector4());
    const was = { autoClear: r.autoClear, toneMapping: r.toneMapping, toneMappingExposure: r.toneMappingExposure, outputColorSpace: r.outputColorSpace, sortObjects: r.sortObjects }, shadow = { enabled: sm.enabled, type: sm.type, autoUpdate: sm.autoUpdate }, reset = r.info.autoReset;
    // Asked twice for the same moment, nothing is made twice; but something that was not ready is looked at again.
    if (this.news || now.t !== this.now.t || now.seed !== this.now.seed || [...this.all.values()].some(e => e.waits || e.pending)) { this.image++; this.news = false; this.sender.begin(); }
    if (now.t !== this.now.t) this.moments++; this.now = { ...now };
    const began = performance.now();
    r.info.autoReset = false; if (reset) r.info.reset();
    const calls = r.info.render.calls, tris = r.info.render.triangles;
    Object.assign(r, { autoClear: true, toneMapping: THREE.NoToneMapping, toneMappingExposure: 1, outputColorSpace: THREE.SRGBColorSpace, sortObjects: true }); sm.enabled = true; sm.type = THREE.PCFShadowMap; sm.autoUpdate = true;
    if (this.fit) { if (now.t !== this.moment) { this.fit.image(began, this.spent, this.calm && this.even, this.drew, !!this.ext, this.still()); this.moment = now.t; this.spent = 0; this.calm = this.even = true; this.drew = false; } if (this.sender.busy) this.calm = false; }
    const programs = this.fit ? this.made() : 0; this.time();
    try { const got = f(); this.watch(); if (this.o.prepare) this.ahead(performance.now() - began); return got; } finally {
      if (this.fit) { this.calm &&= !this.sender.used && programs === this.made() && ![...this.all.values()].some(e => (e.waits || e.pending) && e.image === this.image); if (this.measures) this.askedCalm = this.calm; }
      if (this.measures) { this.gl.endQuery(this.ext!.TIME_ELAPSED_EXT); this.askedClock = this.clock; if (this.programs !== this.made()) this.programs = -1; } this.measures = false;
      for (const p of this.parts) p.end?.(!!this.o.prepare); this.targets.end(); if (this.graves.length) for (const m of this.graves.splice(0)) this.bury(m);
      Object.assign(r, was); Object.assign(sm, shadow); r.setClearColor(c, a); r.setRenderTarget(target); r.setViewport(v); r.setScissor(s); r.setScissorTest(test);
      this.numbers.calls = r.info.render.calls - calls; this.numbers.triangles = r.info.render.triangles - tris; r.info.autoReset = reset;
      if (this.fit) { this.gl.deleteSync(this.end); this.end = this.gl.fenceSync(this.gl.SYNC_GPU_COMMANDS_COMPLETE, 0); this.gl.flush(); }
      this.numbers.ms = performance.now() - began; this.spent += this.numbers.ms; this.sweep();
    }
  }
  /** Who only looks on, once those that it looks at stand where they are in this image. */
  private watch(): void {
    for (const e of this.all.values()) if (e.maker?.watches && e.image !== this.image && Object.values(e.input).some(v => [v].flat(2).some(r => isRef(r) && this.all.get(`${r.run}/${r.node}`)?.image === this.image))) this.alone(e, () => this.settle(e));
  }
  /** The card has not finished the last image yet. */
  private still(): boolean { return !!this.end && this.gl.getSyncParameter(this.end, this.gl.SYNC_STATUS) !== this.gl.SIGNALED; }
  private time(): void {
    const gl = this.gl, x = this.ext;
    if (!x) return;
    this.drowns = false;
    if (this.asked.length) {
      const late = performance.now() - this.askedAt;
      if (gl.getQueryParameter(this.asked.at(-1)!.q, gl.QUERY_RESULT_AVAILABLE)) this.answers(!gl.getParameter(x.GPU_DISJOINT_EXT)); else if (late > 10_000) this.answers(false); else this.drowns = late > NO_ANSWER;
      return; // Only one can run at a time: this image is free for a part that measures something of its own.
    }
    if (gl.getQuery(x.TIME_ELAPSED_EXT, gl.CURRENT_QUERY)) return; // The page measures itself.
    this.who = null; this.whoView = false; this.askedAt = performance.now(); this.programs = this.made(); this.begin(null, false);
  }
  /** The number of the newest program: a card that still loads one looks slow, and that says nothing about the next picture. */
  private made(): number { return (this.r.info.programs as { id: number }[]).at(-1)?.id ?? 0; }
  private begin(e: Entry | null, view: boolean): void { const q = this.gl.createQuery(); this.measures = !!q; if (q) { this.gl.beginQuery(this.ext!.TIME_ELAPSED_EXT, q); this.asked.push({ q, e, view, side: this.side }); } }
  /** What is drawn from here on is for this node. */
  private turn(e: Entry | null, view: boolean): void { this.who = e; this.whoView = view; if (!this.measures || this.asked.length > 400) return; this.gl.endQuery(this.ext!.TIME_ELAPSED_EXT); this.begin(e, view); }
  private answers(good: boolean): void {
    const gl = this.gl, by = new Map<Entry, { out?: number; view?: number }>(); let all = 0, side = 0;
    for (const { q, e, view, side: s } of this.asked.splice(0)) { if (good) { const ms = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6; all += ms; if (s) side += ms; if (e) { const x = by.get(e) ?? {}, k = view ? 'view' : 'out'; x[k] = (x[k] ?? 0) + ms; by.set(e, x); } } gl.deleteQuery(q); }
    if (!good) return;
    this.numbers.gpu = all; let mine = 0;
    // Each drawing by itself: with the author's window open a node is drawn twice, and that alone is no reason to stop it.
    for (const [e, times] of by) for (const k of ['out', 'view'] as const) {
      const real = times[k]; if (real === undefined) continue;
      const ms = this.o.cost?.(e.key, real) ?? real, g = e.guards[k]; all += ms - real; if (k === 'out' && e.can) mine += ms;
      if (this.clocked) { const s = [performance.now(), ms, k === 'view'] as const, l = this.clocked.get(e); if (l) l.push(s); else this.clocked.set(e, [s]); }
      if (!(k === 'view' ? e.view : e.picture) || g.heavy) continue;
      // The first picture of a node, or one with new shaders, only makes us look again.
      if (this.programs < 0 || !g.measured) { g.measured = true; g.slow = ms > TOO_HEAVY && this.programs >= 0; continue; }
      if (ms > FAR_TOO_HEAVY || ms > TOO_HEAVY && g.slow) {
        g.slow = false; g.heavy = { clock: this.askedClock, until: performance.now() + Math.min(60, 2 ** ++g.tries) * 1000,
          text: `Too heavy: the graphics card needed ${ms < 1000 ? `${Math.round(ms / 10) * 10} ms` : `${(ms / 1000).toFixed(1)} s`} for one picture. Its last picture stays. It is tried again when an input changes: fewer copies, less detail or a smaller picture help.` };
      } else if (!(g.slow = ms > TOO_HEAVY)) g.tries = 0;
    }
    if (this.programs >= 0 && this.askedCalm) this.fit?.card(this.askedAt, all - side, mine);
  }
  /** Not drawn now: the page does not want it; it was too heavy, and nothing changed since; or the card is still busy with its last picture. */
  private stopped(e: Entry, view: boolean): boolean {
    const no = this.o.aside?.(e.key, e.input);
    e.aside = !!no;
    if (no) { e.saidDraw = e.said.some(s => s.text === no) ? [] : [{ text: no }]; return true; }
    const g = view ? e.guards.view : e.guards.out;
    if (g.heavy) { if (performance.now() < g.heavy.until || Math.max(this.newest(e), view ? e.looked : 0) <= g.heavy.clock) return true; g.heavy = null; }
    if (this.drowns && this.asked.some(a => a.e === e)) { e.waits = true; return true; }
    return false;
  }
  /** When this node, or any that it reads, was told something new. */
  private newest(e: Entry, seen = new Set<Entry>()): number {
    if (seen.has(e)) return 0;
    seen.add(e); let n = e.told;
    const go = (key: Key) => { const d = this.all.get(key); if (d) n = Math.max(n, this.newest(d, seen)); };
    for (const r of [...e.reads, ...e.drawReads]) if (r.key !== undefined) go(r.key); else for (const p of leavesOf(r.p!)) if (p.kind === 'scene') go(`${p.run}/${p.node}`);
    return n;
  }
  /** What nobody asked for since some seconds gives back the graphics card. Who prepares keeps it until the card is full; then goes first what was seen longest ago. */
  private sweep(): void {
    const t = performance.now(), keep = this.o.prepare;
    if (t - this.swept < SWEEP_MS) return;
    this.swept = t;
    const files = new Set<string>(), old = (x: number) => t - x > KEEP_MS;
    for (const e of this.all.values()) {
      if (!keep || isCode(e)) { if ((e.made || e.picture) && old(e.asked)) this.free(e); }
      // The large sheets are drawn again quicker than they are missed.
      else if (e.picture && old(e.asked) && !e.self) { for (const p of [e.picture, e.view]) this.targets.give(targetOf(p)); e.picture = e.view = null; e.drawn = e.drawnView = 0; }
      if (keep) for (const k in e.input) { const v = e.input[k]; if (isPicture(v)) for (const p of leavesOf(v)) if (p.kind === 'image') { const l = this.leaf(p, quiet), s = l && this.leaves.get(l.texture); if (s) s.used = t; } }
    }
    if (keep && this.bytes.all > keep.bytes * OVER) for (const e of [...this.all.values()].filter(e => e.made && old(e.asked)).sort((a, b) => a.asked - b.asked)) { this.free(e); this.keepFiles(); if (this.bytes.all <= keep.bytes * OVER) break; }
    for (const e of this.all.values()) for (const f of e.files) files.add(f);
    for (const m of [this.leaves, this.mixes, this.looks] as Map<unknown, Shown>[]) for (const [k, s] of m) if (old(s.used)) { m.delete(k); this.targets.give(s.target); }
    this.files.keep(files); this.targets.sweep(); if (this.flat.width > 1 && old(this.flatUsed)) this.flat.setSize(1, 1);
  }
  private keepFiles(): void { const files = new Set<string>(); for (const e of this.all.values()) for (const f of e.files) files.add(f); this.files.keep(files); }

  // ── Beforehand (ahead.ts) ──
  /** What is made ready just now though it is switched off: it is brought up to date as if it were on, and nobody hears of it. */ private hidden: Set<Entry> | null = null;
  /** What these gave then: for everybody else they give nothing. */ private readonly held2 = new Map<Entry, unknown>();
  /** Ready, by who shows it and what: with all that belongs to it. */ private readonly ready = new Map<string, { root: Entry; of: Set<Entry> }>();
  /** Nodes came, went or were let go: there may be something to make ready. */ private shape = true;
  private plan: Generator<void> | null = null; private rests = 0;
  /** The flat layers that are one switch away when a piece opens: the driver stands still for 30 to 50 ms when each is drawn for the first time. So they count as not ready, and that happens behind the loading picture; but nobody waits longer for it than this. */
  private readonly first = new Map<string, Key>(); private firstTill = NaN;
  private ahead(ms: number): void {
    // First what is seen. On a slow PC only sometimes.
    this.rests++; if (this.drowns || ms > 10 && this.rests % 6 && !Number.isNaN(this.firstTill) || !this.plan && (!this.shape || this.rests % 30 && !this.room())) return;
    if ([...this.all.values()].some(e => (e.waits || e.pending) && e.image === this.image)) return;
    if (!this.plan) { this.shape = false; this.plan = this.steps(); }
    this.even = false; this.side = true; this.turn(null, false); this.sender.begin();
    try { if (this.plan.next().done) this.plan = null; } catch { this.plan = null; this.deep = 0; this.r.setRenderTarget(null); } finally { this.side = false; }
  }
  /** What is begun may go a little further: half ready it only takes room. */
  private room(begun = false): boolean { const free = this.bytes.all < this.o.prepare!.bytes * (begun ? OVER : 1); if (!free) this.shape = true; return free; }
  private *steps(): Generator<void> {
    // One switch away from being seen comes before two: what is off in a picture that is off itself can wait.
    const jobs: Generator<'wait' | void>[] = [], later: Generator<'wait' | void>[] = [], roots = [...this.all.values()].filter(e => e.maker?.ahead).sort((a, b) => +isOff(a) - +isOff(b));
    for (const root of roots) for (const top of [...(isOff(root) ? [null] : []), ...hiddenIn(this.all, root)]) {
      const name = `${root.key} ${top?.key ?? ''}`; if (this.ready.has(name)) continue; if (Number.isNaN(this.firstTill) && top && !isOff(root) && root.maker!.use === 'artlux/renderer-2d@1') this.first.set(name, root.key); (top && isOff(root) ? later : jobs).push(this.job(root, top, name));
    }
    if (Number.isNaN(this.firstTill)) this.firstTill = performance.now() + FIRST_MS; else this.first.clear();
    jobs.push(...later);
    // The driver makes a large shader for seconds, and several beside each other: who waits for it lets the next one begin.
    for (const open: Generator<'wait' | void>[] = []; open.length || jobs.length;) {
      while (open.length < BESIDE && jobs.length && this.room()) open.push(jobs.shift()!);
      if (!open.length) return;
      const g = open.shift()!, n = g.next(); if (!n.done) { if (n.value === 'wait') open.push(g); else open.unshift(g); }
      yield;
    }
    // Pictures that are wired somewhere and were never seen.
    for (const e of [...this.all.values()]) for (const k in e.input) { const v = e.input[k]; if (!isPicture(v) || !e.maker?.draw) continue; for (const p of leavesOf(v)) if (p.kind === 'image') { let l = this.leaf(p, quiet); for (let n = 0; !l && n < 300; n++) { yield; l = this.leaf(p, quiet); } if (l && !this.leaves.has(l.texture) && this.room()) { this.see(p, '', false, quiet); yield; } } }
  }
  /** One thing that is not seen, ready with all that belongs to it: a little in each image. `wait`: nothing to do until a file or a shader is there. */
  private *job(root: Entry, top: Entry | null, name: string): Generator<'wait' | void> { yield* this.bit(root, top, name); this.first.delete(name); }
  private *bit(root: Entry, top: Entry | null, name: string): Generator<'wait' | void> {
    const of = new Set(madeOf(this.all, top ?? root, !!top)); of.add(root); if (root !== top) for (const e of isOff(root) ? madeOf(this.all, root, false) : []) of.add(e);
    // Some files are on their way at once. One after the other, a scene of forty models waited for forty rounds.
    for (let left = [...of]; left.length;) {
      const late: Entry[] = []; let k = 0;
      while (k < left.length && late.length < FILES) { if (!this.room(true)) return; const e = left[k++]!, t = performance.now(); if (this.quietly(of, () => this.settle(e)).has(e)) late.push(e); if (performance.now() - t > 1) break; }
      const waits = late.length === FILES || k === left.length && late.length > 0; left = [...late, ...left.slice(k)]; if (left.length) yield waits ? 'wait' : undefined;
    }
    for (;;) {
      if (this.all.get(root.key) !== root || top && this.all.get(top.key) !== top || !this.room(true)) break;
      let done = false as boolean | 'wait'; const wait = this.quietly(of, () => {
        this.settle(root); if (top) this.settle(top); if (!root.made) { done = true; return; }
        const m = root.maker!;
        done = this.guarded(root, '', () => m.ahead!(root.ctx, root.state, root.input, top ? top.given == null ? [] : [top.given] : null, name, all => this.sender.send(all) && !this.sender.used)) ?? true;
      });
      if (done === true && !wait.size) { this.ready.set(name, { root, of }); break; }
      yield done === 'wait' || wait.size ? 'wait' : undefined;
    }
  }
  /** Brings these up to date as if all were switched on. Gives those that still wait for a file. */
  private quietly(of: Set<Entry>, f: () => void): Set<Entry> {
    const mine = [...of].filter(e => e.image !== this.image || e.off), wait = new Set<Entry>(), was = mine.map(e => e.touched);
    for (const e of mine) { e.image = -1; if (isOff(e)) { e.given = this.held2.get(e) ?? null; e.off = false; } }
    const before = this.hidden; this.hidden = new Set(of);
    try { f(); } finally {
      this.hidden = before;
      mine.forEach((e, k) => {
        if (e.pending) { e.pending = false; e.dirty = true; wait.add(e); } e.waits = false; e.said = []; e.saidDraw = [];
        if (isOff(e)) { this.held2.set(e, e.given); e.given = null; e.off = true; e.touched = was[k]!; e.image = -1; }
      });
    }
    return wait;
  }

  pictures(keys: Key[], now: Now): Map<Key, Texture> {
    const out = new Map<Key, Texture>();
    return this.work(now, out, () => {
      for (const k of keys) {
        const v = k.endsWith(VIEW), id = v ? k.slice(0, -VIEW.length) : k, e = this.all.get(id);
        if (!e?.maker?.draw) continue;
        const t = this.alone(e, () => this.bring(e, v ? this.views.get(id) ?? null : null)) ?? (v ? e.view : e.picture);
        if (t) out.set(k, t);
      }
      return out;
    });
  }
  /** Whatever goes wrong with one node never takes the pictures of the others. */
  private alone<T>(e: Entry, f: () => T): T | null {
    try { return f(); } catch (x) { this.deep = 0; this.r.setRenderTarget(null); e.drawn = e.drawnView = 0; e.saidDraw = [{ text: `Its picture could not be drawn: ${words(x)}` }]; return null; }
  }
  entities(refs: Value, now: Now): THREE.Object3D[] {
    const part = this.parts.find(p => p.hang);
    if (!part) return [];
    return this.work<THREE.Object3D[]>(now, [], () => {
      const list = (Array.isArray(refs) ? refs : [refs]).filter(isRef), name = list.map(r => `${r.run}/${r.node}`).join(), got: unknown[] = [], said = new Map<Key, string[]>();
      for (const r of list) { const e = this.all.get(`${r.run}/${r.node}`); if (e) { this.alone(e, () => this.settle(e)); if (e.given != null) got.push(e.given); } }
      // Said for as long as that list is asked for, and by the node that it is about: it may lie deep in a group.
      for (const [k, x] of this.atTable) if (x.image < this.image - 1) this.atTable.delete(k);
      this.atTable.set(name, { image: this.image, said });
      return part.hang!(got, name, this.now, (thing, text) => { const k = this.givers.get(thing as object) ?? this.givers.get(got[0] as object); if (k) said.set(k, [...said.get(k) ?? [], text]); });
    });
  }
  private readonly lookSlots = new Map<Picture, number>(); private lookImage = -1;
  look(ref: Value, size: number, now: Now): Texture | null {
    return this.work<Texture | null>(now, null, () => {
      const s = Math.min(1024, Math.max(16, Math.round(size)));
      if (isPicture(ref)) {
        // Two in one image are two pictures: the first is still to be shown when the second is made.
        if (this.lookImage !== this.image) { this.lookImage = this.image; this.lookSlots.clear(); }
        let k = this.lookSlots.get(ref); if (k === undefined) this.lookSlots.set(ref, k = this.lookSlots.size);
        try { return this.see(ref, `look ${k}`, false, quiet); } catch { this.deep = 0; return null; }
      }
      if (!isRef(ref)) return null;
      const id = `${ref.run}/${ref.node}`, e = this.all.get(id), draw = this.parts.map(p => p.look?.[ref.of]).find(Boolean);
      if (!e || !draw) return null;
      this.alone(e, () => this.settle(e));
      if (e.given == null) return null;
      const name = `${id}@${s}`;
      let k = this.looks.get(name);
      if (!k) { const target = this.targets.take(s, s); this.looks.set(name, k = { target, texture: target.texture, width: s, height: s, touched: -1, used: 0, seen: 0, get version() { return this.touched; } }); }
      k.used = performance.now();
      if (k.touched < e.touched) {
        e.drawing = true; e.waits = false;
        try { this.guarded(e, 'It could not be shown', () => draw(e.ctx, e.given, k!.target, this.now)); } finally { e.drawing = false; }
        if (!e.waits) k.touched = Math.max(++this.clock, e.touched);
      }
      return k;
    });
  }
  view(key: Key, view: View | null): void { const e = this.all.get(key); if (e) { e.drawnView = 0; e.looked = ++this.clock; } if (view) this.views.set(key, view); else { this.views.delete(key); if (e) { this.targets.give(targetOf(e.view)); e.view = null; /* What stopped that window, or made it wait, says nothing about the picture itself. */ if (e.guards.view.heavy && e.waits) { e.waits = false; e.drawn = 0; this.news = true; } e.guards.view = guard(); } } }

  // ── Fingers ──
  tap(key: Key, at: Point, kind: Finger, finger: number): boolean {
    const view = key.endsWith(VIEW); if (view) key = key.slice(0, -VIEW.length);
    const id = `${key} ${finger}`, was = this.held.get(id), ask = (to: Key, at: Point, kind: Finger): boolean => {
      const e = this.all.get(to);
      if (!e?.made || !e.maker?.tap) return false;
      e.ctx.view = view ? this.views.get(to) ?? null : null;
      try { return this.guarded(e, 'A touch went wrong', () => e.maker!.tap!(e.ctx, e.state, e.input, at, kind, finger)) ?? false; } finally { e.ctx.view = null; }
    };
    if (kind === 'down') {
      // Its up was lost: what it held is let go, or it would stay down for ever.
      if (was) { this.held.delete(id); ask(was.to, was.at, 'cancel'); }
      return this.reach(key, at, (to, at, way) => { if (!ask(to, at, 'down')) return false; this.held.set(id, { to, at, way }); return true; });
    }
    if (!was) return false;
    if (kind !== 'move') this.held.delete(id);
    // It keeps the picture that it came down on, also where another lies over it by now.
    const now = kind === 'cancel' ? undefined : this.follow(key, at, was.way); if (now) was.at = now;
    // Beside that picture there is no place on it: it only learns that the finger is gone.
    return !now && kind === 'move' || ask(was.to, was.at, now ? kind : 'cancel');
  }
  /** Which picture a finger holds in a picture that a node shows. */
  private readonly inner = new Map<string, Key>(); private nested = 0;
  /** A finger on a picture that a node shows somewhere (*DrawPicture*). A ring of pictures ends by itself. */
  private into(e: Entry, p: Value | undefined, at: Point, kind: Finger, finger: number): boolean {
    if (this.nested > 8) return false;
    const id = `${e.key} ${finger}`, was = this.inner.get(id), go = (key: Key, at: Point, kind: Finger): boolean => { this.nested++; try { return this.tap(key, at, kind, finger); } finally { this.nested--; } };
    const frame = isPicture(p) && p.kind !== 'scene' && mixed(p) ? this.sizeOf(p) : null;
    const all = !isPicture(p) ? [] : p.kind === 'scene' ? [{ key: `${p.run}/${p.node}`, at }] : frame ? under(p, at, frame, x => this.sizeOf(x)).flatMap(x => (x.picture.kind === 'scene' ? [{ key: `${x.picture.run}/${x.picture.node}`, at: x.at }] : [])) : [];
    if (kind === 'down') { if (was) go(was, at, 'cancel'); this.inner.delete(id); return all.some(x => { if (!go(x.key, x.at, 'down')) return false; this.inner.set(id, x.key); return true; }); }
    if (was === undefined) return false;
    if (kind !== 'move') this.inner.delete(id);
    const now = all.find(x => x.key === was);
    return !now && kind === 'move' || go(was, now?.at ?? at, now ? kind : 'cancel');
  }
  /** The pictures under a finger, through filters and mixes, and where on them: `ask` gets the one that is asked first first, until one takes it.
   *  Each node once at each place, no ring twice, and a bounded number of steps: the ways through the wires can double with every node. */
  private reach(root: Key, at: Point, ask: (to: Key, at: Point, way: Step[]) => boolean): boolean {
    const left = { n: STEPS }, been = new Set<string>(), way: Step[] = [], on = new Set<Key>();
    const go = (key: Key, at: Point): boolean => {
      const e = this.all.get(key), name = `${key} ${placeOf(at)}`;
      if (!e?.maker || e.off || on.has(key) || on.size >= DEEPEST || been.has(name) || --left.n < 0) return false;
      been.add(name);
      if (e.maker.tap) return ask(key, at, [...way]);
      if (e.maker.use === MASK && this.masked(e, at, left)) return false;
      on.add(key);
      try { return this.next(e, at).some(t => this.on(e, t, left).some(x => { way.push(x.step); try { return go(x.step.to, x.at); } finally { way.pop(); } })); } finally { on.delete(key); }
    };
    return go(root, at);
  }
  /** Where a finger that came down that way is now. Null: beside that picture, or the way is gone. */
  private follow(key: Key, at: Point, way: Step[]): Point | null {
    for (const s of way) {
      const e = this.all.get(key); if (!e || e.off) return null;
      const t = this.next(e, at).find(t => t.pin === s.pin), x = t && this.on(e, t, { n: STEPS }, s.part).find(x => x.step.to === s.to);
      if (!x) return null;
      key = s.to; at = x.at;
    }
    return this.all.get(key)?.off === false ? at : null;
  }
  private next(e: Entry, at: Point): Through[] {
    const m = e.maker!; if (!m.draw) return [];
    const pins = shows(m), f = THROUGH[m.use]; if (!f) { const pin = pins.find(p => isPicture(e.input[p])); return pin ? [{ pin, at }] : []; }
    const { w, h } = this.size(e), other = pins[1] ? this.sizeOf(e.input[pins[1]]) : null; return f(e.input, at, w / h, other ? other.w / other.h : w / h);
  }
  /** The nodes under a place on a pin. */
  private on(e: Entry, { pin, at }: Through, left: { n: number }, want?: string): { step: Step; at: Point }[] {
    const p = e.input[pin]; if (!isPicture(p)) return [];
    if (p.kind === 'scene') return [{ step: { pin, part: '', to: `${p.run}/${p.node}` }, at }];
    const frame = mixed(p) ? this.sizeOf(p) : null; if (!frame) return [];
    return under(p, at, frame, x => this.sizeOf(x), want, left).flatMap(x => x.picture.kind === 'scene' ? [{ step: { pin, part: x.part, to: `${x.picture.run}/${x.picture.node}` }, at: x.at }] : []);
  }
  /** Is it hidden there by the picture on Mask? Not asked by its own picture: what is invisible for other reasons can be touched. */
  private masked(e: Entry, at: Point, left: { n: number }): boolean {
    left.n -= STEPS / 8; // The card is asked and waited for.
    const p = e.input.Mask, t = !isPicture(p) ? null : this.drawnBy(p)?.picture ?? (mixed(p) ? this.mixes.get(this.slot(e, p)) : this.leaves.get(this.leaf(p, quiet)?.texture as THREE.Texture)), from = targetOf(t ?? null);
    let k = 0;
    if (from && !this.lost && !this.gl.isContextLost()) {
      const { w, h } = this.size(e), wide = from.width / from.height, by = Math.min(1, wide * h / w), px = new Uint8Array(4), to = (v: number, n: number) => Math.min(n - 1, Math.max(0, Math.floor(v * n)));
      this.r.readRenderTargetPixels(from, to(at.x * by / 1000 / wide + 0.5, from.width), to(0.5 - at.y * by / 1000, from.height), 1, 1, px);
      k = (px[0]! * 0.2126 + px[1]! * 0.7152 + px[2]! * 0.0722) / 255;
    }
    return !((e.input.Invert === true ? 1 - k : k) > VISIBLE);
  }
  touch(object: THREE.Object3D, instance: number | undefined, kind: Finger, finger: number, at?: Point): boolean { return this.parts.some(p => p.touch?.(object, instance, kind, finger, this.now, at) ?? false); }

  changed(files: readonly string[]): void { this.news = true; for (const id of this.files.changed(files)) this.saved(id); }
  private saved(id: string): void { for (const e of this.all.values()) if (e.files.has(id)) { e.dirty = true; e.told = ++this.clock; } }
  /** One that was stopped is not waited for: a shader that was tried when it was stopped would hold up everybody who waits. */
  waiting(): Key[] { const l = [...this.all.values()].filter(e => (e.waits || e.pending) && !e.guards.out.heavy && !e.guards.view.heavy).map(e => e.key); return this.first.size && performance.now() < this.firstTill ? [...new Set([...l, ...this.first.values()])] : l; }
  said(): ReturnType<Drawer['said']> {
    const outs = this.outs, events = this.events; this.outs = []; this.events = [];
    return { outs, events, problems: [...this.all.values()].flatMap(e => {
      const l = [...e.said, ...e.saidDraw], more = (text: string | undefined) => { if (text && !l.some(s => s.text === text)) l.push({ text }); };
      if (!e.off) { more(e.guards.out.heavy?.text); if (this.views.has(e.key)) more(e.guards.view.heavy?.text); }
      for (const x of this.atTable.values()) x.said.get(e.key)?.forEach(more);
      return l.map(s => ({ key: e.key, ...s }));
    }) };
  }
  stats(): ReturnType<Drawer['stats']> { let nodes = 0, copies = 0; const sizes: Record<Key, number | string> = {}; for (const e of this.all.values()) if (e.made) { nodes++; copies += e.copies; if (e.off || !this.fit) continue; if (e.can && e.scale < 1) sizes[e.key] = e.scale; else if (e.whole && (this.fit.stuck || this.scale < 1)) sizes[e.key] = e.whole; } return { nodes, copies, sizes, ...this.numbers, textures: this.r.info.memory.textures, geometries: this.r.info.memory.geometries, bytes: this.bytes.all, preparing: !!this.o.prepare && (!!this.plan || this.shape && this.bytes.all < this.o.prepare.bytes) }; }
  /** Of each node: when it was drawn lately, and how long that took. Only while somebody asks. */
  private clocked: WeakMap<Entry, (readonly [at: number, ms: number, view: boolean])[]> | null = null;
  private clockedSince = 0;
  timing(on: boolean): void { if (on && !this.clocked) this.clockedSince = performance.now(); this.clocked = on ? this.clocked ?? new WeakMap() : null; }
  times(): DrawTimes | null {
    if (!this.clocked) return null;
    const now = performance.now(), nodes: DrawTimes['nodes'] = [];
    for (const e of this.all.values()) {
      if (!e.made || !(e.maker?.draw || e.maker?.computes)) continue;
      const l = this.clocked.get(e); while (l?.length && now - l[0]![0] > 1000) l.shift();
      // The piece's own picture; while only the author's view of it is drawn, that one.
      const own = l?.filter(x => !x[2]), of = own?.length ? own : l;
      // The card answers some images late: before it has had its time, no answer is not yet "not drawn".
      if (!of?.length && now - this.clockedSince < FIRST_ANSWER) continue;
      nodes.push([e.key, of?.length ? of.reduce((s, x) => s + x[1], 0) / of.length : null]);
    }
    return { card: !!this.ext, nodes };
  }
  dispose(): void {
    this.r.domElement.removeEventListener('webglcontextlost', this.gone); this.r.domElement.removeEventListener('webglcontextrestored', this.back);
    this.empty(); this.all.clear(); this.views.clear(); this.pass.dispose();
    for (const a of this.asked) this.gl.deleteQuery(a.q); this.asked = [];
  }
}
