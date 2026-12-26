// What an edit leaves without an end: no error, for the author may be in the middle of something, but the reason why "nothing happens" for most models. Only what is new is said.
import { libraryPins, wiresInto } from '@artlux/ix-contracts';
import type { Project } from '@artlux/ix-contracts';
import { graphs, nodeName, pinsOfNode } from '@artlux/ix-project';
import { hasCode } from './outline.ts';
import { uses } from './say.ts';
import { id, line, quote, some } from './text.ts';

export function loose(p: Project): Map<string, string> {
  const l = new Map<string, string>();
  for (const k of Object.keys(p.channels)) {
    const u = uses(p, k);
    if (u.reads.length && !u.writes.length) l.set(`channel ${k}`, `Nothing changes the channel ${quote(p.channels[k]!.name, 60)} (${id(k)}), which ${some(u.reads.map(r => line(r, 100)), 3)} reads: it keeps its first value for ever. Three things write a channel: a widget of a puck, by its setting Channel. A state when it is entered, by "sets": [{"channel": ${JSON.stringify(k)}, "add": 1}] or "to". And the node artlux/channel@1 with the setting Channel ${JSON.stringify(k)}: it writes what is wired into its Value, such as the number of a Counter.`);
    if (u.writes.length && !u.reads.length) l.set(`unread ${k}`, `Nothing reads the channel ${quote(p.channels[k]!.name, 60)} (${id(k)}), so changing it does nothing yet: setInput with {"channel": ${JSON.stringify(k)}} on what it must change, or an arrow with "if".`);
  }
  // The person says "the screen Hall" and looks for that word in their room: the first screen that is free has another name.
  for (const { path, graph } of graphs(p)) for (const n of Object.values(graph.nodes)) {
    const k = /^artlux\/(screen|led-strip)@/.test(n.use) ? n.set?.Output : undefined, o = typeof k === 'string' && Object.hasOwn(p.room.outputs, k) ? p.room.outputs[k] : undefined;
    if (o) l.set(`called ${String(k)}`, `This goes to the ${o.kind} that is called ${quote(o.name, 60)} in the room (${path}). Did the author call it otherwise, also in another language? Then give it their name now, or they do not find it: {"do":"renameOutput","id":${JSON.stringify(k)},"name":"<their name>"}.`);
  }
  // From 0 to 1 is nearly nothing in degrees: "it turns" then stands still, and pictures do not show why.
  for (const { path, graph } of graphs(p)) for (const { from, to } of graph.wires) {
    const at = graph.nodes[to[0]], src = graph.nodes[from[0]]; if (at?.use === 'artlux/table@1' && src && /-light@/.test(src.use)) l.set(`light ${path}/${from[0]}`, `The light ${id(from[0])} does nothing on the table and counts as a fault, for the table brings its own light: {"do":"removeNode","id":${JSON.stringify(from[0])}}.`);
    if (!at || src?.use !== 'artlux/lfo@1') continue;
    if (pinsOfNode(p, path, to[0], libraryPins)?.in.find(x => x.name === to[1])?.unit === 'degrees') l.set(`degrees ${path}/${from.join()} ${to.join()}`, `${quote(from[1], 40)} of ${quote(nodeName(p, src, from[0]), 60)} goes from 0 to 1, and ${quote(to[1], 40)} of ${quote(nodeName(p, at, to[0]), 60)} (${path}/${id(to[0])}) counts degrees: it turns by 1 degree only, which nobody sees. Put a node between: {"do":"addNode","id":"round1","use":"artlux/map-range@1","in":{"Out Max":360}}, connect ${id(from[0])}.${from[1]} to round1.Input, and round1.Output to the input.`);
  }
  for (const { path, graph } of graphs(p)) for (const [i, n] of Object.entries(graph.nodes)) {
    if (!hasCode(n.use)) continue;
    const pins = pinsOfNode(p, path, i, libraryPins), used = new Set(graph.wires.filter(w => w.from[0] === i).map(w => w.from[1])), name = quote(nodeName(p, n, i), 60);
    for (const o of pins?.out ?? []) if (o.kind === 'event' && !used.has(o.name)) l.set(`event ${path}/${i} ${o.name}`, `The event ${quote(o.name, 60)} of ${name} (${path}/${id(i)}) goes nowhere: wire it into an Automata, whose arrow waits for that word.`);
    if (pins?.out.length && !used.size) l.set(`code ${path}/${i}`, `Nothing of ${name} (${path}/${id(i)}) is wired: nobody sees it.`);
    // An input that keeps its first value moves nothing. That may be meant, so it is only told.
    const still = (pins?.in ?? []).filter(x => x.kind !== 'event' && !x.optional && x.name !== 'Transform' && !(n.in?.[x.name] && 'channel' in n.in[x.name]!) && !graph.wires.some(w => w.to[0] === i && w.to[1] === x.name)).map(x => quote(x.name, 40));
    if (still.length) l.set(`still ${path}/${i} ${still.join()}`, `Of ${name}, nothing moves ${some(still, 6)}: ${still.length === 1 ? 'it keeps its value' : 'they keep their values'} until a wire or a channel arrives. Right if the author only sets it by hand.`);
  }
  return l;
}
/** Which drawing covers which: it follows from places on the canvas, which nobody who writes edits sees. Only where the edit has changed it, and not in what came finished from a library. */
export function covers(was: Project, p: Project): string[] {
  // A finished block, and the small ones that came inside of it.
  const all = graphs(p), ready = new Set(all.filter(g => g.kind !== 'root' && (g.kind === 'block' ? p.blocks : p.pucks)[g.id]?.from).map(g => g.path));
  for (const path of ready) for (const n of Object.values(all.find(g => g.path === path)?.graph.nodes ?? {})) if (/^(block|puck):/.test(n.use)) ready.add(n.use);
  const order = (q: Project) => new Map(graphs(q).filter(g => !ready.has(g.path)).flatMap(({ path, graph }) => Object.entries(graph.nodes).filter(([, n]) => n.use === 'artlux/renderer-2d@1' || n.use === 'artlux/group-2d@1').map(([i, n]) => { const l = wiresInto(graph, [i, 'Layers'], k => pinsOfNode(q, path, k, libraryPins)?.out.map(x => x.name) ?? []).map(f => `${id(f[0])} (at ${graph.nodes[f[0]]!.at.join(', ')})`); return [`${path}/${i}`, l.length > 1 ? `Layers of ${quote(nodeName(q, n, i), 60)}, from the one behind to the one in front: ${some(l, 12)}. The higher on the canvas, the further behind. For another order: {"do":"moveNode","id":…,"at":[x, y]}, with a smaller y for the one that goes behind.` : ''] as const; })));
  const a = order(was); return [...order(p)].filter(([k, t]) => t && a.get(k) !== t).map(([, t]) => t);
}
