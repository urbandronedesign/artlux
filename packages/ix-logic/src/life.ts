// Runs and machines: what starts when a state is entered, and that nothing is left when it is left.
import { MAX_DEPTH, PUCKS, stateOn } from '@artlux/ix-contracts';
import type { Arrow, Id, MachineKey, MachineRun, PuckId, Run, RunId } from '@artlux/ix-contracts';
import { opens } from './channels.ts';
import { graphOf, machineName, machines, nodeName, nodeOf, place, puckOf, queue, runDepth, runIds, runName, say, stateOf } from './draft.ts';
import type { Draft, Place } from './draft.ts';
import { own } from './model.ts';
import type { MachineIx } from './model.ts';

/** Ten blocks that each hold ten blocks are a million runs: the app must survive that drawing. */
const MAX_RUNS = 1000;

const DEEP = `it stands more than ${MAX_DEPTH} levels deep`;

/** An event the machinery makes by itself. When nobody has a wire on it, nothing is lost, so nothing is said. */
function announce(d: Draft, run: RunId, node: Id, pin: string): void {
  if (graphOf(d, run)?.wires.get(node)?.has(pin)) queue(d, { run, node, pin });
}

export function startRun(d: Draft, parent: RunId, node: Id, how: { by?: MachineKey; puck?: PuckId } = {}): RunId | null {
  const part = nodeOf(d, parent, node)?.use, g = part === undefined ? undefined : d.ix.graphs.get(part), no = (why: string) => { say(d, 'refused', `${nodeName(d, parent, node)} is not started: ${why}`, { run: parent }); return null; };
  if (part === undefined) return no('this node does not exist');
  if (!g || part === 'root') return no(part.startsWith('block:') || part.startsWith('puck:') ? `there is no ${part.replace(':', ' ')} in the project` : 'it is not a block');
  if (how.by !== undefined && !part.startsWith('block:')) return no('a state plays only a block');
  if (graphOf(d, parent)?.frames.has(node)) return no('it runs many times by itself, and no state can play it');
  for (let r: Run | undefined = d.v.runs[parent]; r; r = r.parent === null ? undefined : d.v.runs[r.parent]) if (r.part === part) return no(`${g.name} contains itself`);
  if ((how.by === undefined ? runDepth(d, parent) : place(d, how.by).depth) >= MAX_DEPTH) return no(DEEP);
  if (Object.keys(d.v.runs).length >= MAX_RUNS) return no(`${MAX_RUNS} blocks run already`);
  const id = d.v.nextRun++;
  d.v.runs[id] = { id, part, node, parent, ...how, since: d.v.now };
  d.started.add(id);
  d.orders.push({ t: d.v.now, kind: 'start', run: id });
  startGraph(d, id);
  return id;
}

/** Everything that lives as long as the graph of this run. */
export function startGraph(d: Draft, run: RunId): void {
  const g = graphOf(d, run); if (!g) return;
  for (const n of g.ins) announce(d, run, n, 'start');
  for (const [n, m] of g.machines) startMachine(d, { key: `${run}/${n}`, run, node: n, path: [], depth: runDepth(d, run) }, m);
  for (const n of g.free) startRun(d, run, n);
  if (run) for (const n of g.pucks) say(d, 'refused', `${nodeName(d, run, n)} is not started: a puck UI stands in the project's own graph only`, { run });
}

export function startMachine(d: Draft, at: Place, m: MachineIx): void {
  const last = at.path.at(-1) ?? at.node;
  if (last.includes('/')) say(d, 'refused', `${machineName(d, at)} is not started: its id holds a "/"`, { machine: at.key });      // the key could not be read back
  else if (at.depth > MAX_DEPTH) say(d, 'refused', `${machineName(d, at)} is not started: ${DEEP}`, { machine: at.key });
  else if (!m.states.has(m.first)) say(d, 'refused', `${machineName(d, at)} is not started: it has no first state`, { machine: at.key });
  else enter(d, at, m, m.first);
}

export function enter(d: Draft, at: Place, m: MachineIx, to: Id, by?: Arrow): void {
  const st = m.states.get(to)!, name = machineName(d, at), more = { machine: at.key, ...(by && { arrow: by.id }) };
  if (!d.v.machines[at.key]) d.sorted = null;
  // Only an arrow fades: a first state, *go* and an edit come without one. The logic itself never reads it.
  d.v.machines[at.key] = { at: to, since: d.v.now, ...(by && Number.isFinite(by.fade) && by.fade! > 0 && { fade: by.fade! }), was: {} };
  const entry = (d.entries.get(at.key) ?? 0) + 1; d.entries.set(at.key, entry); d.fresh.add(at.key);
  say(d, 'enter', `${name}: ${st.name}`, { ...more, state: to });
  for (const b of st.broken) say(d, 'refused', `${name}, ${st.name}: ${b}`, more);
  if (Array.isArray(st.state.sets)) for (const set of st.state.sets) if (set) d.sets.push({ at, entry, state: `${name}, ${st.name}`, puck: puckOf(d, at.run), set });
  if (st.state.play != null) startRun(d, at.run, st.state.play, { by: at.key });
  if (st.inside) startMachine(d, inside(at, to), st.inside);
  if (st.state.end) {
    const up = at.key.slice(0, at.key.lastIndexOf('/')), outer = d.v.machines[up];
    if (!at.path.length) announce(d, at.run, at.node, 'finished'); else if (outer) d.v.machines[up] = { ...outer, statesFinished: true };
  }
}
export const inside = (at: Place, state: Id): Place => ({ ...at, key: `${at.key}/${state}`, path: [...at.path, state], depth: at.depth + 1 });

/** The state is left: its block, its states inside, and all they had started. The machine itself stays. */
export function leave(d: Draft, at: Place, by?: Arrow): void {
  say(d, 'leave', `${machineName(d, at)}: leaves ${stateOf(d, at, d.v.machines[at.key]!)?.name ?? d.v.machines[at.key]!.at}`, { machine: at.key, state: d.v.machines[at.key]!.at, ...(by && { arrow: by.id }) });
  const under = (k: MachineKey) => k.startsWith(`${at.key}/`);
  stopRuns(d, runIds(d).filter(id => { const k = d.v.runs[id]!.by; return k === at.key || (k !== undefined && under(k)); }));
  drop(d, machines(d).filter(p => under(p.key)));
}
function drop(d: Draft, gone: Place[]): void {
  for (const p of gone) say(d, 'leave', `${machineName(d, p)}: stopped in ${stateOf(d, p, d.v.machines[p.key]!)?.name ?? d.v.machines[p.key]!.at}`, { machine: p.key, state: d.v.machines[p.key]!.at });
  for (const p of gone) { delete d.v.machines[p.key]; d.sorted = null; }
}
export function dropMachine(d: Draft, at: Place): void { leave(d, at); delete d.v.machines[at.key]; d.sorted = null; }

/** With all that runs inside them, deepest first. */
export function stopRuns(d: Draft, ids: RunId[]): void {
  const gone = new Set(ids);
  if (!gone.size) return;
  for (const id of runIds(d)) { const r = d.v.runs[id]!; if (r.parent !== null && gone.has(r.parent)) gone.add(id); }      // a child is always younger than its parent
  drop(d, machines(d).filter(p => gone.has(p.run)));
  const at = [...gone].map(id => ({ id, depth: runDepth(d, id) })).sort((a, b) => b.depth - a.depth || a.id - b.id);
  for (const { id } of at) {
    if (d.started.delete(id)) d.orders = d.orders.filter(o => !(o.kind === 'start' && o.run === id)); else if (id !== 0) d.orders.push({ t: d.v.now, kind: 'stop', run: id });      // the project itself is told by *newVisit*
    delete d.v.runs[id];
  }
}

/** A value arrow counts from what is true at the end of the round in which its state was entered. After a cut, *also if already true* has had its turn. */
export function baseline(d: Draft, cut = false): void {
  for (const key of d.fresh) {      // only reads: their order means nothing here
    const at = place(d, key), m = d.v.machines[key], was: MachineRun['was'] = { ...m?.was };
    if (!m) continue;
    for (const a of stateOf(d, at, m)?.arrows ?? []) if (!Object.hasOwn(was, a.id)) was[a.id] = 'value' in a.when && (!a.when.already || cut) && opens(d, a, at.run);
    d.v.machines[key] = { ...m, was };
  }
  d.fresh.clear();
}
/** After an edit, what a known arrow asks may be true already: that is the author's doing, not something that happened. */
export function reread(d: Draft): void {
  for (const at of machines(d)) {
    const m = d.v.machines[at.key]!, was = { ...m.was };
    for (const a of stateOf(d, at, m)?.arrows ?? []) if ('value' in a.when && Object.hasOwn(was, a.id)) was[a.id] = opens(d, a, at.run);
    d.v.machines[at.key] = { ...m, was };
  }
}

/** The UI of this puck: that of a state that is active now, else that of the scene that plays now, else one that is always there; and of those the node made for it, else the one for every puck. A PuckRun holds one run, so one node wins, by id. */
export function puckNode(d: Draft, puck: PuckId): Id | undefined {
  const g = d.ix.graphs.get('root')!, playing = g.during ? new Set(Object.values(d.v.runs).filter(r => r.parent === 0).map(r => r.node)) : null;
  const of = (p: PuckId | undefined, when: 'state' | 'scene' | 'always') => g.pucks.filter(n => { const x = g.nodes.get(n)!; return (x.puck ?? undefined) === p && (x.states ? when === 'state' && x.states.some(s => stateOn(d.v, s, 0)) : x.during !== undefined ? when === 'scene' && playing!.has(x.during) : when === 'always'); });
  const all = (['state', 'scene', 'always'] as const).flatMap(w => [of(puck, w), of(undefined, w)]).find(l => l.length) ?? [];
  for (const n of all.slice(1)) say(d, 'refused', `${nodeName(d, 0, n)} is not started: puck ${puck} already has ${nodeName(d, 0, all[0]!)}`);
  return all[0];
}
export function startPuck(d: Draft, puck: PuckId): void {
  const n = puckNode(d, puck);
  // The run must find its channels: they are set before it starts.
  if (n !== undefined) d.v.pucks[puck] = { ...d.v.pucks[puck]!, run: startRun(d, 0, n, { puck }) };
}

/** Another scene plays: each puck gets the UI that it has there. What a puck itself has chosen (its channels) stays. True: one was changed. */
export function reseat(d: Draft): boolean {
  if (!d.ix.graphs.get('root')!.during) return false;
  let moved = false;
  for (const puck of PUCKS) {
    const p = d.v.pucks[puck]; if (!p?.here) continue;
    const was = p.run === null ? undefined : d.v.runs[p.run]?.node;
    if (was === puckNode(d, puck)) continue;
    if (p.run !== null) stopRuns(d, [p.run]);
    d.v.pucks[puck] = { ...d.v.pucks[puck]!, run: null };
    startPuck(d, puck); moved = true;
  }
  return moved;
}

/** The document changed under the visit: what still has a meaning goes on. */
export function refit(d: Draft): void {
  const known = (id: RunId) => d.ix.graphs.has(d.v.runs[id]!.part);
  const stop = (id: RunId) => { const r = d.v.runs[id]!; say(d, 'edited', `${runName(d, id)}: stopped, its node changed or is gone`, { run: r.id }); stopRuns(d, [id]); };
  const fits = (id: RunId, node: Id | undefined) => { const r = d.v.runs[id]!; return r.node === node && known(id) && nodeOf(d, r.parent!, r.node!)?.use === r.part; };
  // What had finished runs again: whoever waits above must not leave on the old news.
  function unfinish(at: Place): void {
    if (at.path.length) { const key = at.key.slice(0, at.key.lastIndexOf('/')), { statesFinished: _, ...rest } = d.v.machines[key]!; d.v.machines[key] = rest; return; }
    // Its *finished* may have crossed blocks that no state plays: up by the wires, to the block that a state plays.
    let run = d.v.runs[at.run], node = at.node, outs = goesOut(at.run, node, ['finished']);
    for (; run && run.by === undefined && run.parent !== null && outs.length; run = d.v.runs[run.parent]) { node = run.node!; outs = goesOut(run.parent, node, outs); }
    const m = run?.by === undefined ? undefined : d.v.machines[run.by];
    if (!m?.blockFinished || (run!.id !== at.run && !outs.includes('finished'))) return;
    const { blockFinished, ...rest } = m, left = blockFinished.filter(id => id !== node);
    d.v.machines[run!.by!] = left.length ? { ...rest, blockFinished: left } : rest;
  }
  /** The outputs of the part that these pins of a node are wired to. */
  function goesOut(run: RunId, node: Id, pins: string[]): string[] {
    const g = graphOf(d, run);
    return pins.flatMap(p => g?.wires.get(node)?.get(p) ?? []).filter(([n]) => g!.nodes.get(n)?.use === 'out').map(([, p]) => p);
  }
  function graph(run: RunId): void {
    const g = graphOf(d, run)!, kids = runIds(d).filter(id => { const r = d.v.runs[id]!; return r.parent === run && r.by === undefined && r.puck === undefined; });
    for (const id of kids) if (g.free.includes(d.v.runs[id]!.node!) && fits(id, d.v.runs[id]!.node!)) graph(id); else stop(id);
    for (const at of machines(d)) if (at.run === run && !at.path.length && !g.machines.has(at.node) && d.v.machines[at.key]) { say(d, 'edited', `${at.node}: this Automata is gone`, { machine: at.key }); dropMachine(d, at); }
    for (const [n, m] of g.machines) machine({ key: `${run}/${n}`, run, node: n, path: [], depth: runDepth(d, run) }, m);
    const has = new Set(kids.filter(id => d.v.runs[id]).map(id => d.v.runs[id]!.node));
    for (const n of g.free) if (!has.has(n)) startRun(d, run, n);
  }
  function machine(at: Place, mx: MachineIx): void {
    const m = d.v.machines[at.key], st = m && mx.states.get(m.at);
    if (!m) return startMachine(d, at, mx);
    if (!st) { say(d, 'edited', `${machineName(d, at)}: its state is gone, so it goes back to the first one`, { machine: at.key }); dropMachine(d, at); unfinish(at); return startMachine(d, at, mx); }
    const was: MachineRun['was'] = {}, added: NonNullable<MachineRun['added']> = {}, now: MachineRun = d.v.machines[at.key] = { ...m, was };
    for (const a of st.arrows) {
      const known = own(m.was, a.id), from = own(m.added, a.id);
      if (known !== undefined) was[a.id] = known;
      if ('after' in a.when && (known === undefined || from !== undefined)) added[a.id] = from ?? d.v.now;
    }
    if (Object.keys(added).length) now.added = added; else delete now.added;
    d.fresh.add(at.key);
    const run = runIds(d).find(id => d.v.runs[id]!.by === at.key), play = st.state.play ?? undefined;
    if (run !== undefined && fits(run, play)) graph(run);
    else {
      if (run !== undefined) { stop(run); delete now.blockFinished; }
      if (play !== undefined) startRun(d, at.run, play, { by: at.key });
    }
    // Made an *end* while we stand on it: the states inside have finished. Outside, *finished* is an event: it is not made by an edit.
    const up = at.key.slice(0, at.key.lastIndexOf('/')), outer = d.v.machines[up];
    if (st.state.end && at.path.length && outer && !outer.statesFinished) d.v.machines[up] = { ...outer, statesFinished: true };
    const deep = inside(at, m.at), old = d.v.machines[deep.key];
    if (st.inside) machine(deep, st.inside);
    else if (old) { say(d, 'edited', `${machineName(d, at)}: ${st.name} has no states inside any more`, { machine: at.key }); dropMachine(d, deep); delete d.v.machines[at.key]!.statesFinished; }
  }
  graph(0);
  for (const puck of PUCKS) {
    const p = d.v.pucks[puck]; if (!p?.here) continue;
    if (p.run !== null && d.v.runs[p.run]) { if (fits(p.run, puckNode(d, puck))) { graph(p.run); continue; } stop(p.run); }
    d.v.pucks[puck] = { ...d.v.pucks[puck]!, run: null };
    startPuck(d, puck);
  }
}
