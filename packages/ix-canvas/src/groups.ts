// What a hand does with the groups of pins: join two, give one to a patch, make, rename and take apart. All are edits of what is there already. Pure.
import { joinPins, pinsInGroup } from '@artlux/ix-contracts';
import type { Edit, Id, Part, Pin, PinKind, PinRef, PinSpec, PinsOf, Project } from '@artlux/ix-contracts';
import { applyEdits, pinsOfNode, takes } from '@artlux/ix-project';
import { graphAt, nodeName, own, partOf, pinName, splitUse, wireEdits } from './model.ts';
import { inputFrom, pinFor } from './region.ts';

export interface GroupAt { side: 'in' | 'out'; node: Id; name: string }
/** `before`: what letting go would do. `after`: what it did, and what found no place. */
export interface GroupFeed { edits: Edit[]; before: string; after: string }
type Reason = { reason: string };
const names = (l: readonly string[]) => (l.length > 6 ? `${l.slice(0, 6).map(pinName).join(', ')} and ${l.length - 6} more` : l.map(pinName).join(', '));
export const freeGroup = (pins: readonly { group?: string }[], name: string): string => { const has = (s: string) => pins.some(p => p.group === s); let s = name; for (let n = 2; has(s); n++) s = `${name} ${n}`; return s; };

/** A group let go on another node: each pin goes to the one with its name. `into`: only a group there. */
export function joinGroup(p: Project, path: string, held: GroupAt, to: Id, into: string | null, pins: PinsOf): GroupFeed | Reason {
  const g = graphAt(p, path)!, spec = (id: Id) => pinsOfNode(p, path, id, pins) ?? { in: [], out: [] }, out = held.side === 'out';
  if (to === held.node) return { reason: 'A node cannot feed itself: put a FrameDelay between' };
  const mine = pinsInGroup(out ? spec(held.node).out : spec(held.node).in, held.name), all = out ? spec(to).in : spec(to).out, theirs = into === null ? all : pinsInGroup(all, into), who = nodeName(p, g.nodes[to]!, to);
  const r = out ? joinPins(mine, theirs, takes) : joinPins(theirs, mine, takes), left = [...(out ? r.outs : r.ins)];
  // One after the other, on what the one before left: a frame changes its edge for a list, and where one is refused the others still come.
  let now = p, had = 0, why = ''; const edits: Edit[] = [];
  for (const [a, b] of r.pairs) {
    const from: PinRef = [out ? held.node : to, a], end: PinRef = [out ? to : held.node, b];
    if (graphAt(now, path)!.wires.some(w => w.from.join('\n') === from.join('\n') && w.to.join('\n') === end.join('\n'))) { had++; continue; }
    const l = wireEdits(now, path, from, end, pins), x = applyEdits(now, l, pins);
    if (x.ok) { now = x.project; edits.push(...l); } else { left.push(out ? a : b); why ||= x.reason; }
  }
  if (!edits.length) return { reason: why || (had ? `${held.name} and ${who} are joined already` : `${who} has no pin with the name of one in ${held.name}`) };
  const many = r.pairs.length - (left.length - (out ? r.outs : r.ins).length);
  return { edits, before: `${held.name}: ${many} of ${mine.length} go to ${who}, by their names`, after: `${held.name}: ${many} joined.${left.length ? ` Not: ${names(left)}` : ''}` };
}

const LIMITS = ['min', 'max', 'unit', 'choices', 'about'] as const;
const likeIt = (name: string, s: PinSpec, group: string): Pin => ({ name, kind: s.kind, ...Object.fromEntries(LIMITS.flatMap(k => (s[k] === undefined ? [] : [[k, s[k]]]))), group });
/** A group let go on the edge of the patch one stands in, or on a patch from outside: all its pins there, as a group with the same name. */
export function giveGroup(p: Project, path: string, held: GroupAt, to: Id, pins: PinsOf, item: (from: PinRef) => PinKind | undefined = () => undefined): GroupFeed | Reason {
  const g = graphAt(p, path)!, node = g.nodes[to]!, edge = node.use === 'in' || node.use === 'out', use = edge ? path : node.use, part = partOf(p, use), out = held.side === 'out', who = nodeName(p, node, to);
  if (!part || (edge ? node.use !== held.side : !out)) return { reason: `${who} cannot take ${held.name}` };
  const [as, id] = splitUse(use) as ['block' | 'puck', Id], input = edge ? !out : true, key = input ? 'inputs' : 'outputs', had = part[key], spec = pinsOfNode(p, path, held.node, pins)!, mine = pinsInGroup(out ? spec.out : spec.in, held.name), group = freeGroup(had, held.name), more: Pin[] = [], wires: Edit[] = [];
  for (const s of mine) {
    const name = pinFor(part, [...had, ...more], pinName(s.name)), set = own(g.nodes[held.node]!.in, s.name), first = set && 'value' in set ? set.value : s.value;
    // What the node had without a wire is now what the patch begins with.
    more.push(!edge && part.region ? { ...inputFrom(name, s.kind, item([held.node, s.name])), group } : { ...likeIt(name, s, group), ...(!out && first !== undefined && !['content', 'list', 'picture', 'event'].includes(s.kind) && { value: first }) });
    wires.push({ do: 'connect', graph: path, ...(out ? { from: [held.node, s.name], to: [to, name] } : { from: [to, name], to: [held.node, s.name] }) } as Edit);
  }
  const edits: Edit[] = [{ do: 'setPins', as, id, [key]: [...had, ...more] }, ...wires], r = applyEdits(p, edits, pins);
  if (!r.ok) return { reason: r.reason };
  return { edits, before: `${edge ? part.name : who} will have ${group}, with ${mine.length} ${input ? 'inputs' : 'outputs'}`, after: `${edge ? part.name : who} has ${group} now, with ${mine.length} ${input ? 'inputs' : 'outputs'}` };
}
/** Of a group in the hand, over a node: joined where names fit; else a patch gets it. */
export function feedGroup(p: Project, path: string, held: GroupAt, to: Id, into: string | null, pins: PinsOf, item?: (from: PinRef) => PinKind | undefined, /** Over the free place of an edge. */ fresh = false): GroupFeed | Reason {
  const j = fresh ? { reason: '' } : joinGroup(p, path, held, to, into, pins);
  if (!('reason' in j) || into !== null || to === held.node) return j;
  if (j.reason && !/^.* has no pin with the name of one in /.test(j.reason)) return j;
  const node = graphAt(p, path)!.nodes[to]!, give = partOf(p, node.use) || node.use === 'in' || node.use === 'out' ? giveGroup(p, path, held, to, pins, item) : j;
  return 'reason' in give && j.reason ? j : give;
}

/** Whose pins these are: of the part a node uses, or of the one it is the edge of. */
export function groupOwner(p: Project, path: string, node: Id, side: 'in' | 'out'): { as: 'block' | 'puck'; id: Id; key: 'inputs' | 'outputs'; pins: Pin[]; part: Part } | null {
  const use = graphAt(p, path)?.nodes[node]?.use; if (use === undefined) return null;
  const edge = use === 'in' || use === 'out', of = edge ? path : use, part = partOf(p, of); if (!part) return null;
  const [as, id] = splitUse(of) as ['block' | 'puck', Id], key = (edge ? side === 'out' : side === 'in') ? 'inputs' : 'outputs';
  return { as, id, key, pins: part[key], part };
}
/** These pins in this group, or in none. The order stays: it is the order of the wires. */
export const inGroup = (pins: readonly Pin[], which: (p: Pin) => boolean, group: string | null): Pin[] => pins.map(p => { if (!which(p)) return p; const { group: _, ...rest } = p; return group === null ? rest : { ...rest, group }; });
