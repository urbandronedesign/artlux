// The one function that moves a visit (build.md §4): time first, moment by moment, then the input, each played to its end in rounds.
import { FORMAT, MAX_EVENTS, MAX_ROUNDS, MAX_TIMERS, PUCKS } from '@artlux/ix-contracts';
import type { Input, StartVisit, Step, StepResult, Visit } from '@artlux/ix-contracts';
import { applySets, applyWrites, firstValues, truth } from './channels.ts';
import { draft, dueAt, machineOf, nodeName, nodeOf, place, queue, runIds, say, some, stateOf } from './draft.ts';
import type { Draft, View } from './draft.ts';
import { choose, route } from './events.ts';
import { baseline, enter, leave, refit, reread, reseat, startGraph, startPuck, stopRuns } from './life.ts';
import { indexOf } from './model.ts';

export const startVisit: StartVisit = (project, t, chance) => {
  const now = Number.isFinite(t) ? t : 0;
  const d = draft(indexOf(project), { format: FORMAT, now, visit: 0, nextRun: 1, runs: {}, machines: {}, channels: {}, pucks: {}, ...(Number.isFinite(chance) && { chance: chance! }) });
  begin(d);
  rounds(d);
  return done(d);
};

export const step: Step = (project, visit, input) => {
  if (!whole(visit)) return repair(project, visit, input);
  const ix = indexOf(project), t = Number.isFinite(input.t) ? Math.max(input.t, visit.now) : visit.now;      // older than the visit: now
  if (input.kind === 'time' && nextTimer({ ix, v: visit }) > t) return { visit: t === visit.now ? visit : { ...visit, now: t }, orders: [], log: [] };
  const d = draft(ix, visit);
  let late = false;
  if (input.kind === 'edited') reread(d);      // the timers before the edit already see the new file: it must not make them leave by a value
  for (let n = 0; ; n++) {
    const due = nextTimer(d);
    if (due > t) break;
    if (n === MAX_TIMERS || d.total >= MAX_EVENTS) { late = true; say(d, 'cut', `${n} timers in one step: the others are ${input.kind === 'newVisit' ? 'dropped with the old visit' : 'played by the next one'}`); break; }
    d.v.now = due;
    if (!rounds(d)) continue;
    // A ring would turn again at every timer of the night.
    if (nextTimer(d) <= t) { late = true; say(d, 'cut', `a chain was cut, so the other timers are ${input.kind === 'newVisit' ? 'dropped with the old visit' : 'played by the next step'}`); }
    break;
  }
  // Cut: the clock stays at the last timer, so the others keep their exact time, and the input counts as then. But it must move, always.
  // A new visit has no use for the old timers: it begins when it is asked for.
  if (!late || input.kind === 'newVisit' || d.v.now === visit.now) d.v.now = t;
  if (input.kind !== 'time') { receive(d, input); rounds(d); }
  return done(d);
};
/** Read from a disk after a crash, so it may be anything. Only what would break a step; the rest is met on the way. */
function whole(v: Visit): boolean {
  if (!v?.runs?.[0] || !v.machines || !v.channels || !v.pucks || !Number.isFinite(v.now) || !Number.isFinite(v.nextRun)) return false;
  for (const k in v.runs) {
    const r = v.runs[k];
    if (!r || String(r.id) !== k) return false;
    // A child is younger than its parent: so going up always ends.
    if (r.id !== 0 && !(r.parent !== null && r.parent < r.id && v.runs[r.parent] && (r.by === undefined || r.by.startsWith(`${r.parent}/`)))) return false;
  }
  for (const k in v.machines) { const m = v.machines[k]; if (!m?.was || (m.blockFinished !== undefined && !Array.isArray(m.blockFinished))) return false; }
  return true;
}
/** What can be kept is what a new visit keeps: the pucks on the table, the channels marked so, and the numbers of the runs. */
function repair(project: Parameters<Step>[0], old: Visit | null, input: Input): StepResult {
  const now = [input.t, old?.now].filter(x => Number.isFinite(x)) as number[], used = Object.keys(old?.runs ?? {}).map(Number).filter(Number.isFinite), pucks: Visit['pucks'] = {};
  for (const p of PUCKS) if (old?.pucks?.[p]) pucks[p] = { here: !!old.pucks[p].here, run: null, channels: old.pucks[p].channels ?? {} };
  const d = draft(indexOf(project), { format: FORMAT, now: Math.max(...now, 0), visit: Number.isFinite(old?.visit) ? old!.visit : 0, nextRun: used.reduce((a, x) => Math.max(a, x + 1), Number.isFinite(old?.nextRun) ? Math.max(1, old!.nextRun) : 1), runs: {}, machines: {}, channels: old?.channels ?? {}, pucks, ...(Number.isFinite(old?.chance) && { chance: old!.chance! }) });
  say(d, 'refused', 'the visit is damaged and cannot go on: a new one starts');
  begin(d); rounds(d);
  if (input.kind !== 'time' && input.kind !== 'newVisit') { receive(d, input); rounds(d); }
  return done(d);
}
function done(d: Draft): StepResult {
  if (d.unsaid) say(d, 'cut', `the log of this step is full: ${d.unsaid} more lines are not written`);
  return { visit: d.v, orders: d.orders, log: d.log };
}

/** The next moment at which a time arrow becomes ready. One already due counts only if it can leave: it was cut before its turn. */
function nextTimer(d: View): number {
  let next = Infinity;
  for (const key in d.v.machines) {
    const m = d.v.machines[key]!, slash = key.indexOf('/'), deep = key.indexOf('/', slash + 1) > 0;
    // Most machines have one level: read its state without taking the key apart (this runs in every frame).
    const run = d.v.runs[key.slice(0, slash)], g = run && d.ix.graphs.get(run.part);
    const st = deep ? stateOf(d, place(d, key), m) : g?.machines.get(key.slice(slash + 1))?.states.get(m.at);
    if (st) for (const a of st.arrows) if ('after' in a.when && Object.hasOwn(m.was, a.id)) {
      const due = dueAt(m, a.id, a.when.after);
      if (due > d.v.now) { if (due < next) next = due; } else if (truth(d, a.if, run!.id)) return d.v.now;
    }
  }
  return next;
}

/** Then the pucks, for a move may have changed the scene. A puck UI that begins may write a channel, which may change it once more. */
function rounds(d: Draft): boolean {
  let cut = turns(d);
  for (let n = 0; !cut && n < MAX_SCENES && reseat(d); n++) cut = turns(d);
  return cut;
}
const MAX_SCENES = 4;
/** The first round is the input itself, already in the queue or in the channels. Each round reads one picture, then all move. True: the chain was cut. */
function turns(d: Draft): boolean {
  d.sent = 0;
  close(d);
  for (let n = 1; ; n++) {
    const events = d.queue; d.queue = []; d.started.clear();
    if (n > MAX_ROUNDS) {
      const left = choose(d, new Map()).filter(m => !('after' in m.arrow.when));      // a time is not lost: it is played next
      if (!events.length && !left.length) return false;
      say(d, 'cut', `the chain is cut after ${MAX_ROUNDS} rounds. Not played: ${some([...events.map(e => e.name), ...left.map(m => `the arrow ${m.arrow.id} of ${nodeName(d, m.at.run, m.at.node)}`)])}`);
      // What became true has had its chance: without this the same chain would start again at the next touch.
      for (const { at } of left) { d.v.machines[at.key] = { ...d.v.machines[at.key]!, was: {} }; d.fresh.add(at.key); }
      baseline(d, true);
      return true;
    }
    const moves = choose(d, route(d, events));
    for (const { at, arrow } of moves) {
      const m = machineOf(d, at);
      if (!m || !d.v.machines[at.key]) continue;
      leave(d, at, arrow);
      enter(d, at, m, arrow.to, arrow);
    }
    close(d);
    if (!moves.length && !d.queue.length) return d.sent >= MAX_EVENTS;
  }
}
/** The end of a round: all writes, then what the arrows start from. */
function close(d: Draft): void { applySets(d); baseline(d); }

function begin(d: Draft): void {
  d.v.visit++;
  d.orders.push({ t: d.v.now, kind: 'newVisit' });
  stopRuns(d, runIds(d));
  d.v.channels = firstValues(d, 'table', undefined, d.v.channels);
  for (const p of PUCKS) { const old = d.v.pucks[p]; if (old) d.v.pucks[p] = { here: old.here, run: null, channels: old.here ? firstValues(d, 'puck', p, old.channels) : {} }; }
  d.v.runs[0] = { id: 0, part: 'root', node: null, parent: null, since: d.v.now };
  startGraph(d, 0);
  for (const p of PUCKS) if (d.v.pucks[p]?.here) startPuck(d, p);
}

function receive(d: Draft, input: Input): void {
  d.started.clear();
  switch (input.kind) {
    case 'time': return;
    case 'fired': {
      const { run, node, pin, data } = input;
      if (!d.v.runs[run]) say(d, 'late', `"${pin}" of ${node}: run ${run} has ended, so it is ignored`, { run });
      else if (!nodeOf(d, run, node)) say(d, 'refused', `"${pin}" comes from a node that does not exist: ${node}`, { run });
      else queue(d, { run, node, pin, ...(data !== undefined && { data }) });
      return;
    }
    case 'writes': return applyWrites(d, input.writes);
    case 'puck': {
      const p = input.puck, old = d.v.pucks[p], here = !!old?.here;
      if (!PUCKS.includes(p)) return say(d, 'refused', `there is no puck ${p}`);
      if (here === (input.is === 'placed')) return say(d, 'refused', `puck ${p} is ${here ? 'already' : 'not'} on the table`);
      if (here) { if (old!.run !== null) stopRuns(d, [old!.run]); d.v.pucks[p] = { here: false, run: null, channels: {} }; return; }
      d.v.pucks[p] = { here: true, run: null, channels: firstValues(d, 'puck', p) };
      return startPuck(d, p);
    }
    case 'newVisit': return begin(d);
    case 'go': {
      const at = place(d, input.machine), m = machineOf(d, at);
      if (!d.v.machines[input.machine] || !m) return say(d, 'refused', `go to ${input.state}: this Automata is not running`, { machine: input.machine });
      if (!m.states.has(input.state)) return say(d, 'refused', `go to ${input.state}: ${nodeName(d, at.run, at.node)} has no such state`, { machine: input.machine });
      leave(d, at);
      return enter(d, at, m, input.state);
    }
    case 'edited': {
      d.v.channels = firstValues(d, 'table', undefined, d.v.channels, true);
      for (const p of PUCKS) { const x = d.v.pucks[p]; if (x?.here) d.v.pucks[p] = { ...x, channels: firstValues(d, 'puck', p, x.channels, true) }; }
      refit(d); applySets(d);
      return reread(d);
    }
  }
  say(d, 'refused', `unknown input: ${(input as { kind: string }).kind}`);
}
