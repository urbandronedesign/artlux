// One frame: every node of every living run, once. Pure: the visit, the state and the project are only read.
import type { EvaluateFrame, FrameState, Input, NodeCtx, NodeOut, PinSpec, Problem, PuckId, Run, ShowWish, Value, Write } from '@artlux/ix-contracts';
import { CHANNEL_NODE, MAX_COPIES, pageNamed } from '@artlux/ix-contracts';
import { alike } from './alike.ts';
import { allOf, BAD, convert, cut as first, fits, own, plain, takesList } from './convert.ts';
import { feed, FEEDBACK, TOUCH_PLACES, unsized } from './draw.ts';
import { pass } from './fade.ts';
import type { Shown } from './fade.ts';
import { GIVEN } from './given.ts';
import { chosenOf, MODEL_PARTS } from './parts.ts';
import { cmp, prepare } from './graphs.ts';
import type { GraphIx, NodeIx, Source } from './graphs.ts';
import { STEADY } from './library.ts';
import { channelNow } from './small.ts';
import { inside, settings, sideOf } from './size.ts';
import type { Place } from './size.ts';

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
  /** 0 not computed, 1 being computed, 2 done. */
  is: Uint8Array; values: Values[] }
type Event = NodeCtx['events'][number];
const NONE = Object.freeze([]) as unknown as Event[], push = <K, V>(m: Map<K, V[]>, k: K, v: V) => { const l = m.get(k); if (l) l.push(v); else m.set(k, [v]); };

/** What a node had in the frame that gave these values. Only to do nothing twice: without it everything is the same, and slower. `quiet`: it had nothing to say. `use`: another kind of node may stand under the same id after an edit. */
const had = new WeakMap<Values, { use: string; in: Values; set: Values; quiet: boolean }>();
/** The inputs of a node as they were evaluated, by what `values` holds for it: a filter has an input and an output of the same name. */
export const inputsOf = (values: Values): Values | undefined => had.get(values)?.in;
/** Lists that several wires made, by the wires and the run. */
const joins = new WeakMap<Source[], Map<number, { parts: Value[]; all: Value }>>();
/** The same start, visit, run, node and count always give the same number, whoever asks and in whatever order. */
function chance(start: number | undefined, visit: number, run: number, node: string, count: number): number {
  let h = 0x811c9dc5;
  const mix = (x: number) => { h = Math.imul(h ^ x, 0x01000193); h ^= h >>> 15; };
  if (start !== undefined) { mix(start); mix(-2); }
  mix(visit); mix(run); for (let i = 0; i < node.length; i++) mix(node.charCodeAt(i)); mix(-1); mix(count);
  h = Math.imul(h ^ h >>> 16, 0x85ebca6b); h = Math.imul(h ^ h >>> 13, 0xc2b2ae35);
  return ((h ^ h >>> 16) >>> 0) / 0x100000000;
}

export const evaluateFrame: EvaluateFrame = (project, registry, visit, state, frame) => {
  const { t } = frame, ix = prepare(project, registry);
  const values: Record<string, Values> = {}, memory: Record<string, unknown> = {}, draws: Record<string, number> = {};
  const problems: Problem[] = [], said = new Set<string>(), fired: (Input & { kind: 'fired' })[] = [], writes: Write[] = [], wishes: ShowWish[] = [];
  // Two runs of one block have the same problem at the same place: the author sees it once.
  const say = (p: Problem) => { const k = `${p.part}|${p.node}|${p.text}`; if (!said.has(k)) { said.add(k); problems.push(p); } };
  let troubled = false;
  const wrong = (l: Live, n: NodeIx, text: string, level: Problem['level'] = 'error') => { troubled = true; say({ level, text: `${n.name}: ${text}`, part: l.ix.path, node: n.id }); };

  const glass = Object.values(project.room?.outputs ?? {}).find(o => o.kind === 'table'), table = glass?.kind === 'table' && glass.widthMm > 0 && glass.heightMm > 0 ? { width: glass.widthMm, height: glass.heightMm } : undefined;
  const ups = frame.ups ?? [], placed = frame.placed ?? [], resumed = frame.resumed === true;
  plain(frame.pucks); plain(frame.touches); plain(ups); plain(placed); plain(frame.screens); plain(frame.taken);   // from here on nobody can change them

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

  // ---- the living runs, and how they hang together. A parent always has a smaller number than its child.
  const live = new Map<number, Live>();
  for (const run of Object.values(visit.runs).sort((a, b) => a.id - b.id)) {
    const g = ix.graph(run.part);
    if (!g) { say({ level: 'error', text: `The project has no ${run.part}`, part: run.part }); continue; }
    const parent = run.parent === null ? undefined : live.get(run.parent), puck = run.puck ?? parent?.puck;
    const isNew = fresh.has(run.id) || !g.nodes.some(n => Object.hasOwn(state.last, `${run.id}/${n.id}`)) && !Object.keys(state.last).some(k => k.startsWith(`${run.id}/`));
    const l: Live = { run, ix: g, place: parent && run.node !== null ? inside(parent.place, run.node, run.part) : ix.root, ...(parent && { parent }), ...(puck !== undefined && { puck }), fresh: isNew, dt: Math.max(0, t - (isNew ? run.since : Math.max(run.since, state.t))), begun: false, kids: new Map(), plays: new Map(), is: new Uint8Array(g.nodes.length), values: [] };
    live.set(run.id, l);
    if (run.by !== undefined) { const [r, node] = run.by.split('/'), owner = live.get(Number(r)); if (owner && node !== undefined) push(owner.plays, node, l); }
    else if (parent && run.node !== null) push(parent.kids, run.node, l);
  }

  const last = (l: Live, key: string): Values | undefined => l.fresh ? undefined : own(state.last, key);
  const held = (l: Live, n: NodeIx, key: string): Values => { const was = last(l, key), v: Values = {}; for (const p of n.outs) v[p.name] = still(was, p) ?? p.value ?? null; return v; };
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
  const from = (l: Live, s: Source): Value => s.known ? sideOf(setOf(l, s.node), s.pin) : need(l, s.node)[s.pin] ?? null;
  function inputs(l: Live, n: NodeIx, before?: Values): Values {
    const v: Values = {};
    for (const i of n.ins) {
      if (!i.from && i.channel === undefined) { v[i.pin.name] = i.value; continue; }
      if (i.from && i.from.length > 1) { v[i.pin.name] = joined(l, n, i.pin, i.from); continue; }
      const c = convert(one(l, n, i.pin, i.from ? from(l, i.from[0]!) : channel(i.channel!, i.puck ?? l.puck, l, n)), i.pin);
      if (c === BAD) wrong(l, n, `${i.pin.name} cannot use what arrives`);
      plain(v[i.pin.name] = c === BAD ? i.pin.value ?? null : c);
    }
    // A button whose words come over a wire, and there are none: not shown. Said here once, so whoever draws it or touches it knows it from Show.
    if ((n.use === BUTTON || n.use === DIAL) && !v.Text && n.ins.some(i => i.from && i.pin.name === 'Text')) v[n.use === DIAL ? 'Show Text' : 'Show'] = false;
    const was = before && had.get(before), old = was?.use === n.use ? was.in : undefined;
    if (old) {
      let same = Object.keys(old).length === n.ins.length;   // an edit may have taken one away
      for (const { pin: { name } } of n.ins) { const o = own(old, name); if (o !== undefined && alike(o, v[name])) v[name] = o; else same = false; }
      if (same) return old;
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
    const all: Value[] = [], parts = wires.map(s => from(l, s)), known = joins.get(wires), was = known?.get(l.run.id), old = was?.parts.every((p, i) => p === parts[i]) ? was : undefined;
    if (old) return pin.kind === 'list' && (old.all as Value[]).length > MAX_COPIES ? long(l, n, pin, old.all as Value[]) : old.all;
    let good = true;
    for (const [k, s] of wires.entries()) {
      const v = parts[k]!, c = convert((Array.isArray(v) ? v : [v]).filter(x => x !== null), pin);
      if (c === BAD) { good = false; wrong(l, n, `${pin.name} cannot use what arrives from ${s.node.name}`); } else for (const x of c as Value[]) all.push(x);
    }
    if (!all.length) return pin.value ?? null;
    plain(all);
    if (good) {
      const by = known ?? new Map<number, { parts: Value[]; all: Value }>();
      if (!known) joins.set(wires, by); else if (!was) for (const r of by.keys()) if (!live.has(r)) by.delete(r);   // a new run: those that have ended go
      by.set(l.run.id, { parts, all });
    }
    return pin.kind === 'list' && all.length > MAX_COPIES ? long(l, n, pin, all) : all;
  }

  /** The value of a node, computed now if it is not yet. */
  function need(l: Live, n: NodeIx): Values {
    if (l.is[n.i] === 2) return l.values[n.i]!;
    const key = `${l.run.id}/${n.id}`;
    // Only when the visit does not fit the document (just edited): the order of the graph excludes it otherwise.
    if (l.is[n.i] === 1) { wrong(l, n, 'waits for itself'); return held(l, n, key); }
    l.is[n.i] = 1;
    for (const p of n.problems) say(p);
    if (n.loop) deaf(l, n, key);
    const v = n.loop ? held(l, n, key) : compute(l, n, key);
    l.is[n.i] = 2;
    return l.values[n.i] = values[key] = v;
  }
  function compute(l: Live, n: NodeIx, key: string): Values {
    switch (n.kind) {
      case 'code': {
        if (n.delay) return delayed(l, n, key);
        const before = last(l, key), i = inputs(l, n, before);
        return settled(l, n, before, i, update(l, n, key, i));
      }
      case 'out': return inputs(l, n);
      case 'in': {   // the inputs of the node that stands for this run, one graph above
        const at = l.run.node === null ? undefined : l.parent?.ix.byId.get(l.run.node);
        return at && at.use === l.run.part ? inputs(l.parent!, at) : nothing(n);
      }
      case 'block': below(l, n); return leaving(l.kids.get(n.id)?.[0], n);   // a played one has no such run: it speaks through its Automata
      case 'automata': {
        below(l, n);
        let deepest: Live | undefined;
        const plays = l.plays.get(n.id) ?? [];
        for (const k of plays) if (!deepest || k.run.by!.split('/').length > deepest.run.by!.split('/').length) deepest = k;
        const at = own(visit.machines, key)?.at, m = n.node.machine;
        const now: Values = { ...leaving(deepest, n), State: (at !== undefined && own(m?.states, at)?.name) || null };
        const f = pass({ visit, key, machine: m, shown: deepest?.run, several: plays.length > 1, last: last(l, key), before: state.t, t, films: values, lastFilms: state.last, lamps: pin => ix.lamps(l.ix.path, n.id, pin) }, kept(l, n, key)?.m as Shown | undefined, now);
        if (f.memory) memory[key] = { sig: n.sig, m: f.memory } satisfies Kept;
        return f.out;
      }
      case 'puck': {
        below(l, n);
        const kids = (l.kids.get(n.id) ?? []).filter(k => k.run.puck !== undefined && visit.pucks[k.run.puck]?.here).sort((a, b) => a.run.puck! - b.run.puck!);
        if (n.node.puck !== undefined) return leaving(kids.find(k => k.run.puck === n.node.puck), n);
        const each = kids.map(k => leaving(k, n)), v: Values = {};
        const before = last(l, key);
        for (const p of n.outs) { const now = each.map(e => e[p.name]!), old = own(before, p.name); v[p.name] = old !== undefined && alike(old, now) ? old : now; }
        return v;
      }
      default: return {};
    }
  }
  /** What stands in `values` for it. When nothing is new it is the object of the last frame: so who sends it on, or draws it, sees that at once. */
  function settled(l: Live, n: NodeIx, before: Values | undefined, i: Values, v: Values): Values {
    if (v === before) return v;
    const old = before && had.get(before), quiet = !troubled, set = setOf(l, n);
    if (before) for (const p of n.outs) if (v[p.name] !== before[p.name] && alike(v[p.name], own(before, p.name))) v[p.name] = before[p.name]!;
    if (old && old.use === n.use && old.in === i && alike(old.set, set) && old.quiet === quiet && n.outs.every(p => v[p.name] === before[p.name])) return before;
    // The inputs of the same object twice: what a node of the room gives is what it gets.
    const now = n.room ? i === before ? { ...i } : i : n.drawn ? { ...i, ...v } : v;
    had.set(now, { use: n.use, in: i, set, quiet });
    if (n.feeds) feed(now, { run: l.run.id, node: n.id, use: n.use, in: n.use === MODEL_PARTS ? { ...i, ...chosenOf(v) } : n.use === TOUCH_PLACES && table ? { ...i, '#table': [table.width, table.height] } : i, set, since: l.run.since });
    return now;
  }
  const nothing = (n: NodeIx): Values => Object.fromEntries(n.outs.map(p => [p.name, null]));
  /** What arrives on *Out* of that run, for the pins of `n`. */
  function leaving(k: Live | undefined, n: NodeIx): Values {
    const v = nothing(n), o = k?.ix.out;
    if (o) { const from = need(k!, o); for (const p of n.outs) v[p.name] = own(from, p.name) ?? null; }
    return v;
  }
  function below(l: Live, n: NodeIx): void { for (const k of (n.kind === 'automata' ? l.plays : l.kids).get(n.id) ?? []) all(k); }

  // ---- one node of the library
  const kept = (l: Live, n: NodeIx, key: string): Kept | undefined => { const k = l.fresh ? undefined : own(state.memory, key) as Kept | undefined; return k?.sig === n.sig ? k : undefined; };
  /** What it should have heard is lost: that is said, never silent. */
  function deaf(l: Live, n: NodeIx, key: string): void { for (const e of events.get(key) ?? []) if (n.hears.has(e.pin)) wrong(l, n, `did not hear ${e.pin}`); }
  /** A node that is not computed this frame goes on later from where it was. */
  function keep(l: Live, n: NodeIx, key: string): void { const k = kept(l, n, key), d = l.fresh ? 0 : own(state.draws, key); if (k) memory[key] = k; if (d) draws[key] = d; }
  const waiting: [Live, NodeIx, string][] = [];
  /** Gives what it remembers now; what arrives this frame is read when all the others are done. */
  function delayed(l: Live, n: NodeIx, key: string): Values {
    waiting.push([l, n, key]);
    const k = kept(l, n, key), pin = n.outs[0]!;
    // What the channel holds now. What this node writes is there in the next image, so a wire may go round through it.
    if (n.use === CHANNEL_NODE) return { [pin.name]: channelNow({ set: n.set, channel: id => channel(id, l.puck, l, n) }) };
    if (n.use === FEEDBACK) return { [pin.name]: k ? k.m as Value : unsized(l.run.id, n.id) };
    return { [pin.name]: k ? k.m as Value : pin.value ?? null };
  }
  /** Looked up only when a node asks. Of the last frame: the PuckPage may be computed after the node that asks. */
  function shownBefore(l: Live): string | undefined {
    const at = l.run.puck === undefined ? undefined : l.ix.nodes.reduce<NodeIx | undefined>((a, n) => (n.use === 'artlux/puck-page@1' && (!a || cmp(n.id, a.id) < 0) ? n : a), undefined), v = at && last(l, `${l.run.id}/${at.id}`)?.['Puck UI'];
    return v && typeof v === 'object' && 'page' in v ? v.page : undefined;
  }
  function update(l: Live, n: NodeIx, key: string, input: Values): Values {
    troubled = false;
    const def = n.def!, set = setOf(l, n), was = kept(l, n, key), heard = events.get(key), head = heads.get(key), gave = gaves.get(key), known = last(l, key), old = known && had.get(known);
    // It looks at nothing but its inputs, and they are the same.
    if (old && old.use === n.use && old.quiet && old.in === input && alike(old.set, set) && !gave && STEADY.has(def)) { keep(l, n, key); return known; }
    let drawn = l.fresh ? 0 : own(state.draws, key) ?? 0, m = was?.m, good = true;
    const bad = (text: string) => { good = false; wrong(l, n, text); }, before = last(l, key);
    // Added or built again while the run goes on: it starts now, and has not lived the time since the last frame.
    const dt = !l.fresh && (!before || def.create && !was) ? 0 : l.dt;
    const ctx: NodeCtx = { t, dt, since: l.run.since, run: l.run.id, node: n.id, set, ...(l.puck !== undefined && { puck: l.puck }), ...(head && { head }), ...(gave && { gave }), pucks: frame.pucks, touches: frame.touches, ...(frame.screens && { screens: frame.screens }), ...(frame.taken && { taken: frame.taken }), ...(table && { table }), ups, placed, resumed, ...(frame.clock && { clock: frame.clock }), ...(frame.films && { films: frame.films }), ...(frame.av && { av: frame.av }), ...(frame.show && { show: frame.show }),
      events: heard ? heard.filter(e => n.hears.has(e.pin)).sort((a, b) => a.t - b.t) : NONE,
      wired: pin => n.wired.has(pin), given: pin => { const v = own(n.node.in, pin); return n.wired.has(pin) ? 'wire' : v === undefined ? undefined : 'channel' in v ? 'channel' : 'value'; },
      channel: (id, puck) => channel(id, puck ?? l.puck, l, n), limits: id => { const c = own(project.channels, id); return { ...(c?.min !== undefined && { min: c.min }), ...(c?.max !== undefined && { max: c.max }), ...(c?.write === 'logic' && { locked: true as const }), ...(c?.of === 'puck' && { puck: true as const }) }; }, get page() { return shownBefore(l); }, pageNamed: name => l.ix.part && pageNamed(l.ix.part.graph, name), random: () => chance(visit.chance, visit.visit, l.run.id, n.id, drawn++) };
    const out: Values = {}, fires: typeof fired = [], sends: Write[] = []; let asks: ShowWish | undefined;
    try {
      if (!was && def.create && !plain(m = def.create(ctx))) throw new Error('remembers something that cannot be saved');
      const r = def.update(ctx, input, m);
      asks = r.show;
      if (r.problem) wrong(l, n, r.problem);   // it goes on: only said
      if (r.memory !== undefined) { if (plain(r.memory)) m = r.memory; else bad('remembers something that cannot be saved'); }
      for (const p of n.outs) {
        const v = own(r.out, p.name), ok = v === null || (fits(v, p.kind) || (p.many === true || p.also?.includes('list') === true) && Array.isArray(v) && (allOf(v, p.kind) || v.every(x => fits(x, p.kind)))) && plain(v);
        if (!ok) bad(`${p.name} is not a ${p.kind}`);
        out[p.name] = !ok ? still(before, p) ?? p.value ?? null : typeof v === 'number' ? v + 0 : v as Value;
      }
      for (const f of r.fire ?? []) {
        if (!n.fires.has(f.pin) || f.data !== undefined && !plain(f.data)) { bad(`cannot fire ${f.pin}`); continue; }
        fires.push({ t: f.t !== undefined && Number.isFinite(f.t) ? Math.min(f.t, t) : t, kind: 'fired', run: l.run.id, node: n.id, pin: f.pin, ...(f.data !== undefined && { data: f.data }) });
      }
      for (const w of r.write ?? []) {
        if (!plain(w.value)) { bad(`writes something that is not a number in ${w.channel}`); continue; }
        const mine = l.puck !== undefined && own(project.channels, w.channel)?.of === 'puck';
        sends.push({ channel: w.channel, value: w.value, ...(mine && { puck: l.puck! }), author: { by: 'node', run: l.run.id, node: n.id } });
      }
    } catch (e) {
      wrong(l, n, e instanceof Error ? e.message : 'error');
      deaf(l, n, key);
      keep(l, n, key);
      if (drawn) draws[key] = drawn;   // so the next frame has other numbers
      return held(l, n, key);
    }
    // All or nothing: an event may leave only with the memory that it has left, or it would leave again at every frame, or never.
    if (good) { for (const f of fires) fired.push(f); for (const w of sends) writes.push(w); if (asks) wishes.push(asks); if (m !== undefined) memory[key] = { sig: n.sig, m } satisfies Kept; }
    else { deaf(l, n, key); keep(l, n, key); }
    if (drawn) draws[key] = drawn;
    return out;
  }

  // ---- everything, from the project down; then the runs nobody asked for: those inside a loop (the value is held, but a film there
  // must still end), and those of a visit that does not fit the document
  function all(l: Live): void {
    if (l.begun) return;
    l.begun = true;
    for (const p of l.ix.loops) say(p);
    for (const n of l.ix.order) {
      need(l, n);
      if (n.loop) keep(l, n, `${l.run.id}/${n.id}`);
    }
  }
  for (const l of live.values()) if (l.run.parent === null) all(l);
  for (const l of live.values()) all(l);
  for (const [l, n, key] of waiting) {
    const before = last(l, key), i = inputs(l, n, before);
    update(l, n, key, i);
    if (n.feeds) values[key] = l.values[n.i] = settled(l, n, before, i, { ...values[key]! });
  }

  // ---- nodes that are not in the document now. An Undo may bring them back while their run goes on: they keep what they remember.
  const absent = (key: string): boolean => {
    const i = key.indexOf('/'), id = Number(key.slice(0, i)), run = own(visit.runs, String(id));
    return run !== undefined && !fresh.has(id) && !live.get(id)?.ix.byId.has(key.slice(i + 1));
  };
  // Oldest first, before the present ones: so the next frame finds them in the order they left, and the oldest are forgotten first.
  const withAbsent = <T>(now: Record<string, T>, before: Record<string, T>): Record<string, T> => { const l = Object.keys(before).filter(absent).slice(-ABSENT); return l.length ? { ...Object.fromEntries(l.map(k => [k, before[k]!])), ...now } : now; };
  for (const [key, heard] of events) {
    const i = key.indexOf('/'), id = Number(key.slice(0, i)), run = own(visit.runs, String(id)), node = key.slice(i + 1), n = live.get(id)?.ix.byId.get(node);
    if (run && n?.kind !== 'code') for (const e of heard) say({ level: 'error', text: `${n?.name ?? node}: did not hear ${e.pin}`, part: run.part, node });   // an ended run has nobody to tell
  }

  for (const key of gaves.keys()) {
    const i = key.indexOf('/'), l = live.get(Number(key.slice(0, i))), n = l?.ix.byId.get(key.slice(i + 1));
    if (l && n && !GIVEN.has(n.use)) wrong(l, n, 'a scene gave it values, but it has no code');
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
  const now = fired.findIndex(f => f.t >= t), cut = now < 0 ? fired.length : now, inputsOut: Input[] = [...fired.slice(0, cut), ...(writes.length ? [{ t, kind: 'writes' as const, writes }] : []), ...fired.slice(cut)];
  // A run without any node leaves a mark, or its first node, added later, would think that the run begins.
  const empty = Object.values(visit.runs).filter(r => !live.get(r.id)?.ix.nodes.length), seen = empty.length ? { ...values, ...Object.fromEntries(empty.map(r => [`${r.id}/`, {}])) } : values;
  return { state: { t, memory: withAbsent(memory, state.memory), last: seen, draws: withAbsent(draws, state.draws) }, values, inputs: inputsOut, problems, ...(wishes.length && { show: wishes }) };
};
