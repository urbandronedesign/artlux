// What an edit leaves without an end: no error, for the author may be in the middle of something, but the reason why "nothing happens" for most models. Only what is new is said.
import { LIBRARY, libraryPins, wiresInto } from '@artlux/ix-contracts';
import type { CondLine, Graph, GraphNode, Project } from '@artlux/ix-contracts';
import { graphs, machines, nodeName, pinsOfNode } from '@artlux/ix-project';
import { hasCode } from './outline.ts';
import { deafKeys } from './keys.ts';
import { people } from './people.ts';
import { sdfHints } from './sdf-hints.ts';
import { uses } from './say.ts';
import { id, line, quote, some } from './text.ts';

/** What is drawn, and what only serves something that is drawn. */
const DRAWN = new Set(['entity', 'layer', 'picture', 'points']), SERVES = new Set(['material', 'paint', 'camera', 'effects', 'transform', 'sdf', 'land']);
const AROUND = /^artlux\/(button|button-ring|radial-menu|carousel|dial|arc-slider|step-ring|toggle|xy-pad)@/;
/** A button alone in the root is the first idea of most models. */
export const INTO_PUCK = 'Buttons and dials belong around a puck. Take it out with removeNode, and add {"do":"makePuck","puck":1,"name":"Answers","things":[{"use":"button-ring","items":["Start","A","B","C"]}]}: each word is then an event output, to wire to the Automata.';
/** The same place, channel and wires, but a dial that follows the puck: ready to send. */
function toDial(path: string, g: Graph, id: string, n: GraphNode): object[] {
  const has = LIBRARY['artlux/dial@1']!, keep = Object.fromEntries(Object.entries(n.set ?? {}).filter(([k]) => k !== 'Size' && has.set?.some(s => s.name === k))), into = Object.fromEntries(Object.entries(n.in ?? {}).filter(([k]) => has.in.some(s => s.name === k)));
  return [{ do: 'removeNode', graph: path, id }, { do: 'addNode', graph: path, id, node: { use: 'artlux/dial@1', ...(n.name && { name: n.name }), set: { ...keep, 'Turned By': 'The puck' }, ...(Object.keys(into).length && { in: into }) } },
    ...g.wires.filter(w => w.from[0] === id && w.from[1] === 'Value' || w.to[0] === id && has.in.some(s => s.name === w.to[1])).map(w => ({ do: 'connect', graph: path, from: w.from, to: w.to }))];
}
/** What a block gives that a state plays comes out of that Automata, under the same name: it is wired from there, and the block itself has no wire. Empty for a node that nobody plays. */
function carriedBy(p: Project, path: string, g: Graph, node: string): Set<string> {
  const players = Object.entries(g.nodes).filter(([, n]) => n.machine && machines(n.machine).some(x => Object.values(x.machine.states).some(s => s.play === node)));
  return new Set(players.flatMap(([i]) => pinsOfNode(p, path, i, libraryPins)?.out.map(o => o.name) ?? []));
}
export function loose(p: Project): Map<string, string> {
  const l = new Map<string, string>();
  for (const k of Object.keys(p.channels)) {
    const u = uses(p, k);
    if (u.reads.length && !u.writes.length) l.set(`channel ${k}`, `Nothing changes the channel ${quote(p.channels[k]!.name, 60)} (${id(k)}), which ${some(u.reads.map(r => line(r, 100)), 3)} reads: it keeps its first value for ever. Three things write a channel: a widget of a puck, by its setting Channel. A state when it is entered, by "sets": [{"channel": ${JSON.stringify(k)}, "add": 1}] or "to". And the node artlux/channel@1 with the setting Channel ${JSON.stringify(k)}: it writes what is wired into its Value, such as the number of a Counter.`);
    if (u.writes.length && !u.reads.length) l.set(`unread ${k}`, `Nothing reads the channel ${quote(p.channels[k]!.name, 60)} (${id(k)}), so changing it does nothing yet: setInput with {"channel": ${JSON.stringify(k)}} on what it must change, or an arrow with "if".`);
  }
  // A quick turn jumps over several steps in one moment. The next arrow is then true from the start, never becomes true, and the words stay behind.
  for (const { path, graph } of graphs(p)) for (const [i, n] of Object.entries(graph.nodes)) if (n.machine) for (const { machine: m, chain } of machines(n.machine)) {
    const sides = (a: (typeof m.arrows)[number]) => ('value' in a.when ? ('all' in a.when.value ? a.when.value.all : a.when.value.any).filter(x => x.op === 'above' || x.op === 'below') : []), holds = (x: CondLine) => { const c = p.channels[x.channel]; return typeof c?.start === 'number' && typeof x.value === 'number' && (x.op === 'above' ? c.start > x.value : c.start < x.value); };
    const stuck = m.arrows.filter(a => 'value' in a.when && !a.when.already && sides(a).length && (m.arrows.some(b => b.to === a.from && sides(b).some(x => sides(a).some(y => x.channel === y.channel && x.op === y.op))) || a.from === m.first && 'all' in a.when.value && a.when.value.all.every(holds)));
    if (stuck.length) l.set(`stuck ${path}/${i}/${chain.join('/')} ${stuck.map(a => a.id).join()}`, `${quote(nodeName(p, n, i), 60)} (${path}/${id(i)}) can stay behind when its number jumps or begins high: the arrows ${some(stuck.map(a => id(a.id)), 12)} only leave when their condition BECOMES true. Give each "already": true: ${JSON.stringify({ do: 'changeArrow', machine: { graph: path, node: i, ...(chain.length && { inside: chain }) }, id: stuck[0]!.id, change: { when: { ...stuck[0]!.when, already: true } } })}.`);
  }
  // "Turn the puck" was said, and the dial listens to a finger only: the talk ends well, and nothing happens on the table.
  for (const { path, graph } of graphs(p)) if (path.startsWith('puck:')) {
    const round = Object.entries(graph.nodes).filter(([, n]) => /^artlux\/(dial|arc-slider)@/.test(n.use)); if (!round.length || Object.values(graph.nodes).some(n => n.set?.['Turned By'] === 'The puck' || /^artlux\/(puck|step-ring|time-ring|carousel)@/.test(n.use))) continue;
    const [i, n] = round.find(([, n]) => n.use.startsWith('artlux/dial@')) ?? round[0]!; l.set(`finger ${path}`, `Only a finger moves ${quote(nodeName(p, n, i), 60)} (${path}/${id(i)}): turning the puck changes nothing. Did the author say that the PUCK turns it? ${n.use.startsWith('artlux/dial@') ? `Then ${JSON.stringify({ do: 'setSetting', graph: path, id: i, name: 'Turned By', value: 'The puck' })}.` : `Then take a dial instead: ${JSON.stringify(toDial(path, graph, i, n))}`}`);
  }
  // The person says "the screen Hall" and looks for that word in their room: the first screen that is free has another name.
  for (const { path, graph } of graphs(p)) for (const n of Object.values(graph.nodes)) {
    const k = /^artlux\/(screen|led-strip|dmx-light)@/.test(n.use) ? n.set?.Output : undefined, o = typeof k === 'string' && Object.hasOwn(p.room.outputs, k) ? p.room.outputs[k] : undefined;
    // A floor or a wall that a sensor watches is that one, whatever it is called.
    if (o && !Object.values(p.room.areas ?? {}).some(a => a.screens.includes(k as string))) l.set(`called ${String(k)}`, `This goes to the ${o.kind} that is called ${quote(o.name, 60)} in the room (${path}). Did the author call it otherwise, also in another language? Then give it their name now, or they do not find it: {"do":"renameOutput","id":${JSON.stringify(k)},"name":"<their name>"}.`);
  }
  // From 0 to 1 is nearly nothing in degrees: "it turns" then stands still, and pictures do not show why.
  for (const { path, graph } of graphs(p)) for (const { from, to } of graph.wires) {
    const at = graph.nodes[to[0]], src = graph.nodes[from[0]]; if (at?.use === 'artlux/table@1' && src && /-light@/.test(src.use)) l.set(`light ${path}/${from[0]}`, `The light ${id(from[0])} does nothing on the table and counts as a fault, for the table brings its own light: {"do":"removeNode","id":${JSON.stringify(from[0])}}.`);
    if (!at || src?.use !== 'artlux/lfo@1') continue;
    if (pinsOfNode(p, path, to[0], libraryPins)?.in.find(x => x.name === to[1])?.unit === 'degrees') l.set(`degrees ${path}/${from.join()} ${to.join()}`, `${quote(from[1], 40)} of ${quote(nodeName(p, src, from[0]), 60)} goes from 0 to 1, and ${quote(to[1], 40)} of ${quote(nodeName(p, at, to[0]), 60)} (${path}/${id(to[0])}) counts degrees: it turns by 1 degree only, which nobody sees. Put a node between: {"do":"addNode","id":"round1","use":"artlux/map-range@1","in":{"Out Max":360}}, connect ${id(from[0])}.${from[1]} to round1.Input, and round1.Output to the input.`);
  }
  for (const [k, t] of deafKeys(p)) l.set(`key ${k.at}`, t);
  for (const x of people(p)) if (/^(twice|asleep)/.test(x.key)) l.set(x.key, x.text);
  for (const [k, t] of sdfHints(p)) l.set(k, t);
  const stray = Object.entries(p.root.nodes).filter(([, n]) => AROUND.test(n.use)).map(([i]) => i);
  if (stray.length) l.set(`stray ${stray.join()}`, `${some(stray.map(i => `${quote(nodeName(p, p.root.nodes[i]!, i), 60)} (root/${id(i)})`), 4)}: nobody sees or can press what stands in root itself. ${INTO_PUCK}`);
  for (const { path, graph } of graphs(p)) for (const [i, n] of Object.entries(graph.nodes)) {
    if (!hasCode(n.use)) {
      const touch = n.use === 'artlux/touch-3d@1', carried = carriedBy(p, path, graph, i), pin = graph.wires.some(w => w.from[0] === i && (!touch || w.from[1] === 'Entity')) ? undefined : pinsOfNode(p, path, i, libraryPins)?.out.find(o => (DRAWN.has(o.kind) || SERVES.has(o.kind)) && !carried.has(o.name)); if (!pin) continue;
      // Where its like go already is mostly where it was meant to go.
      const like = DRAWN.has(pin.kind) ? graph.wires.find(w => graph.nodes[w.from[0]] && !hasCode(graph.nodes[w.from[0]]!.use) && pinsOfNode(p, path, w.from[0], libraryPins)?.out.find(o => o.name === w.from[1])?.kind === pin.kind && pinsOfNode(p, path, w.to[0], libraryPins)?.in.find(x => x.name === w.to[1])?.many) : undefined;
      l.set(`unseen ${path}/${i}`, `${quote(pin.name, 40)} of ${quote(nodeName(p, n, i), 60)} (${path}/${id(i)}) goes nowhere, so ${DRAWN.has(pin.kind) ? `nobody sees it${touch ? ' and no finger feels it' : ''}` : 'it changes nothing'}: ${like ? `{"do":"connect"${path === 'root' ? '' : `,"graph":${JSON.stringify(path)}`},"from":${JSON.stringify(`${i}.${pin.name}`)},"to":${JSON.stringify(like.to.join('.'))}}` : 'connect it, or take it out'}.`); continue;
    }
    const pins = pinsOfNode(p, path, i, libraryPins), used = new Set(graph.wires.filter(w => w.from[0] === i).map(w => w.from[1])), name = quote(nodeName(p, n, i), 60);
    for (const o of pins?.out ?? []) if (o.kind === 'event' && !used.has(o.name)) l.set(`event ${path}/${i} ${o.name}`, `The event ${quote(o.name, 60)} of ${name} (${path}/${id(i)}) goes nowhere: wire it into an Automata, whose arrow waits for that word.`);
    if (pins?.out.length && !used.size) l.set(`code ${path}/${i}`, `Nothing of ${name} (${path}/${id(i)}) is wired: nobody sees it.`);
    // An input that keeps its first value moves nothing. That may be meant, so it is only told.
    const still = (pins?.in ?? []).filter(x => x.kind !== 'event' && !x.optional && x.name !== 'Transform' && !(n.in?.[x.name] && 'channel' in n.in[x.name]!) && !graph.wires.some(w => w.to[0] === i && w.to[1] === x.name)).map(x => quote(x.name, 40));
    if (still.length) l.set(`still ${path}/${i} ${still.join()}`, `Of ${name}, nothing moves ${some(still, 6)}: ${still.length === 1 ? 'it keeps its value' : 'they keep their values'} until a wire or a channel arrives. Right if the author only sets it by hand.`);
  }
  return l;
}
/** The words of a name, without the s of many. Short ones and those of the library ("Circle 2") name no subject. */
const stem = (w: string) => w.replace(/s$/, ''), wordsOf = (s: string) => s.toLowerCase().split(/[^\p{L}]+/u).filter(w => w.length > 3).map(stem);
const COMMON = new Set(Object.values(LIBRARY).flatMap(l => wordsOf([l.name.replace(/([a-z])([A-Z])/g, '$1 $2'), ...l.tags, ...[...l.in, ...l.out, ...l.set ?? []].map(p => p.name)].join(' '))));
/** Something is taken out, and a card, a button or a node still speaks of it: no wire shows that. Only words that stood in a name or an id of what is gone, and in no name of what is new. */
export function stillSaid(was: Project, p: Project): string[] {
  const names = (q: Project) => new Map<string, string>([...graphs(q).flatMap(({ path, graph }) => Object.entries(graph.nodes).map(([i, n]) => [`${path}/${i}`, `${i} ${n.name ?? ''}`] as const)), ...(['blocks', 'pucks'] as const).flatMap(k => Object.entries(q[k]).map(([i, x]) => [`${k}:${i}`, `${i} ${x.name}`] as const))]);
  const a = names(was), b = names(p), only = (x: Map<string, string>, y: Map<string, string>) => new Set([...x].filter(([k]) => !y.has(k)).flatMap(([, s]) => wordsOf(s))), fresh = only(b, a), gone = new Set([...only(a, b)].filter(w => !COMMON.has(w) && !fresh.has(w)));
  if (!gone.size) return [];
  const has = (s: unknown) => typeof s === 'string' && wordsOf(s).some(w => gone.has(w)), out: string[] = [];
  for (const { path, graph } of graphs(p)) for (const [i, n] of Object.entries(graph.nodes)) {
    const says = [...Object.entries(n.set ?? {}).filter(([k]) => k !== 'Code' && k !== 'Pins'), ...Object.entries(n.in ?? {}).map(([k, v]) => [k, (v as { value?: unknown }).value] as const)].filter(([, v]) => (Array.isArray(v) ? v : [v]).some(has)).map(([k, v]) => `${quote(k, 40)} ${quote(Array.isArray(v) ? v.find(has) : v, 80)}`);
    if (says.length || has(`${i} ${n.name ?? ''}`)) out.push(`${path}/${id(i)} ${says.length ? some(says, 3) : quote(nodeName(p, n, i), 60)}`);
  }
  for (const [k, c] of Object.entries(p.channels)) if (has(`${k} ${c.name}`)) out.push(`channel ${quote(c.name, 60)}`);
  return out;
}
/** Which drawing covers which: it follows from places on the canvas, which nobody who writes edits sees. Only where the edit has changed it, and not in what came finished from a library. */
export function covers(was: Project, p: Project): string[] {
  // A finished block, and the small ones that came inside of it.
  const all = graphs(p), ready = new Set(all.filter(g => g.kind !== 'root' && (g.kind === 'block' ? p.blocks : p.pucks)[g.id]?.from).map(g => g.path));
  for (const path of ready) for (const n of Object.values(all.find(g => g.path === path)?.graph.nodes ?? {})) if (/^(block|puck):/.test(n.use)) ready.add(n.use);
  const order = (q: Project) => new Map(graphs(q).filter(g => !ready.has(g.path)).flatMap(({ path, graph }) => Object.entries(graph.nodes).filter(([, n]) => n.use === 'artlux/renderer-2d@1' || n.use === 'artlux/group-2d@1').map(([i, n]) => { const l = wiresInto(graph, [i, 'Layers'], k => pinsOfNode(q, path, k, libraryPins)?.out.map(x => x.name) ?? []).map(f => `${id(f[0])} (at ${graph.nodes[f[0]]!.at.join(', ')})`); return [`${path}/${i}`, l.length > 1 ? `Layers of ${quote(nodeName(q, n, i), 60)}, from the one behind to the one in front: ${some(l, 12)}. The higher on the canvas, the further behind. For another order: {"do":"moveNode","id":…,"at":[x, y]}, with a smaller y for the one that goes behind.` : ''] as const; })));
  const a = order(was), l = [...order(p)].filter(([k, t]) => t && a.get(k) !== t).map(([, t]) => t);
  // A whole project came in: what lies over what was right there.
  return l.length > 8 ? [...l.slice(0, 3), `… and the layers of ${l.length - 3} more pictures.`] : l;
}
