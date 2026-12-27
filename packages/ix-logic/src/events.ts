// One round, first half: every waiting event goes along its wires, to a machine, to an ordinary node, or across the edge of a part.
import { hasItems, MAX_EVENTS, TAPS } from '@artlux/ix-contracts';
import type { Arrow, GraphNode, Id, MachineKey } from '@artlux/ix-contracts';
import { opens, truth } from './channels.ts';
import { dueAt, graphOf, machineName, machineOf, machines, nodeName, place, queue, runIds, runName, say, some, stateOf } from './draft.ts';
import type { Draft, Event, Place } from './draft.ts';
import { cmp } from './model.ts';

/** A word that has reached an Automata in this round, and what became of it there. */
interface Word { pin: string; run: number; node: Id; taken: boolean; blocked: boolean; beaten: boolean }
export type Words = Map<MachineKey, Word[]>;
export interface Move { at: Place; arrow: Arrow }

export const inOrder = (q: Event[]): Event[] => q.sort((a, b) => b.depth - a.depth || a.run - b.run || cmp(a.node, b.node) || cmp(a.pin ?? '', b.pin ?? ''));

/** A menu that keeps its choice gives it as *Chosen*: that nobody listens to its events is no news. */
const spare = (n: Pick<GraphNode, 'use' | 'set'> | undefined, pin: string): boolean => !!n && hasItems(n.use) && (pin === 'Changed' || (n.set?.Tap ?? TAPS[0]) !== TAPS[0]);

export function route(d: Draft, events: Event[]): Words {
  const words: Words = new Map(), seen = new Set<string>(), cut = new Set<string>();
  for (const e of inOrder(events)) {
    const ended = e.via !== undefined && !d.v.runs[e.via] ? e.via : !d.v.runs[e.run] ? e.run : undefined;
    if (ended !== undefined) { say(d, 'late', `${e.name}: run ${ended} has ended, so it is ignored`, { run: ended }); continue; }
    if (e.pin === null) { const k = d.v.runs[e.via!]!.by!, m = d.v.machines[k], said = m?.blockFinished ?? []; if (m && !said.includes(e.node)) d.v.machines[k] = { ...m, blockFinished: [...said, e.node] }; continue; }
    const g = graphOf(d, e.run), to = g?.wires.get(e.node)?.get(e.pin), data = { ...(e.data !== undefined && { data: e.data }) }, origin = e.origin;
    const lost = (why: string) => say(d, 'unheard', `${e.name}: ${why}`, { run: e.run });
    if (!g || !to?.length) { if (!spare(g?.nodes.get(e.node), e.pin)) lost('no wire leaves this output'); continue; }
    for (const [node, pin] of to) {
      const use = g.nodes.get(node)?.use, r = d.v.runs[e.run]!;
      // One event reaches an input once, by however many wires: or a dense part multiplies it in every round. Each node that says *finished* is remembered.
      const id = JSON.stringify([origin, e.run, node, pin, use === 'out' && pin === 'finished' ? e.node : '']);
      if (seen.has(id)) continue;
      seen.add(id);
      if (d.sent >= MAX_EVENTS) { cut.add(e.name); continue; }
      d.sent++; d.total++;
      if (use === undefined) lost(`its wire goes to a node that does not exist: ${node}`);
      else if (use === 'in') lost('its wire goes to In, which has no input');
      else if (use === 'automata') { const k = `${e.run}/${node}`; words.set(k, [...words.get(k) ?? [], { pin, run: e.run, node, taken: false, blocked: false, beaten: false }]); }
      else if (use === 'out') {
        if (r.parent === null) lost('the project has no edge to cross');
        // `finished` of a block that a state plays never leaves: it is only the reason *block finished*.
        else if (r.by !== undefined && pin === 'finished') queue(d, { run: r.parent, node: e.node, pin: null, via: e.run, origin });
        else queue(d, { run: r.parent, node: r.by === undefined ? r.node! : place(d, r.by).node, pin, ...data, via: e.run, origin });
      } else if ((use.startsWith('block:') || use.startsWith('puck:')) && !g.frames.has(node)) {
        const kids = runIds(d).filter(id => d.v.runs[id]!.parent === e.run && d.v.runs[id]!.node === node);
        if (!kids.length) lost(`${nodeName(d, e.run, node)} is not running`);
        for (const id of kids) {
          const ins = graphOf(d, id)?.ins ?? [];
          if (!ins.length) lost(`${runName(d, id)} has no In`);
          for (const n of ins) queue(d, { run: id, node: n, pin, ...data, origin });
        }
      } else d.orders.push({ t: d.v.now, kind: 'event', run: e.run, node, pin, ...data });
    }
  }
  if (cut.size) say(d, 'cut', `the chain is cut after ${MAX_EVENTS} events. Not played: ${some([...cut])}`);
  return words;
}

/** All machines choose from the same picture, one arrow each: the first in their list that is ready and whose condition is true. */
export function choose(d: Draft, words: Words): Move[] {
  const moves: Move[] = [];
  for (const at of machines(d)) {
    const m = d.v.machines[at.key]!, heard = words.get(`${at.run}/${at.node}`) ?? [], was = { ...m.was }; let arrow: Arrow | undefined, changed = false;
    for (const a of stateOf(d, at, m)?.arrows ?? []) {
      if (!Object.hasOwn(was, a.id)) continue;      // new in the file: it exists from the input `edited` on
      const w = a.when, mine = 'word' in w ? heard.filter(h => h.pin === w.word) : []; let ready: boolean;
      if ('word' in w) ready = mine.length > 0;
      else if ('after' in w) ready = d.v.now >= dueAt(m, a.id, w.after);
      else if ('block' in w) ready = !!m.blockFinished;
      else if ('states' in w) ready = !!m.statesFinished;
      else { const now = opens(d, a, at.run); ready = now && !was[a.id]; if (now !== was[a.id]) { was[a.id] = now; changed = true; } }
      if (!ready) continue;
      if (arrow) for (const h of mine) h.beaten = true;
      else if (truth(d, a.if, at.run)) { arrow = a; for (const h of mine) h.taken = true; }
      else for (const h of mine) h.blocked = true;
    }
    if (arrow) moves.push({ at, arrow }); else if (changed) d.v.machines[at.key] = { ...m, was };
  }
  for (const list of words.values()) for (const h of list) if (!h.taken) {
    const k = `${h.run}/${h.node}`, top = place(d, k), m = d.v.machines[k], where = `${machineName(d, top)}${m && machineOf(d, top) ? `, in ${stateOf(d, top, m)?.name ?? m.at}` : ''}`;
    say(d, h.blocked ? 'refused' : 'unheard', `"${h.pin}": ${h.blocked ? `the condition of its arrow is false (${where})` : h.beaten ? `another arrow left first (${where})` : `no arrow waits for it (${where})`}`, { machine: k });
  }
  return moves;
}
