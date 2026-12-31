// One frame: every node of every living run, once. Pure: the visit, the state and the project are only read.
import type { EvaluateFrame, FrameState, Input, NodeCtx, PhoneShown, PinSpec, Problem, PuckId, Run, Said, ShowWish, Value, Write } from '@artlux/ix-contracts';
import { ALL_RUNS, AWAKE, CHANNEL_NODE, COUNT, hasItems, HEAVY_RUNS, INDEX, indexOfEvent, KEY, MAX_COPIES, MAX_DEPTH, pageNamed, REGION_RUNS, RUN_CODES, RUN_PICTURES, SOUND_PLACE, stateOn, TRACKING_PICTURE } from '@artlux/ix-contracts';
import { alike } from './alike.ts';
import { aside } from './aside.ts';
import { allOf, BAD, convert, cut as first, fits, made, own, plain, takesList } from './convert.ts';
import { fedOf, feed, FEEDBACK, FLOCK, PARTICLES, TOUCH_PLACES, unsized } from './draw.ts';
import { pass } from './fade.ts';
import type { Shown } from './fade.ts';
import { GIVEN } from './given.ts';
import { chosenOf, MODEL_PARTS } from './parts.ts';
import { cmp, prepare } from './graphs.ts';
import type { Fast, GraphIx, NodeIx, Source } from './graphs.ts';
import { Ctx } from './ctx.ts';
import type { CtxHost } from './ctx.ts';
import { drawsIn, FIRST_LANE, follow, gathered, isLane, keepLanes, keysFor, lanesIn, markOf, MAX_SHOWN, placesOf, valuesAt } from './regions.ts';
import type { Had, LaneIndex, LaneView, RegionState, Row } from './regions.ts';
import { STEADY } from './library.ts';
import { askFor, refsOf, TO_SCREEN, toScreen } from './screen.ts';
import { channelNow } from './small.ts';
import { soundPlace } from './sound-fx.ts';
import { inside, settings, sideOf } from './size.ts';
import type { Place } from './size.ts';

/** Of the kind of this output, or of another one that it names. Not a list in a list: `list` there only says that there may be many. */
const gives = (v: Value | undefined, p: PinSpec): boolean => fits(v, p.kind) || p.also !== undefined && p.also.some(k => k !== 'list' && fits(v, k));
const BUTTON = 'artlux/button@1', DIAL = 'artlux/dial@1';

export const startFrame = (): FrameState => ({ t: 0, memory: {}, last: {}, draws: {} });

/** Nodes that left the document and are still remembered, for all runs together: hours of editing must not fill the state. */
const ABSENT = 200;

type Values = Record<string, Value>;
/** What is kept for a node: `m` is the node's own; `sig` says for which settings it was made. */
interface Kept { sig: string; m: unknown }
interface Live { run: Run; ix: GraphIx; place: Place; parent?: Live; puck?: PuckId; /** Its first frame: nothing older may be looked at. */ fresh: boolean; dt: number; begun: boolean;
  /** Runs that stand on a node of this one, and runs that an *Automata* of this one plays. */
  kids: Map<string, Live[]>; plays: Map<string, Live[]>;
  /** Its own node is worked out pin by pin (`lazy`), so its *In* is too; `weaves`: it is, or nodes of its graph are. */
  woven: boolean; weaves: boolean; /** Pins that went over the edge of a woven patch in this image. */ passed?: Map<NodeIx['ins'][number], Value>;
  /** 0 not computed, 1 being computed, 2 done. */
  is: Uint8Array; values: Values[]; had: (Had | undefined)[];
  /** Of a run of the visit: what is kept of it for the next image, and what was kept in the image before, when its graph is still the same. */
  keeps?: RunView; was?: RunView;
  /** 1: it gave the object of the image before. Only of a run with `was`. */
  same?: Uint8Array;
  /** `<run>/<node>` of each node; none in a lane. */
  keys: string[];
  /** It is a run of a ForEach or Repeat, or a block in one: the visit does not know it (regions.ts). */
  lane?: Lane }
interface Fire { pin: string; t: number; data?: Value }
interface Lane {
  index: number; row: Row; view: LaneView;
  /** The image before: what it remembered, for which settings, what it gave; and where each node of now stood there (null: at the same place). */
  old?: Row; sigs: string[]; was?: LaneView; at: number[] | null;
  /** What *In* gives. */
  given: Values;
  heard?: Map<NodeIx, Event[]>; /** What its nodes fired in this image. */ fires: [NodeIx, Fire][]; /** What leaves through *Out*. */ up: Fire[];
  /** FrameDelay and the like: read when all the others are done. */
  waits: NodeIx[];
  /** The node of a run of the visit that all of it stands in. */
  top: { run: number; node: string };
}
type Event = NodeCtx['events'][number];
const NO_KEYS: string[] = [], NOBODY = new Map<string, Live[]>(), NONE = Object.freeze([]) as unknown as Event[], NO_ONE = Object.freeze([]) as unknown as Value[], push = <K, V>(m: Map<K, V[]>, k: K, v: V) => { const l = m.get(k); if (l) l.push(v); else m.set(k, [v]); };

/** What a node had in the frame that gave these values. Only to do nothing twice: without it everything is the same, and slower. */
const had = aside<Values, Had>();
/** A run of the visit in one image, by the places of its nodes. A thousand words looked up in long tables cost more than what the nodes do. By the state itself, so a saved or changed one knows none:
 *  then the tables are asked, with the same answer. `rest`: nothing is remembered of nodes that are not in the document. */
interface RunView { ix: GraphIx; values: Values[]; had: (Had | undefined)[]; memory: (Kept | undefined)[]; draws: number[]; /** 1: with the same on its wires it needs not be asked. */ calm: Uint8Array }
const views = aside<FrameState, { runs: Map<number, RunView>; rest: boolean }>();
/** It looks at nothing but what comes over its wires: with the same on all of them it needs not be asked. */
const isPlain = (n: NodeIx): boolean => (n.kind === 'out' || n.kind === 'code' && !n.delay && !n.sized && n.use !== TO_SCREEN && (n.steady ??= STEADY.has(n.def!))) && !n.loop && !n.problems.length && n.ins.every(i => i.channel === undefined && !i.states && (i.from ?? []).every(s => !s.known && !s.node.loop));
/** Most of a piece rests in most images. What a thousand resting nodes cost is the memory they lie in, all over the place: so whether one rests is seen here, without opening the node, its pins or its wires. */
function fastOf(g: GraphIx): Fast {
  if (g.fast) return g.fast;
  const deps: number[] = [], at = new Int32Array(g.nodes.length + 1), plain = new Uint8Array(g.nodes.length);
  for (const n of g.nodes) { if (isPlain(n)) { plain[n.i] = 1; for (const d of new Set(n.ins.flatMap(i => i.from?.map(s => s.node.i) ?? []))) deps.push(d); } at[n.i + 1] = deps.length; }
  return g.fast = { order: Int32Array.from(g.order, n => n.i), plain, at, deps: Int32Array.from(deps) };
}
/** The names of the nodes of a run, made once: thousands of new words in each image cost more than most nodes. */
const named = new WeakMap<Run, { ix: GraphIx; keys: string[] }>();
const keysOf = (run: Run, ix: GraphIx): string[] => { let k = named.get(run); if (k?.ix !== ix) named.set(run, k = { ix, keys: ix.nodes.map(n => `${run.id}/${n.id}`) }); return k!.keys; };
/** The inputs of a node as they were evaluated, by what `values` holds for it: a filter has an input and an output of the same name. */
export const inputsOf = (values: Values): Values | undefined => had.get(values)?.in;
/** Lists that several wires made, by the wires and the run. */
const joins = new WeakMap<Source[], Map<number, { parts: Value[]; all: Value }>>();
/** The same start, visit, run, node and count always give the same number, whoever asks and in whatever order. */
function chance(start: number | undefined, visit: number, run: number, node: string, count: number): number {
  let h = 0x811c9dc5;
  const mix = (x: number) => { h = Math.imul(h ^ x, 0x01000193); h ^= h >>> 15; };
  if (start !== undefined) { mix(start); mix(-2); }
  // Above 32 bits only the lower ones count there: the others are mixed too, so that no two runs ever draw alike.
  mix(visit); mix(run); if (run > 0xffffffff) mix(Math.floor(run / 0x100000000)); for (let i = 0; i < node.length; i++) mix(node.charCodeAt(i)); mix(-1); mix(count);
  h = Math.imul(h ^ h >>> 16, 0x85ebca6b); h = Math.imul(h ^ h >>> 13, 0xc2b2ae35);
  return ((h ^ h >>> 16) >>> 0) / 0x100000000;
}

export const evaluateFrame: EvaluateFrame = (project, registry, visit, state, frame, probe) => {
  const { t } = frame, ix = prepare(project, registry);
  const values: Record<string, Values> = {}, memory: Record<string, unknown> = {}, draws: Record<string, number> = {};
  const problems: Problem[] = [], said = new Set<string>(), fired: (Input & { kind: 'fired' })[] = [], writes: Write[] = [], soft: Write[] = [], wishes: ShowWish[] = [], messages: Said[] = [];
  /** Each *Phone* that was asked, with its place. */
  const pages: { run: number; i: number; shown: PhoneShown | null }[] = [];
  // Two runs of one block have the same problem at the same place: the author sees it once.
  const say = (p: Problem) => { const k = `${p.part}|${p.node}|${p.text}`; if (!said.has(k)) { said.add(k); problems.push(p); } };
  let troubled = false;
  /** One line for a node in a thousand runs. A number in the text would make each of them another one. */
  const inLanes = new Map<string, NonNullable<Problem['runs']> & { last: number }>();
  const wrong = (l: Live, n: NodeIx, text: string, level: Problem['level'] = 'error', quiet?: true) => { troubled = true;
    if (l.lane) {
      const k = `${l.ix.path}|${n.id}|${text.replace(/\d+([.,]\d+)*/g, '#')}`, was = inLanes.get(k);
      if (was) { if (was.last !== l.run.id) { was.many++; was.last = l.run.id; } return; }
      const runs = { many: 1, first: l.lane.view.index, run: l.run.id, last: l.run.id }; inLanes.set(k, runs);
      problems.push({ level, text: `${n.name}: ${text}`, part: l.ix.path, node: n.id, runs, ...(quiet && { quiet }) });
      return;
    }
    say({ level, text: `${n.name}: ${text}`, part: l.ix.path, node: n.id, ...(quiet && { quiet }) }); };

  const glass = Object.values(project.room?.outputs ?? {}).find(o => o.kind === 'table'), table = glass?.kind === 'table' && glass.widthMm > 0 && glass.heightMm > 0 ? { width: glass.widthMm, height: glass.heightMm } : undefined;
  const ups = frame.ups ?? [], placed = frame.placed ?? [], resumed = frame.resumed === true;
  plain(frame.pucks); plain(frame.touches); plain(ups); plain(placed); plain(frame.waiting); plain(frame.screens); plain(frame.taken); plain(frame.objects); plain(frame.people); plain(frame.keys); plain(frame.phones); plain(frame.feeds);   // from here on nobody can change them

  // ---- orders: what starts from nothing, and the events of each node
  const fresh = new Set<number>(), events = new Map<string, Event[]>(), heads = new Map<string, NonNullable<NodeCtx['head']>>(), gaves = new Map<string, Values>();
  for (const o of frame.orders) {
    // The last word counts: a Start after the author's hand plays from the beginning.
    if (o.kind === 'event') { heads.delete(`${o.run}/${o.node}`); push(events, `${o.run}/${o.node}`, { pin: o.pin, t: Math.min(o.t, t), ...(o.data !== undefined && { data: o.data }) }); }
    else if (o.kind === 'head') { if (Number.isFinite(o.at)) heads.set(`${o.run}/${o.node}`, { at: o.at, playing: o.playing === true }); }
    else if (o.kind === 'gave') gaves.set(`${o.run}/${o.node}`, { ...gaves.get(`${o.run}/${o.node}`), ...o.values });
    else if (o.kind === 'newVisit') { events.clear(); heads.clear(); gaves.clear(); fresh.add(0); }
    else if (o.kind === 'start') fresh.add(o.run);
  }

  // ---- the lanes of all frames: how many there are, and what the image before had
  const lanesBefore = lanesIn(state.last), laneIx: LaneIndex = { lanes: new Map(), frames: new Map(), fired: [] }, pressed = new Map<number, NonNullable<typeof frame.pressed>>();
  let nextLane = state.lanes ?? FIRST_LANE, laneRuns = 0, laneWork = 0, lanePictures = 0, laneCodes = 0, heavy = false;
  const laneGave = frame.orders.some(o => o.kind === 'gave' && isLane(o.run));
  for (const p of frame.pressed ?? []) push(pressed, p.run, p);

  /** A patch that is worked out as if its inside stood on the page: nobody waits for the whole of it (ix-contracts patches.ts). */
  const lazy = (l: Live, n: NodeIx): boolean => n.kind === 'block' && !l.lane && !n.loop && (n.woven === true || l.woven && (n.open ??= ix.open(l.ix.path, n.id)));
  // ---- the living runs, and how they hang together. A parent always has a smaller number than its child.
  const live = new Map<number, Live>(), earlier = views.get(state), runs = new Map<number, RunView>();
  for (const run of Object.values(visit.runs).sort((a, b) => a.id - b.id)) {
    const g = ix.graph(run.part);
    if (!g) { say({ level: 'error', text: `The project has no ${run.part}`, part: run.part }); continue; }
    const parent = run.parent === null ? undefined : live.get(run.parent), puck = run.puck ?? parent?.puck;
    const keys = keysOf(run, g), isNew = fresh.has(run.id) || !keys.some(k => Object.hasOwn(state.last, k)) && !Object.keys(state.last).some(k => k.startsWith(`${run.id}/`));
    const at = parent && run.node !== null && run.by === undefined ? parent.ix.byId.get(run.node) : undefined, woven = !!at && at.use === run.part && lazy(parent!, at);
    const l: Live = { woven, weaves: woven || g.weaves, run, ix: g, place: parent && run.node !== null ? inside(parent.place, run.node, run.part) : ix.root, ...(parent && { parent }), ...(puck !== undefined && { puck }), fresh: isNew, dt: Math.max(0, t - (isNew ? run.since : Math.max(run.since, state.t))), begun: false, kids: new Map(), plays: new Map(), is: new Uint8Array(g.nodes.length), values: new Array(g.nodes.length), had: new Array(g.nodes.length), keys };
    const old = earlier?.runs.get(run.id); if (old?.ix === g && !isNew) { l.was = old; l.same = new Uint8Array(g.nodes.length); }
    runs.set(run.id, l.keeps = { ix: g, values: l.values, had: l.had, memory: new Array(g.nodes.length), draws: new Array(g.nodes.length), calm: new Uint8Array(g.nodes.length) });
    live.set(run.id, l);
    if (run.by !== undefined) { const [r, node] = run.by.split('/'), owner = live.get(Number(r)); if (owner && node !== undefined) push(owner.plays, node, l); }
    else if (parent && run.node !== null) push(parent.kids, run.node, l);
  }

  /** The place of a node in the image before; -1: it was not there. */
  const spotOf = (l: Live, n: NodeIx): number => (l.lane!.at ? l.lane!.at[n.i]! : n.i);
  const last = (l: Live, n: NodeIx, key: string): Values | undefined => { if (l.fresh) return undefined; if (!l.lane) return l.was ? l.was.values[n.i] : state.last[key]; const i = spotOf(l, n); return i < 0 ? undefined : l.lane.was?.values[i]; };
  /** Was it there in the image before? What a lane gave is not in a save, but that it stood there is. */
  const there = (l: Live, n: NodeIx, before: Values | undefined): boolean => before !== undefined || !!l.lane?.old && spotOf(l, n) >= 0;
  const hadOf = (l: Live, n: NodeIx, before: Values | undefined): Had | undefined => { if (!before) return undefined; if (!l.lane) return l.was ? l.was.had[n.i] : had.get(before); const i = spotOf(l, n); return i < 0 ? undefined : l.lane.was?.had[i]; };
  const heardBy = (l: Live, n: NodeIx, key: string): Event[] | undefined => l.lane ? l.lane.heard?.get(n) : events.get(key);
  const fire = (l: Live, n: NodeIx, f: Fire): void => { if (l.lane) { l.lane.fires.push([n, f]); if (laneIx.fired.length < MAX_SHOWN) laneIx.fired.push({ run: l.run.id, node: n.id, pin: f.pin }); } else fired.push({ t: f.t, kind: 'fired', run: l.run.id, node: n.id, pin: f.pin, ...(f.data !== undefined && { data: f.data }) }); };
  const remember = (l: Live, n: NodeIx, key: string, m: unknown): void => { if (l.lane) l.lane.row.m[n.i] = m ?? null; else memory[key] = l.keeps!.memory[n.i] = { sig: n.sig, m } satisfies Kept; };
  const drew = (l: Live, n: NodeIx, key: string, count: number): void => { if (!l.lane) { draws[key] = l.keeps!.draws[n.i] = count; return; } const d = l.lane.row.d ??= new Array<number>(l.ix.nodes.length).fill(0); d[n.i] = count; };
  const drawnBy = (l: Live, n: NodeIx, key: string): number => { if (l.fresh) return 0; if (!l.lane) return (l.was ? l.was.draws[n.i] : state.draws[key]) ?? 0; const i = spotOf(l, n); return i < 0 ? 0 : l.lane.old?.d?.[i] ?? 0; };
  const held = (l: Live, n: NodeIx, key: string): Values => { const was = last(l, n, key), v: Values = {}; for (const p of n.outs) v[p.name] = still(was, p) ?? p.value ?? null; return v; };
  /** What stood on that output, if the node that stands there now could have given it. */
  const still = (was: Values | undefined, p: PinSpec): Value | undefined => { const v = own(was, p.name); return v === undefined || v === null || fits(v, p.kind) || Array.isArray(v) && takesList(p) ? v : undefined; };

  function channel(id: string, puck: PuckId | undefined, l: Live, n: NodeIx): Value {
    const c = own(project.channels, id);
    if (!c) { wrong(l, n, `the project has no channel ${id}`); return null; }
    const p = puck === undefined ? undefined : visit.pucks[puck];
    const v = c.of === 'table' ? own(visit.channels, id) ?? c.start : p?.here ? own(p.channels, id) ?? c.start : null;   // a puck that is not here has no channels
    plain(v);
    return v;
  }
  /** The settings of a node as they count where it stands. */
  const setOf = (l: Live, n: NodeIx): Values => n.sized ? settings(ix, project, l.place, n) : n.set;
  const from = (l: Live, s: Source): Value => s.known ? sideOf(setOf(l, s.node), s.pin) : l.weaves && l.is[s.node.i] !== 2 && (l.woven && s.node.kind === 'in' || lazy(l, s.node)) ? through(l, s) : need(l, s.node)[s.pin] ?? null;
  /** Over the edge of such a patch, one pin at a time: in from the node of the patch, or out from its *Out*. */
  const through = (l: Live, s: Source): Value => {
    if (s.node.kind === 'in') { const at = l.run.node === null ? undefined : l.parent?.ix.byId.get(l.run.node); return at && at.use === l.run.part ? pinOf(l.parent!, at, s.pin) : null; }
    const k = l.kids.get(s.node.id)?.[0], o = k?.ix.out;
    return o && s.node.outs.some(p => p.name === s.pin) ? pinOf(k!, o, s.pin) : null;
  };
  /** One pin of *Out*, or of the node of a patch: as `inputs` makes it. The same object as the image before when it says the same, so who reads it rests. */
  function pinOf(l: Live, n: NodeIx, name: string): Value {
    const i = n.ins.find(x => x.pin.name === name); if (!i) return null;
    if (!i.from && !i.states && i.channel === undefined) return i.value;
    let v = l.passed?.get(i);
    if (v !== undefined) return v;
    const r = arrives(l, n, i);
    if (i.from && i.from.length > 1) v = r;
    else {
      const c = r === null || r === undefined ? none(i.pin) : convert(one(l, n, i.pin, r), i.pin);
      if (c === BAD) wrong(l, n, `${i.pin.name} cannot use what arrives`);
      plain(v = c === BAD ? none(i.pin) : c);
    }
    const old = own(l.was?.had[n.i]?.in, name);
    if (old !== undefined && alike(old, v)) v = old;
    (l.passed ??= new Map()).set(i, v!);
    return v!;
  }
  /** Nothing arrives on a wire. For places that is an empty list: null stays the word for "nothing is wired", where a node must know (ParticleSystem). */
  const none = (pin: PinSpec): Value => pin.value ?? (pin.many && pin.kind === 'transform' ? NO_ONE : null);
  /** What arrived for the inputs made last, until `settled` has kept it. */
  let latest: Values | undefined, latestRaw: Value[] | undefined;
  const arrives = (l: Live, n: NodeIx, i: NodeIx['ins'][number]): Value => (i.from ? i.from.length > 1 ? joined(l, n, i.pin, i.from) : from(l, i.from[0]!) : i.states ? i.states.some(s => stateOn(visit, s, l.run.id)) : channel(i.channel!, i.puck ?? l.puck, l, n));
  /** `was`: what it had in the image before. When the same arrives, the same object is given. */
  function inputs(l: Live, n: NodeIx, was?: Had): Values {
    if (was?.raw && was.n === n) {
      let same = true, k = 0;
      for (let j = 0; j < n.ins.length; j++) { const i = n.ins[j]!; if ((i.from || i.states || i.channel !== undefined) && arrives(l, n, i) !== was.raw[k++]) { same = false; break; } }
      if (same) return was.in;
    }
    const v: Values = {}, raw: Value[] = [];
    let clean = true;
    for (const i of n.ins) {
      if (!i.from && !i.states && i.channel === undefined) { v[i.pin.name] = i.value; continue; }
      const r = arrives(l, n, i);
      raw.push(r);
      // What had something to say must say it again in the next image: it is looked at again.
      if (Array.isArray(r) && (r.length > MAX_COPIES || !takesList(i.pin))) clean = false;
      if (i.from && i.from.length > 1) { v[i.pin.name] = r; clean &&= joins.get(i.from)?.get(l.run.id)?.all === r; continue; }
      const c = r === null || r === undefined ? none(i.pin) : convert(one(l, n, i.pin, r), i.pin);
      if (c === BAD) clean = false;
      if (c === BAD) wrong(l, n, `${i.pin.name} cannot use what arrives`);
      plain(v[i.pin.name] = c === BAD ? none(i.pin) : c);
    }
    // A button whose words come over a wire, and there are none: not shown. Said here once, so whoever draws it or touches it knows it from Show.
    if ((n.use === BUTTON || n.use === DIAL) && !v.Text && n.ins.some(i => i.from && i.pin.name === 'Text')) v[n.use === DIAL ? 'Show Text' : 'Show'] = false;
    const old = was?.use === n.use ? was.in : undefined;
    latest = v; latestRaw = clean ? raw : undefined;
    if (old) {
      let same = Object.keys(old).length === n.ins.length;   // an edit may have taken one away
      for (const { pin: { name } } of n.ins) { const o = own(old, name); if (o !== undefined && alike(o, v[name])) v[name] = o; else same = false; }
      if (same) { was!.n = n; if (clean) was!.raw = raw; else delete was!.raw; return old; }
    }
    return Object.freeze(v);
  }
  /** Where one value is wanted, the first of a list; and never more than one can copy. */
  function one(l: Live, n: NodeIx, pin: PinSpec, v: Value): Value {
    if (!Array.isArray(v)) return v;
    if (!takesList(pin)) {
      // Things joined by a Cons are lists in a list.
      let x: Value = v, many = 0;
      while (Array.isArray(x)) { many ||= x.length > 1 ? x.length : 0; x = x[0] ?? null; }
      // One fault, said once: when even the first cannot be used, that is what `inputs` says.
      if (many && convert(x, pin) !== BAD) wrong(l, n, `${pin.name} takes one value: it uses the first of the ${many} that arrive`, 'warning');
      return x;
    }
    return v.length > MAX_COPIES && (!pin.many || pin.kind === 'list') ? long(l, n, pin, v) : v;
  }
  function long(l: Live, n: NodeIx, pin: PinSpec, v: Value[]): Value[] { wrong(l, n, `${pin.name} got ${v.length} values: it uses the first ${MAX_COPIES}`, 'warning'); return first(v); }

  /** Several wires on one input: all they give, as one list. What is nothing is left out, so the page of a puck that is not here leaves no hole. One wire that cannot be used does not silence the others. */
  function joined(l: Live, n: NodeIx, pin: PinSpec, wires: Source[]): Value {
    const all: Value[] = [], parts = wires.map(s => from(l, s)), known = l.lane ? undefined : joins.get(wires), was = known?.get(l.run.id), old = was?.parts.every((p, i) => p === parts[i]) ? was : undefined;
    if (old) return pin.kind === 'list' && (old.all as Value[]).length > MAX_COPIES ? long(l, n, pin, old.all as Value[]) : old.all;
    let good = true;
    for (const [k, s] of wires.entries()) {
      const v = parts[k]!, c = convert((Array.isArray(v) ? v : [v]).filter(x => x !== null), pin);
      if (c === BAD) { good = false; wrong(l, n, `${pin.name} cannot use what arrives from ${s.node.name}`); } else for (const x of c as Value[]) all.push(x);
    }
    if (!all.length) return none(pin);
    plain(all);
    if (good && !l.lane) {
      const by = known ?? new Map<number, { parts: Value[]; all: Value }>();
      if (!known) joins.set(wires, by); else if (!was) for (const r of by.keys()) if (!live.has(r)) by.delete(r);   // a new run: those that have ended go
      by.set(l.run.id, { parts, all });
    }
    return pin.kind === 'list' && all.length > MAX_COPIES ? long(l, n, pin, all) : all;
  }

  /** The value of a node, computed now if it is not yet. */
  /** Where the time of a node is kept: `<run>/<node>`. In a frame `<run of the frame's node>/<that node>><path>/<node>`, so all its runs add up. */
  const timeKey = (l: Live, n: NodeIx): string => l.lane ? `${l.lane.top.run}/${l.lane.top.node}>${l.ix.path}/${n.id}` : l.keys[n.i]!;
  function need(l: Live, n: NodeIx): Values {
    if (l.is[n.i] === 2 || rests(l, n.i)) return l.values[n.i]!;
    const key = l.lane ? '' : l.keys[n.i]!;
    // Only when the visit does not fit the document (just edited): the order of the graph excludes it otherwise.
    if (l.is[n.i] === 1) { wrong(l, n, 'waits for itself'); return held(l, n, key); }
    l.is[n.i] = 1;
    for (const p of n.problems) say(p);
    if (n.loop) deaf(l, n, key);
    probe?.enter();
    const v = n.loop ? held(l, n, key) : compute(l, n, key);
    probe?.leave(timeKey(l, n));
    l.is[n.i] = 2;
    // They are also what the next frame remembers: who reads them must not write in them.
    if (!l.lane) {
      values[key] = v;
      if (v !== l.was?.values[n.i]) Object.freeze(v); else l.same![n.i] = 1;
      const h = l.had[n.i]; if (h && h.quiet && h.raw && h.n === n && fastOf(l.ix).plain[n.i]) l.keeps!.calm[n.i] = 1;
    }
    return l.values[n.i] = v;
  }
  /** Does the same come over all its wires as in the image before? Then it is done here: what it gave and remembered goes on. */
  function rests(l: Live, i: number): boolean {
    const was = l.was; if (!was || !was.calm[i] || gaves.size) return false;
    const { at, deps } = fastOf(l.ix), same = l.same!, now = l.keeps!;
    for (let k = at[i]!; k < at[i + 1]!; k++) { const d = deps[k]!; if (l.is[d] !== 2) { const m = l.ix.nodes[d]!; if (l.weaves && crosses(l, m)) return pinsRest(l, i) && rested(l, was, now, i); need(l, m); } if (!same[d]) return false; }
    return rested(l, was, now, i);
  }
  const rested = (l: Live, was: RunView, now: RunView, i: number): true => { l.same![i] = now.calm[i] = 1; goOn(l, was, now, i); return true; };
  const crosses = (l: Live, m: NodeIx): boolean => l.woven && m.kind === 'in' || lazy(l, m);
  /** The same over each wire, where one of them comes over the edge of a woven patch: there one pin says it, not the whole node. */
  function pinsRest(l: Live, i: number): boolean {
    for (const x of l.ix.nodes[i]!.ins) for (const s of x.from ?? []) {
      if (l.is[s.node.i] !== 2 && crosses(l, s.node)) { if (through(l, s) !== (l.was!.values[s.node.i]?.[s.pin] ?? null)) return false; } else { need(l, s.node); if (!l.same![s.node.i]) return false; }
    }
    return true;
  }
  /** As in the image before, all that is kept of it. */
  function goOn(l: Live, was: RunView, now: RunView, i: number): void {
    const key = l.keys[i]!, m = was.memory[i], d = was.draws[i];
    l.is[i] = 2; now.had[i] = was.had[i]; values[key] = now.values[i] = was.values[i]!;
    if (m) memory[key] = now.memory[i] = m;
    if (d) draws[key] = now.draws[i] = d;
  }
  /** Has the block of this run been switched off? */
  const isOff = (l: Live): boolean => { const at = l.parent?.ix.byId.get(l.run.node ?? ''); return !!at && !l.lane && at.use === l.run.part && at.ins.some(i => i.pin.name === AWAKE) && given(l.parent!, at)[AWAKE] === false; };
  /** The runs that somebody speaks to in this image. */
  const spokenTo = new Set([...events.keys(), ...heads.keys(), ...gaves.keys()].map(k => Number(k.slice(0, k.indexOf('/')))));
  const lanesUnder = (run: number, i: number, g: GraphIx): void => {
    const key = `${run}/${g.nodes[i]!.id}`, ids = lanesBefore?.frames.get(key); if (!ids) return;
    laneIx.frames.set(key, ids);
    for (const id of ids) { const v = lanesBefore!.lanes.get(id); if (v) { laneIx.lanes.set(id, v); v.ix.nodes.forEach((n, i) => { if (n.kind === 'region' || n.kind === 'block') lanesUnder(id, i, v.ix); }); } }
  };
  /** A block that is off, with all that runs in it. What it holds stays the same objects, so whoever draws it stays prepared. Only what was there in the image before can be held: a run that begins, or a visit that was just loaded, is worked out
   *  once, and so is a block that hears something, or the event would be lost. No time passes for them in there. */
  function sleep(l: Live): boolean {
    const all = [l]; for (const x of all) for (const m of [x.kids, x.plays]) for (const k of m.values()) all.push(...k);
    if (pressed.size || !all.every(x => x.was && x.is.every(i => !i) && !spokenTo.has(x.run.id))) { for (const x of all) x.dt = 0; return false; }
    for (const x of all) {
      x.begun = true; x.same!.fill(1); x.keeps!.calm.set(x.was!.calm);
      for (let i = 0; i < x.is.length; i++) { goOn(x, x.was!, x.keeps!, i); if (lanesBefore?.frames.size) { const n = x.ix.nodes[i]!; if (n.kind === 'region') lanesUnder(x.run.id, i, x.ix); } }
    }
    return true;
  }
  function compute(l: Live, n: NodeIx, key: string): Values {
    switch (n.kind) {
      case 'code': {
        if (n.delay) return delayed(l, n, key);
        const before = last(l, n, key), was = hadOf(l, n, before), i = inputs(l, n, was);
        return settled(l, n, before, was, i, update(l, n, key, i, before, was));
      }
      case 'out': return given(l, n);
      case 'in': {   // the inputs of the node that stands for this run, one graph above
        if (l.lane) return l.lane.given;
        const at = l.run.node === null ? undefined : l.parent?.ix.byId.get(l.run.node);
        return at && at.use === l.run.part ? given(l.parent!, at) : same(l, n, nothing(n));
      }
      case 'region': return lanes(l, n, key);
      case 'block': if (l.lane) return lanes(l, n, key); below(l, n); return same(l, n, leaving(l.kids.get(n.id)?.[0], n));   // a played one has no such run: it speaks through its Automata
      case 'automata': {
        below(l, n);
        let deepest: Live | undefined;
        const plays = l.plays.get(n.id) ?? [];
        for (const k of plays) if (!deepest || k.run.by!.split('/').length > deepest.run.by!.split('/').length) deepest = k;
        const at = own(visit.machines, key)?.at, m = n.node.machine;
        const now: Values = { ...leaving(deepest, n), State: (at !== undefined && own(m?.states, at)?.name) || null };
        const f = pass({ visit, key, machine: m, shown: deepest?.run, several: plays.length > 1, last: last(l, n, key), before: state.t, t, films: values, lastFilms: state.last, lamps: pin => ix.lamps(l.ix.path, n.id, pin) }, kept(l, n, key)?.m as Shown | undefined, now);
        if (f.memory) remember(l, n, key, f.memory);
        return same(l, n, f.out);
      }
      case 'puck': {
        below(l, n);
        const kids = (l.kids.get(n.id) ?? []).filter(k => k.run.puck !== undefined && visit.pucks[k.run.puck]?.here).sort((a, b) => a.run.puck! - b.run.puck!);
        if (n.node.puck !== undefined) return same(l, n, leaving(kids.find(k => k.run.puck === n.node.puck), n));
        const each = kids.map(k => leaving(k, n)), v: Values = {};
        const before = last(l, n, key);
        // One for each puck. Of lists it is one long list, as with several wires: the partners of both pucks, and no list in a list, which nothing takes.
        for (const p of n.outs) { const now = p.kind === 'list' ? each.flatMap(e => { const x = e[p.name]; return Array.isArray(x) ? x as Value[] : x === null || x === undefined ? [] : [x]; }) : each.map(e => e[p.name]!), old = own(before, p.name); v[p.name] = old !== undefined && alike(old, now) ? old : now; }
        return same(l, n, v);
      }
      default: return {};
    }
  }
  /** What goes into a part, or out of it. Asked once in an image, and the object of the image before when the same arrives: all that hangs on a part must see that it rests. */
  function given(l: Live, n: NodeIx): Values {
    const now = l.had[n.i]; if (now) return now.in;
    const was = l.lane ? hadOf(l, n, last(l, n, '')) : l.was?.had[n.i], i = inputs(l, n, was);
    l.had[n.i] = was?.in === i ? was : { use: n.use, in: i, set: n.set, quiet: true, n, ...(latest === i && latestRaw && { raw: latestRaw }) };
    return i;
  }
  /** The object of the image before, when each output gives the same. */
  const same = (l: Live, n: NodeIx, v: Values): Values => { const b = l.was?.values[n.i]; return b && n.outs.every(p => v[p.name] === b[p.name]) ? b : v; };
  /** What stands in `values` for it. When nothing is new it is the object of the last frame: so who sends it on, or draws it, sees that at once. */
  function settled(l: Live, n: NodeIx, before: Values | undefined, old: Had | undefined, i: Values, v: Values): Values {
    if (v === before) { l.had[n.i] = old; return v; }
    const quiet = !troubled, set = setOf(l, n);
    if (before) for (const p of n.outs) if (v[p.name] !== before[p.name] && alike(v[p.name], own(before, p.name))) v[p.name] = before[p.name]!;
    // *TrackingPicture* gives the same while people walk: what its page was told says whether they did.
    if (old && old.use === n.use && old.in === i && alike(old.set, set) && old.quiet === quiet && n.outs.every(p => v[p.name] === before![p.name]) && (n.use !== TRACKING_PICTURE || fedOf(before)?.in['#people'] === keptBy(l, n))) { l.had[n.i] = old; return before!; }
    // The inputs of the same object twice: what a node of the room gives is what it gets.
    const now = n.room ? i === before ? { ...i } : i : n.drawn ? { ...i, ...v } : v;
    const raw = old?.in === i ? old.raw : latest === i ? latestRaw : undefined, has: Had = { use: n.use, in: i, set, quiet, n, ...(raw && { raw }) };
    l.had[n.i] = has; if (!l.lane) had.set(now, has);
    if (n.feeds) feed(now, { run: l.run.id, node: n.id, use: n.use, in: n.use === MODEL_PARTS ? { ...i, ...chosenOf(v) } : n.use === TOUCH_PLACES && table ? { ...i, '#table': [table.width, table.height] } : n.use === FLOCK ? { ...i, '#begun': v.Restarts ?? 0 } : n.use === PARTICLES ? { ...i, '#burst': burstOf(keptBy(l, n)) } : n.use === TRACKING_PICTURE ? { ...i, '#people': (keptBy(l, n) ?? NO_ONE) as Value } : i, set, since: l.run.since });
    return now;
  }
  /** What a node of this run remembers after this image. */
  const keptBy = (l: Live, n: NodeIx): unknown => l.lane ? l.lane.row.m[n.i] : (memory[`${l.run.id}/${n.id}`] as Kept | undefined)?.m;
  /** How many bursts there were, and the moment of the last one. */
  const burstOf = (m: unknown): Value => { const b = m as { bursts: number; at: number } | null | undefined; return [b?.bursts ?? 0, b?.at ?? 0]; };
  const nothing = (n: NodeIx): Values => Object.fromEntries(n.outs.map(p => [p.name, null]));
  /** What arrives on *Out* of that run, for the pins of `n`. */
  function leaving(k: Live | undefined, n: NodeIx): Values {
    const v = nothing(n), o = k?.ix.out;
    if (o) { const from = need(k!, o); for (const p of n.outs) v[p.name] = own(from, p.name) ?? null; }
    return v;
  }
  function below(l: Live, n: NodeIx): void { for (const k of (n.kind === 'automata' ? l.plays : l.kids).get(n.id) ?? []) all(k); }

  // ---- one node of the library
  const kept = (l: Live, n: NodeIx, key: string): Kept | undefined => {
    if (l.lane) { if (l.fresh || !l.lane.old) return undefined; const i = spotOf(l, n), m = i < 0 || l.lane.sigs[i] !== n.sig ? undefined : l.lane.old.m[i]; return m === null || m === undefined ? undefined : { sig: n.sig, m }; }
    const k = l.fresh ? undefined : l.was ? l.was.memory[n.i] : state.memory[key] as Kept | undefined; return k?.sig === n.sig ? k : undefined;
  };
  /** What it should have heard is lost: that is said, never silent. */
  function deaf(l: Live, n: NodeIx, key: string): void { for (const e of heardBy(l, n, key) ?? []) if (n.hears.has(e.pin)) wrong(l, n, `did not hear ${e.pin}`); }
  /** A node that is not computed this frame goes on later from where it was. */
  function keep(l: Live, n: NodeIx, key: string): void { const k = kept(l, n, key), d = drawnBy(l, n, key); if (k) remember(l, n, key, k.m); if (d) drew(l, n, key, d); }
  const waiting: [Live, NodeIx, string][] = [];
  /** Gives what it remembers now; what arrives this frame is read when all the others are done. */
  function delayed(l: Live, n: NodeIx, key: string): Values {
    if (l.lane) l.lane.waits.push(n); else waiting.push([l, n, key]);
    const k = kept(l, n, key), pin = n.outs[0]!;
    // What the channel holds now. What this node writes is there in the next image, so a wire may go round through it.
    if (n.use === CHANNEL_NODE) return same(l, n, { [pin.name]: channelNow({ set: n.set, channel: id => channel(id, l.puck, l, n) }) });
    if (n.use === FEEDBACK) return { [pin.name]: k ? k.m as Value : unsized(l.run.id, n.id) };
    return same(l, n, { [pin.name]: k ? k.m as Value : pin.value ?? null });
  }
  /** Looked up only when a node asks. Of the last frame: the PuckPage may be computed after the node that asks. */
  function shownBefore(l: Live): string | undefined {
    while (l.lane) l = l.parent!;
    const at = l.run.puck === undefined ? undefined : l.ix.nodes.reduce<NodeIx | undefined>((a, n) => (n.use === 'artlux/puck-page@1' && (!a || cmp(n.id, a.id) < 0) ? n : a), undefined), v = at && last(l, at, `${l.run.id}/${at.id}`)?.['Puck UI'];
    return v && typeof v === 'object' && 'page' in v ? v.page : undefined;
  }
  const host: CtxHost<Live> = { t, frame, ...(table && { table }), ...(project.room?.objects && { things: project.room.objects }), ups, placed, resumed, channel, page: shownBefore, ...(state.phone !== undefined && { phone: state.phone }), pageNamed: (l, name) => l.ix.part && pageNamed(l.ix.part.graph, name), chance: (run, node, count) => chance(visit.chance, visit.visit, run, node, count),
    limits: id => { const c = own(project.channels, id); return { ...(c?.min !== undefined && { min: c.min }), ...(c?.max !== undefined && { max: c.max }), ...(c?.write === 'logic' && { locked: true as const }), ...(c?.of === 'puck' && { puck: true as const }) }; } };
  /** What the camera on this wire has in this same frame. */
  const lookedThrough = (v: Value | undefined) => { const r = refsOf(v)[0]; return r ? fedOf(valuesAt(values, `${r.run}/${r.node}`)) : null; };
  function update(l: Live, n: NodeIx, key: string, input: Values, known = last(l, n, key), old = hadOf(l, n, known)): Values {
    troubled = false; if (n.use === TO_SCREEN) askFor(values, `${l.run.id}/${n.id}`);
    const def = n.def!, set = setOf(l, n), gave = !gaves.size ? undefined : l.lane ? laneGave ? gaves.get(`${l.run.id}/${n.id}`) : undefined : gaves.get(key);
    // It looks at nothing but its inputs, and they are the same.
    if (old && old.use === n.use && old.quiet && old.in === input && !gave && (n.steady ??= STEADY.has(def)) && alike(old.set, set)) { keep(l, n, key); return known!; }
    const was = kept(l, n, key), heard = heardBy(l, n, key), head = l.lane ? undefined : heads.get(key);
    let m = was?.m, good = true;
    const bad = (text: string) => { good = false; wrong(l, n, text); }, before = known;
    // Added or built again while the run goes on: it starts now, and has not lived the time since the last frame.
    const dt = !l.fresh && (!there(l, n, before) || def.create && !was) ? 0 : l.dt;
    const ctx = new Ctx(host, l, n, dt, set, heard ? heard.filter(e => n.hears.has(e.pin)).sort((a, b) => a.t - b.t) : NONE, drawnBy(l, n, key));
    if (head) ctx.head = head;
    if (gave) ctx.gave = gave;
    const out: Values = {}, fires: Fire[] = [], sends: [Write, boolean][] = []; let asks: ShowWish | undefined, tells: Said | undefined, page: PhoneShown | null | undefined;
    try {
      if (!was && def.create && !plain(m = def.create(ctx))) throw new Error('remembers something that cannot be saved');
      const r = n.use === TO_SCREEN ? toScreen(ctx, input, lookedThrough(input.Camera), m as Value[][] | undefined) : n.use === SOUND_PLACE ? soundPlace(input, lookedThrough(input.Camera)) : def.update(ctx, input, m);
      asks = r.show; tells = r.said; page = r.phone;
      if (r.problem) wrong(l, n, r.problem, r.quiet ? 'warning' : 'error', r.quiet);   // it goes on: only said
      if (r.memory !== undefined) { if (plain(r.memory)) m = r.memory; else bad('remembers something that cannot be saved'); }
      for (const p of n.outs) {
        const v = own(r.out, p.name), ok = v === null || (gives(v, p) || (p.many === true || p.also?.includes('list') === true) && Array.isArray(v) && (allOf(v, p.kind) || v.every(x => gives(x, p)))) && plain(v);
        if (!ok) bad(`${p.name} is not a ${p.kind}`);
        out[p.name] = !ok ? still(before, p) ?? p.value ?? null : typeof v === 'number' ? v + 0 : v as Value;
      }
      for (const f of r.fire ?? []) {
        if (!n.fires.has(f.pin) || f.data !== undefined && !plain(f.data)) { bad(`cannot fire ${f.pin}`); continue; }
        fires.push({ t: f.t !== undefined && Number.isFinite(f.t) ? Math.min(f.t, t) : t, pin: f.pin, ...(f.data !== undefined && { data: f.data }) });
      }
      for (const w of r.write ?? []) {
        if (!plain(w.value)) { bad(`writes something that is not a number in ${w.channel}`); continue; }
        const mine = l.puck !== undefined && own(project.channels, w.channel)?.of === 'puck';
        sends.push([{ channel: w.channel, value: w.value, ...(mine && { puck: l.puck! }), author: { by: 'node', ...(l.lane ? l.lane.top : { run: l.run.id, node: n.id }) } }, w.yields === true]);
      }
    } catch (e) {
      wrong(l, n, e instanceof Error ? e.message : 'error');
      deaf(l, n, key);
      keep(l, n, key);
      if (ctx.drawn) drew(l, n, key, ctx.drawn);   // so the next frame has other numbers
      return held(l, n, key);
    }
    // All or nothing: an event may leave only with the memory that it has left, or it would leave again at every frame, or never.
    if (good) { for (const f of fires) fire(l, n, f); for (const [w, yields] of sends) (yields ? soft : writes).push(w); if (asks) wishes.push(asks); if (tells) messages.push(tells); if (page !== undefined) pages.push({ run: l.run.id, i: n.i, shown: page }); if (m !== undefined) remember(l, n, key, m); }
    else { deaf(l, n, key); keep(l, n, key); }
    if (ctx.drawn) drew(l, n, key, ctx.drawn);
    return out;
  }

  // ---- ForEach, Repeat, and a block that stands in one: all of it is computed here, and the logic sees one ordinary node
  /** An event comes out of `<node>/<pin>` in this lane. `later`: its listeners hear it in the next image, as from one node to another in a block. */
  function spread(l: Live, from: string, f: Fire, later: boolean): void {
    const a = l.lane!;
    for (const [to, pin] of follow(l.ix, from)) {
      if (to.kind === 'out') a.up.push({ ...f, pin });
      else if (!later) { const e: Event = { pin, t: f.t, ...(f.data !== undefined && { data: f.data }) }; push(a.heard ??= new Map(), to, e); }
      else if ((a.row.e ??= []).length < MAX_COPIES) a.row.e.push(f.data === undefined ? [to.id, pin, f.t] : [to.id, pin, f.t, f.data]);
      else wrong(l, to, 'hears too many events at once: the rest is lost');
    }
  }
  function lanes(l: Live, n: NodeIx, key: string): Values {
    const g = ix.graph(n.use), before = last(l, n, key), i = inputs(l, n, hadOf(l, n, before)), f = n.frame?.region.kind, was = kept(l, n, key)?.m as RegionState | undefined;
    let deep = 0; for (let p: Live | undefined = l; p; p = p.parent) deep++;
    if (!g || deep > MAX_DEPTH) return nothing(n);
    const outs = n.frame?.outputs ?? [], split = n.frame?.inputs.filter(p => p.edge === 'split') ?? [], carry = n.frame?.inputs.filter(p => p.edge === 'carry') ?? [], many = (name: string): Value[] => { const v = i[name] ?? null; return Array.isArray(v) ? v : [v]; };
    let count = 1;
    if (f) {
      if (f === 'repeat') count = Math.max(0, Math.floor(Number(i[COUNT]) || 0));
      // Only what somebody gives counts: with nothing on the edge it runs once, with the start values.
      else { const given = split.filter(p => n.ins.some(x => x.pin.name === p.name && (x.from || x.states || x.channel !== undefined || own(n.node.in, p.name)))), sizes = given.map(p => many(p.name).length); count = !sizes.length ? 1 : sizes.includes(0) ? 0 : Math.max(...sizes); }
      if (split.some(p => !many(p.name).length)) count = 0;
      if (count > REGION_RUNS) { wrong(l, n, `more than ${REGION_RUNS} items come in: the first ${REGION_RUNS} run`, 'warning'); count = REGION_RUNS; }
      if (laneRuns + count > ALL_RUNS) { count = Math.max(0, ALL_RUNS - laneRuns); wrong(l, n, `all frames together have ${ALL_RUNS} runs at most: some of these do not run`, 'warning'); }
      const d = drawsIn(g, ix.graph), shots = d.pictures ? Math.floor((RUN_PICTURES - lanePictures) / d.pictures) : count, codes = d.codes ? Math.floor((RUN_CODES - laneCodes) / d.codes) : count, room = Math.min(count, shots, codes);
      if (room < count) { count = Math.max(0, room); wrong(l, n, shots <= codes ? `each run makes ${d.pictures === 1 ? 'a picture' : `${d.pictures} pictures`} of its own, and all frames together may make ${RUN_PICTURES}: some of these do not run. Let the runs give things, and put one Renderer outside` : `all frames together may have ${RUN_CODES} ThreeJS: some of these do not run`, 'warning'); }
      lanePictures += count * d.pictures; laneCodes += count * d.codes;
      laneRuns += count;
      laneWork += count * g.nodes.length;
      if (laneWork > HEAVY_RUNS && !heavy) { heavy = true; wrong(l, n, 'this is heavy, so many nodes run so often. Make fewer runs, or give lists to one node', 'warning'); }
    }

    // Who is who: by the number, or by the key, so that each keeps its own memory when the order changes.
    const keyed = f === 'each' && Array.isArray(i[KEY]) && (i[KEY] as Value[]).length ? keysFor(i[KEY] as Value[], count) : undefined;
    if (keyed?.twice) wrong(l, n, 'two items have the same Key: the second one runs as another one', 'warning');
    const byKey = keyed && was ? new Map(was.rows.map((r, k) => [r.key ?? `\n${k}`, r])) : undefined;
    const mark = markOf(g), now: RegionState = { ...mark, rows: [] }, at = was ? placesOf(g, was) : null, ids: number[] = [], results: Live[] = [];
    const heard = heardBy(l, n, key), who = new Map<string, number[]>(), ends = new Map<string, Fire>(), ins = g.nodes.filter(x => x.kind === 'in'), top = l.lane?.top ?? { run: l.run.id, node: n.id }, place = inside(l.place, n.id, n.use);
    const whole: Values = {}, lists = split.map(p => [p.name, many(p.name)] as const);
    if (f) { for (const p of n.frame!.inputs) if (!p.edge && p.kind !== 'event') whole[p.name] = i[p.name] ?? null; whole[COUNT] = count; }
    for (const p of carry) whole[p.name] = i[p.name] ?? null;

    for (let k = 0; k < count; k++) {
      const old = keyed ? byKey?.get(keyed.keys[k]!) : was?.rows[k], row: Row = { id: old?.id ?? nextLane++, since: old?.since ?? t, ...(keyed && { key: keyed.keys[k]! }), m: new Array(g.nodes.length).fill(null) };
      const view: LaneView = { id: row.id, index: k, count, ...(keyed && { key: keyed.keys[k]! }), ix: g, values: new Array(g.nodes.length), had: new Array(g.nodes.length) };
      let given = i;
      if (f) { given = { ...whole, [INDEX]: k }; for (const [name, all] of lists) given[name] = all[k % all.length]!; }
      const lane: Lane = { index: k, row, view, ...(old && { old }), sigs: was?.sigs ?? [], ...(old && lanesBefore?.lanes.has(row.id) && { was: lanesBefore.lanes.get(row.id)! }), at, given, fires: [], up: [], waits: [], top };
      const a: Live = { woven: false, weaves: false, run: { id: row.id, part: n.use, node: n.id, parent: l.run.id, since: row.since }, ix: g, place, parent: l, ...(l.puck !== undefined && { puck: l.puck }), fresh: !old, dt: old ? l.dt : 0, begun: true, kids: NOBODY, plays: NOBODY, is: new Uint8Array(g.nodes.length), values: view.values, had: view.had, keys: NO_KEYS, lane };
      now.rows.push(row); ids.push(row.id); laneIx.lanes.set(row.id, view); results.push(a);
      if (!old) for (const x of ins) spread(a, `${x.id}/start`, { pin: 'start', t: row.since }, false);
      for (const [id, pin, when, data] of old?.e ?? []) { const to = g.byId.get(id); if (to?.hears.has(pin)) push(lane.heard ??= new Map(), to, { pin, t: when, ...(data !== undefined && { data }) }); }
      if (heard) for (const e of heard) for (const x of ins) spread(a, `${x.id}/${e.pin}`, e, false);

      for (const p of g.loops) say(p);
      for (const x of g.order) { need(a, x); if (x.loop) keep(a, x, ''); }
      for (const x of lane.waits) {
        probe?.enter();
        const b = last(a, x, ''), h = hadOf(a, x, b), v = inputs(a, x, h);
        update(a, x, '', v);
        if (x.feeds) a.values[x.i] = settled(a, x, b, h, v, { ...a.values[x.i]! });
        probe?.leave(timeKey(a, x), true);
      }
      for (const p of pressed.get(row.id) ?? []) if (g.byId.has(p.node)) { if (laneIx.fired.length < MAX_SHOWN) laneIx.fired.push({ run: row.id, node: p.node, pin: p.pin }); spread(a, `${p.node}/${p.pin}`, { pin: p.pin, t: Math.min(p.t, t), ...(p.data !== undefined && plain(p.data) && { data: p.data }) }, true); }
      for (const [x, e] of lane.fires) spread(a, `${x.id}/${e.pin}`, e, true);
      for (const e of lane.up) {
        if (!f) { fire(l, n, e); continue; }
        const l0 = who.get(e.pin), first = ends.get(e.pin);
        if (!l0) who.set(e.pin, [k]); else if (l0.at(-1) !== k) l0.push(k);
        // One event for all that fired, or a thousand of them would fill the image, and nobody could tell them apart: the list beside it does.
        if (!first || e.t < first.t) ends.set(e.pin, { pin: e.pin, t: e.t });
      }
      if (carry.length) { const o = g.out && a.values[g.out.i]; for (const p of carry) whole[p.name] = (o && own(o, p.name)) ?? null; }
    }
    laneIx.frames.set(`${l.run.id}/${n.id}`, ids);
    for (const e of ends.values()) fire(l, n, e);

    const v: Values = {}, out = (a: Live | undefined, name: string): Value | undefined => (a?.ix.out ? own(a.values[a.ix.out.i], name) : undefined);
    if (!f) for (const p of n.outs) v[p.name] = out(results[0], p.name) ?? null;
    else for (const p of outs) {
      if (p.edge === 'carry') { v[p.name] = whole[p.name] ?? null; continue; }
      if (p.kind === 'event') {
        // Whoever hears the event hears it one image later, and must find these numbers then.
        const name = indexOfEvent(p.name), told = was?.who?.[p.name] ?? [], next = who.get(p.name) ?? told;
        v[name] = made([...told], 'number');
        if (next.length) (now.who ??= {})[p.name] = next;
        continue;
      }
      const { list, cut } = gathered(p.kind, results.map(a => out(a, p.name)));
      if (cut) wrong(l, n, `${p.name} gives more than ${MAX_COPIES} values: the first ones count`, 'warning');
      plain(v[p.name] = made(list, p.kind));
    }
    remember(l, n, key, now);
    if (before) { let same = true; for (const p of n.outs) if (v[p.name] !== before[p.name]) { if (alike(v[p.name], own(before, p.name))) v[p.name] = before[p.name]!; else same = false; } if (same && hadOf(l, n, before)?.in === i) { l.had[n.i] = hadOf(l, n, before); return before; } }
    const is = { use: n.use, in: i, set: n.set, quiet: true };
    l.had[n.i] = is; if (!l.lane) had.set(v, is);
    return v;
  }

  // ---- everything, from the project down; then the runs nobody asked for: those inside a loop (the value is held, but a film there
  // must still end), and those of a visit that does not fit the document
  function all(l: Live): void {
    if (l.begun) return;
    l.begun = true;
    if (isOff(l) && sleep(l)) return;
    for (const p of l.ix.loops) say(p);
    for (const i of fastOf(l.ix).order) {
      if (l.weaves && lazy(l, l.ix.nodes[i]!)) continue;
      if (l.is[i] === 2 && !l.ix.loops.length || rests(l, i)) continue;
      const n = l.ix.nodes[i]!;
      need(l, n);
      if (n.loop) keep(l, n, l.keys[n.i]!);
    }
    // Then the woven patches as wholes, for what nobody outside has asked of them: all they need is there by now.
    if (l.weaves) for (const n of l.ix.order) if (lazy(l, n)) need(l, n);
  }
  for (const l of live.values()) if (l.run.parent === null) all(l);
  for (const l of live.values()) all(l);
  for (const [l, n, key] of waiting) {
    probe?.enter();
    const before = last(l, n, key), was = hadOf(l, n, before), i = inputs(l, n, was);
    update(l, n, key, i);
    if (n.feeds) values[key] = l.values[n.i] = Object.freeze(settled(l, n, before, was, i, { ...values[key]! }));
    probe?.leave(key, true);
  }

  // ---- nodes that are not in the document now. An Undo may bring them back while their run goes on: they keep what they remember.
  const absent = (key: string): boolean => {
    const i = key.indexOf('/'), id = Number(key.slice(0, i)), run = own(visit.runs, String(id));
    return run !== undefined && !fresh.has(id) && !live.get(id)?.ix.byId.has(key.slice(i + 1));
  };
  // Oldest first, before the present ones: so the next frame finds them in the order they left, and the oldest are forgotten first.
  let rest = true; const nobodyLeft = earlier?.rest === true && live.size === Object.keys(visit.runs).length && [...live.values()].every(l => l.was || l.fresh);
  const withAbsent = <T>(now: Record<string, T>, before: Record<string, T>): Record<string, T> => { if (nobodyLeft) return now; const l = Object.keys(before).filter(absent).slice(-ABSENT); if (l.length) rest = false; return l.length ? { ...Object.fromEntries(l.map(k => [k, before[k]!])), ...now } : now; };
  for (const [key, heard] of events) {
    const i = key.indexOf('/'), id = Number(key.slice(0, i)), run = own(visit.runs, String(id)), node = key.slice(i + 1), n = live.get(id)?.ix.byId.get(node);
    if (run && n?.kind !== 'code' && n?.kind !== 'region') for (const e of heard) say({ level: 'error', text: `${n?.name ?? node}: did not hear ${e.pin}`, part: run.part, node });   // an ended run has nobody to tell
  }

  for (const key of gaves.keys()) {
    const i = key.indexOf('/'), l = live.get(Number(key.slice(0, i))), n = l?.ix.byId.get(key.slice(i + 1));
    // To a menu a finger gives what it chose.
    if (l && n && !GIVEN.has(n.use) && !hasItems(n.use)) wrong(l, n, 'a scene gave it values, but it has no code');
  }

  // Two nodes write another value into one channel in the same image: the step takes the last one by run and id. The other one says so, or nobody would find out why its value is gone.
  const wrote = new Map<string, { write: Write; name: string; part: string; node: string; run: number }[]>();
  for (const w of writes) if (w.author.by === 'node') { const a = w.author, l = live.get(a.run), n = l?.ix.byId.get(a.node); if (l && n) push(wrote, `${w.channel}/${w.puck ?? ''}`, { write: w, name: n.name, part: l.ix.path, node: n.id, run: a.run }); }
  for (const l of wrote.values()) if (l.length > 1) {
    const last = l.reduce((a, b) => (b.run - a.run || cmp(b.node, a.node)) > 0 ? b : a);
    for (const x of l) if (x !== last && !alike(x.write.value, last.write.value)) say({ level: 'warning', text: `${x.name}: ${last.name} writes into the channel ${own(project.channels, x.write.channel)?.name ?? x.write.channel} at the same moment, and wins`, part: x.part, node: x.node });
  }

  // At one moment: writes (the step puts them in order), then events by run, node, pin (build.md §4).
  fired.sort((a, b) => a.t - b.t || a.run - b.run || cmp(a.node, b.node) || cmp(a.pin, b.pin));
  const now = fired.findIndex(f => f.t >= t), cut = now < 0 ? fired.length : now, inputsOut: Input[] = [...(soft.length ? [{ t: Math.min(state.t, t), kind: 'writes' as const, writes: soft }] : []) /* First, so that all others come after it, an Automata too. */, ...fired.slice(0, cut), ...(writes.length ? [{ t, kind: 'writes' as const, writes }] : []), ...fired.slice(cut)];
  // A run without any node leaves a mark, or its first node, added later, would think that the run begins.
  const empty = Object.values(visit.runs).filter(r => !live.get(r.id)?.ix.nodes.length), seen = empty.length ? { ...values, ...Object.fromEntries(empty.map(r => [`${r.id}/`, {}])) } : values;
  if (laneIx.lanes.size || laneIx.frames.size) { keepLanes(values, laneIx); keepLanes(seen, laneIx); }
  // The phones show one page: of the first *Phone* that is on, by its run and then its place in the graph.
  const phone = pages.length ? pages.filter(p => p.shown).sort((a, b) => a.run - b.run || a.i - b.i)[0]?.shown ?? null : undefined;
  const next: FrameState = { t, memory: withAbsent(memory, state.memory), last: seen, draws: withAbsent(draws, state.draws), ...(phone && { phone: phone.key }), ...(nextLane !== FIRST_LANE && { lanes: nextLane }) };
  views.set(next, { runs, rest });
  return { state: next, values, inputs: inputsOut, problems, ...(wishes.length && { show: wishes }), ...(messages.length && { said: messages }), ...(phone !== undefined && { phone }) };
};
