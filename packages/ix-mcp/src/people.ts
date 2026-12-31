// What a piece does with the people who come: read from its arrows and puck UIs, without playing it. Hints only, for a lone scene needs none of it.
import { HEARS_SENSOR, hearsSensor, LIBRARY, libraryPins, pucksOf, TABLE_OBJECT } from '@artlux/ix-contracts';
import type { Arrow, Graph, Machine, Project, PuckId } from '@artlux/ix-contracts';
import { graphs, machines, nodeName, pinsOfNode } from '@artlux/ix-project';
import { hasCode } from './outline.ts';
import { id, quote, some } from './text.ts';

/** Which pucks a puck UI comes with. */
export function uisOf(p: Project): { part: string; name: string; pucks: readonly PuckId[]; graph: string; id: string }[] {
  return graphs(p).flatMap(({ path, graph }) => Object.entries(graph.nodes).filter(([, n]) => n.use.startsWith('puck:')).map(([i, n]) => ({ part: n.use, name: nodeName(p, n, i), pucks: n.puck ? [n.puck] : pucksOf(p), graph: path, id: i })));
}
/** Who sends a word into an Automata. `hand`: only a person can. `placed`: a puck is put down. `gone`: a puck is lifted. `idle`: nobody was there. `other`: time, a film, code, or nobody knows. */
export type Sender = 'hand' | 'placed' | 'gone' | 'idle' | 'back' | 'other';
export function sendersOf(graph: Graph, node: string, word: string): { as: Sender; from: string; pin: string; part?: string }[] {
  return graph.wires.filter(w => w.to[0] === node && w.to[1] === word).map(w => {
    const n = graph.nodes[w.from[0]], use = n?.use ?? '', at = { from: w.from[0], pin: w.from[1] };
    if (use === 'artlux/puck@1') return { ...at, as: w.from[1] === 'Placed' ? 'placed' as const : 'gone' as const };
    if (use === TABLE_OBJECT) return { ...at, as: 'hand' as const };
    if (use === 'artlux/idle@1') return { ...at, as: w.from[1] === 'Goes Idle' ? 'idle' as const : 'back' as const };
    // A zone behind a node that hears the sensor, fed with its places, says the same as one that hears it itself.
    const zone = graph.wires.some(x => x.to[0] === w.from[0] && HEARS_SENSOR.has(graph.nodes[x.from[0]]?.use ?? '') && libraryPins(graph.nodes[x.from[0]]!.use, graph.nodes[x.from[0]]!.set ?? {})?.out.find(o => o.name === x.from[1])?.kind === 'point');
    if (HEARS_SENSOR.has(use) || zone) return { ...at, as: LEAVES.test(w.from[1]) ? 'gone' as const : 'hand' as const };
    if (use.startsWith('puck:')) return { ...at, as: 'hand' as const, part: use };
    return { ...at, as: /^artlux\/(button|button-ring|radial-menu|carousel|toggle|touches|touch-3d|touch-2d|key-in|phone)@/.test(use) ? 'hand' as const : 'other' as const };
  });
}
/** The outputs by which a node that hears people says that they have left. */
export const LEAVES = /^(left|goes|goes out|goes below|empty|long empty)$/i;
export interface Told { key: string; text: string }
const wordOf = (a: Arrow): string | null => ('word' in a.when ? a.when.word : null);

/** Can it come to `first` from here when nobody does anything any more? `maybe`: a value decides, and only a visit tells. */
export function wayHome(graph: Graph, node: string, m: Machine, from: string, /** The word of Idle comes once: who is not listening just then misses it. And what own code or a count says waits for somebody who plays; a film or a clock ends by itself. */ deaf = false): 'yes' | 'maybe' | 'no' {
  const seen = new Set<string>([from]), next = [from]; let maybe = false;
  while (next.length) {
    const s = next.pop()!; if (s === m.first) return 'yes';
    for (const a of m.arrows) if (a.from === s && !seen.has(a.to)) {
      const w = wordOf(a), by = w === null ? [] : sendersOf(graph, node, w);
      // A puck that is carried away says Lifted, so leaving is a way home as well.
      if (w !== null && by.length && by.every(x => x.as === 'hand' || x.as === 'placed' || x.as === 'back' || deaf && x.as === 'idle')) continue;
      if (w !== null && !by.length) continue;
      if (deaf && by.length && by.every(x => { const use = graph.nodes[x.from]?.use ?? ''; return x.as === 'other' && (use === 'artlux/threshold@1' || hasCode(use)); })) continue;
      if (w === null && 'value' in a.when || a.if || by.some(x => x.as === 'other')) maybe = true;
      seen.add(a.to); next.push(a.to);
    }
  }
  return seen.has(m.first) ? 'yes' : maybe && [...seen].some(s => m.arrows.some(a => a.from === s && !('after' in a.when))) ? 'maybe' : 'no';
}

/** Only hints: each says what a visitor meets, and what would change it. */
export function people(p: Project): Told[] {
  const out: Told[] = [], uis = uisOf(p);
  for (const [i, n] of Object.entries(p.root.nodes)) if (n.machine) for (const { machine: m, chain } of machines(n.machine)) {
    if (chain.length || Object.keys(m.states).length < 2) continue;
    const at = `root/${id(i)}`, name = quote(nodeName(p, n, i), 60), by = (a: Arrow) => { const w = wordOf(a); return w === null ? [] : sendersOf(p.root, i, w); };
    // Only where a hand led there: what a value decides follows the value back.
    const led = new Set(m.arrows.filter(a => by(a).some(s => s.as === 'hand' || s.as === 'placed')).map(a => a.to)), reached = new Set<string>([m.first]);
    for (let n = 0, was = -1; was !== reached.size && n < 500; n++) { was = reached.size; for (const a of m.arrows) if (reached.has(a.from)) reached.add(a.to); }
    const stay = [...led].filter(s => s !== m.first && reached.has(s) && m.states[s] && wayHome(p.root, i, m, s) === 'no');
    if (stay.length) out.push({ key: `home ${i}`, text: `No way back when nobody is there: ${name} (${at}) stays in ${some(stay.map(s => quote(m.states[s]!.name, 40)), 4)}, and the next visitor meets what the last one left. For a story, a quiz or a game: {"do":"makeRest","seconds":60} makes the way home from every state. A scene that may stay as it is needs none.` });
    // Rest that only a puck that is PUT DOWN ends: one that was left lying there is dead.
    const out1 = m.arrows.filter(a => a.from === m.first), home = m.arrows.some(a => a.to === m.first && by(a).some(s => s.as === 'idle' || s.as === 'gone'));
    if (out1.length && home && out1.every(a => by(a).length && by(a).every(s => s.as === 'placed'))) { const idle = Object.entries(p.root.nodes).find(([, x]) => x.use === 'artlux/idle@1')?.[0]; if (idle && m.arrows.some(a => a.to === m.first && by(a).some(s => s.as === 'idle'))) out.push({ key: `asleep ${i}`, text: `${name} (${at}) wakes only when a puck is PUT DOWN. One that was left lying there does nothing for the next visitor: {"do":"connect","from":"${idle}.Goes Active","to":"${i}.touched"} and {"do":"addArrow","machine":{"graph":"root","node":"${i}"},"arrow":{"id":"wake","from":"${m.first}","to":"${out1[0]!.to}","when":{"word":"touched"}}}.` }); }
    // Two people read one question: the second tap is heard by the next one.
    const both = (part: string | undefined) => new Set(uis.filter(u => u.part === part).flatMap(u => u.pucks)).size > 1, twice: string[] = [];
    for (const a of m.arrows) { const w = wordOf(a); if (w === null || a.from === a.to || !by(a).some(s => s.as === 'hand' && both(s.part))) continue; const b = m.arrows.find(b => b.from === a.to && b.to !== a.from && b.to !== a.to && wordOf(b) === w); if (b) twice.push(`${quote(w, 40)} leads from ${quote(m.states[a.from]?.name ?? a.from, 40)} to ${quote(m.states[a.to]?.name ?? a.to, 40)}, and there at once on to ${quote(m.states[b.to]?.name ?? b.to, 40)}`); }
    if (twice.length) out.push({ key: `twice ${i}`, text: `Two people press at the same moment, and the second press answers for what nobody has read yet: ${name} (${at}): ${some(twice, 3)}. Give each puck its own answer: a channel with "of": "puck", and an arrow with "who": "every", beside one with {"after": 20000}. Recipe: "Everybody answers".` });
  }
  // A puck without anything is dead for whoever puts it down.
  const has = new Set<PuckId>(uis.flatMap(u => u.pucks)), looked = new Set<string>(graphs(p).flatMap(({ graph }) => Object.values(graph.nodes).filter(n => n.use === 'artlux/puck@1').map(n => String(n.set?.Which ?? '1')))), code = graphs(p).some(({ graph }) => Object.values(graph.nodes).some(n => hasCode(n.use) && /\bpucks\b/.test(String(n.set?.Code))));
  const tableless = Object.keys(p.room.areas ?? {}).length > 0 && !Object.values(p.room.outputs).some(o => o.kind === 'table');
  if (uis.length && has.size === 1 && !code && !tableless) { const k = [...has][0]!, other = k === 1 ? 2 : 1; if (!looked.has(String(other))) { const u = uis.find(u => u.pucks.includes(k))!; out.push({ key: `alone ${other}`, text: `Puck ${other} has nothing: a second person who puts it down sees nothing. Is this piece for one puck only? For both: ${JSON.stringify({ do: 'setPuck', ...(u.graph !== 'root' && { graph: u.graph }), id: u.id, puck: null })}.` }); } }
  // Idle hears fingers and pucks by itself, people not (people start nothing by themselves): a full floor would count as nobody.
  if (hearsSensor(p)) for (const { path, graph } of graphs(p)) for (const [i, n] of Object.entries(graph.nodes)) {
    if (n.use === 'artlux/idle@1' && n.in?.Somebody === undefined && !graph.wires.some(w => w.to[0] === i && w.to[1] === 'Somebody')) out.push({ key: `somebody ${path} ${i}`, text: `${quote(nodeName(p, n, i), 60)} (${path}/${id(i)}) does not notice people: who only stands on the floor counts as nobody. Wire "Count" of a People node to a Threshold (Limit 0.5), and its "Above" to "Somebody" of this Idle.` });
  }
  const nothing = beginning(p); if (nothing) out.push({ key: 'beginning', text: nothing });
  return out;
}

const SAYS = /^artlux\/(text-2d|text-3d|label|card|arc-label|button|picture|image-file|video-file|svg-file)@/;
/** Nobody is there yet, and nothing invites to put the puck down. Said only where it is sure, so not beside own code, a film or a picture; fish that flee from a finger invite by themselves. */
export function beginning(p: Project): string | null {
  const all = graphs(p), hand = all.some(({ graph }) => Object.values(graph.nodes).some(n => n.use.startsWith('puck:') || n.use === 'artlux/puck@1')), room = all.filter(g => g.kind !== 'puck');
  if (!hand || room.some(({ graph }) => Object.values(graph.nodes).some(n => hasCode(n.use) || SAYS.test(n.use) || /^artlux\/(three|layer)@/.test(n.use) || (LIBRARY[n.use]?.in ?? []).some(x => x.kind === 'text' && x.name === 'Text')))) return null;
  // What stands on the table or a wall at all is asked first: an empty piece is told elsewhere.
  if (!room.some(({ path, graph }) => Object.keys(graph.nodes).some(i => pinsOfNode(p, path, i, libraryPins)?.out.some(o => o.kind === 'picture' || o.kind === 'entity' || o.kind === 'layer')))) return null;
  return `Nothing tells the first visitor what to do: no words and no sign are seen before somebody touches the table. A short text such as "Put the puck here" (Text [2D], or a Text [3D] on the table), shown while nobody is there, is enough: {"do":"makeRest","text":"…"}. Right as it is, if the picture itself invites.`;
}
