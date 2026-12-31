// What a content becomes when it is let go: on the canvas, on a node, on one of its inputs, or inside a block. The Timeline has its own way, `bring` in line.ts, by the same rules. Pure.
import { freshSet, TIMELINE } from '@artlux/ix-contracts';
import type { Edit, GraphNode, Id, PinRef, PinsOf, Project } from '@artlux/ix-contracts';
import { applyEdits, graphAt, pinsOfNode } from '@artlux/ix-project';
import { nodeFor, place } from '@artlux/ix-content/uses';
import type { Thing } from '@artlux/ix-content/uses';
import { freePlace, HEAD, NODE_W, ROW, snap } from './geometry.ts';
import type { XY } from './geometry.ts';
import { freePin, freshId, mayConnect, own, partOf, pinKey, sources, splitUse, usersOf } from './model.ts';

/** `ids`: what is chosen after it. */
export interface Dropped { edits: Edit[]; ids: Id[]; says: string | null }
const base = (f: string) => f.split('/').pop() || f;
export const thingTitle = (t: Thing): string => ('file' in t ? base(t.file).replace(/\.(mp4|mov|png|jpe?g|svg|glb|gltf|ttf|otf|ttc|woff2?|wav|mp3|ogg|m4a|flac|hdr|csv|tsv)$/i, '') : t.source);
const outOf = (t: Thing) => ('file' in t && t.kind === 'film' ? 'Film' : 'file' in t && t.kind === 'scene' ? 'Scene' : 'file' in t && (t.kind === 'model' || t.kind === 'sky') ? 'Entity' : 'file' in t && (t.kind === 'font' || t.kind === 'drawing') ? 'Layer' : 'Picture');
const kindOf = (t: Thing) => ('file' in t && (t.kind === 'model' || t.kind === 'sky') ? 'entity' as const : 'file' in t && (t.kind === 'font' || t.kind === 'drawing') ? 'layer' as const : 'file' in t && t.kind !== 'image' ? 'content' as const : 'picture' as const);
const same = (t: Thing) => { const w = nodeFor(t), k = Object.keys(w.set)[0]!; return (n: GraphNode | undefined): boolean => n?.use === w.use && n.set?.[k] === w.set[k]; };
const boxes = (p: Project, path: string, pins: PinsOf) => { const g = graphAt(p, path)!; return Object.keys(g.nodes).map(id => { const n = g.nodes[id]!, s = pinsOfNode(p, path, id, pins); return { x: n.at[0], y: n.at[1], w: NODE_W, h: HEAD + ROW * Math.max(3, s ? s.in.length + s.out.length : 3) }; }); };

/** Inside a block: the content stands outside, beside each use, and comes in through the edge. What comes in already is used again. */
function outside(p: Project, path: string, t: Thing, at: XY, pins: PinsOf): { from: PinRef; edits: Edit[]; says: string } {
  const g = graphAt(p, path)!, part = partOf(p, path)!, [as, partId] = splitUse(path) as ['block' | 'puck', Id], users = usersOf(p, path), is = same(t), edits: Edit[] = [], title = thingTitle(t);
  const given = (u: { path: string; node: Id }, pin: string) => { const h = graphAt(p, u.path)!, f = sources(h).get(pinKey(u.node, pin))?.at(-1); return f ? own(h.nodes, f[0]) : undefined; };
  let edge = part.inputs.find(i => users.length > 0 && users.every(u => is(given(u, i.name))))?.name, inside = Object.keys(g.nodes).sort().find(id => g.nodes[id]!.use === 'in');
  const there = edge !== undefined;
  if (inside === undefined) { inside = freshId(g.nodes, 'in'); edits.push({ do: 'addNode', graph: path, id: inside, node: { use: 'in', at } }); }
  if (edge === undefined) {
    edge = freePin(part.inputs, title.replace(/\s+/g, ' ').trim().slice(0, 24).trim() || 'Content');
    edits.push({ do: 'setPins', as, id: partId, inputs: [...part.inputs, { name: edge, kind: kindOf(t) }] });
    const made = new Map<string, Id>();
    for (const u of users) {
      const h = graphAt(p, u.path)!;
      let id = made.get(u.path) ?? Object.keys(h.nodes).sort().find(i => is(h.nodes[i]));
      if (id === undefined) { const o = h.nodes[u.node]!.at; id = freshId(h.nodes, title); edits.push({ do: 'addNode', graph: u.path, id, node: { ...nodeFor(t), at: freePlace(boxes(p, u.path, pins), o[0] - NODE_W - 48, o[1], NODE_W, HEAD + 3 * ROW) } }); }
      made.set(u.path, id);
      edits.push({ do: 'connect', graph: u.path, from: [id, outOf(t)], to: [u.node, edge] });
    }
  }
  return { from: [inside, edge], edits, says: there ? `${title} comes in already: ${edge} of In` : !users.length ? `${part.name} has a new input, ${edge}. Nothing uses ${part.name} yet, so nothing gives it` : users.length > 1 ? `${part.name} is used ${users.length} times: ${title} stands outside, beside each of them, and comes in as ${edge}` : `${title} stands outside, beside ${part.name}, and comes in as ${edge}` };
}
/** `on`: the node under the hand, and its input if it was one. */
export function dropThings(p: Project, path: string, things: readonly Thing[], at: XY, on: { node: Id; pin?: string | undefined } | null, pins: PinsOf): Dropped | { reason: string } {
  const spot: XY = [snap(at[0]), snap(at[1])], first = things[0]!, target = on ? own(graphAt(p, path)?.nodes, on.node) : undefined, w = nodeFor(first);
  // On a node that shows such a thing: it shows this one.
  if (on && target?.use === w.use) return things.length > 1 ? { reason: 'One at a time: it can only show one' } : { edits: Object.entries(w.set).map(([name, value]): Edit => ({ do: 'setSetting', graph: path, id: on.node, name, value })), ids: [on.node], says: null };
  // For the page of a puck an SVG is an image like any other.
  if (on && target?.use === 'artlux/image-file@1' && 'file' in first && first.kind === 'drawing' && things.length === 1) return { edits: [{ do: 'setSetting', graph: path, id: on.node, name: 'File', value: first.file }], ids: [on.node], says: null };
  const edits: Edit[] = [], ids: Id[] = [], says: string[] = [];
  let now = p;
  const add = (l: Edit[]): string | null => { const r = applyEdits(now, l, pins); if (!r.ok) return r.reason; now = r.project; edits.push(...l); return null; };
  const wired = target ? sources(graphAt(p, path)!) : null, taken = new Set<string>();
  for (const [i, t] of things.entries()) {
    let from: PinRef;
    // The words with this font are drawn where they are, also in a block. A sound plays there as well, and a table has a pin for each column.
    if (path === 'root' || ('file' in t && (t.kind === 'font' || t.kind === 'sound' || t.kind === 'table'))) {
      const where: XY = target ? freePlace(boxes(now, path, pins), target.at[0] - NODE_W - 48, target.at[1], NODE_W, HEAD + 3 * ROW) : [spot[0], spot[1] + i * 80], l = place(now, path, [t], where), no = add(l.edits);
      if (no) return { reason: no };
      ids.push(...l.ids); from = [l.ids[0]!, outOf(t)];
    } else {
      const o = outside(now, path, t, target ? [target.at[0] - NODE_W - 48, target.at[1]] : spot, pins), no = add(o.edits);
      if (no) return { reason: no };
      if (!ids.includes(o.from[0])) ids.push(o.from[0]);
      from = o.from; says.push(o.says);
    }
    if (!on || !target || 'file' in t && (t.kind === 'sound' || t.kind === 'table')) continue;
    // Into the input under the hand, or else into the first free one that takes it.
    const spec = pinsOfNode(now, path, on.node, pins)?.in ?? [], list = on.pin !== undefined && i === 0 ? [on.pin] : spec.filter(x => x.kind !== 'event' && !taken.has(x.name) && own(target.in, x.name) === undefined && (x.many || !wired!.has(pinKey(on.node, x.name)))).map(x => x.name);
    const pin = list.find(x => mayConnect(now, path, from, [on.node, x], pins).ok);
    if (pin !== undefined) { taken.add(pin); const no = add([{ do: 'connect', graph: path, from, to: [on.node, pin] }]); if (no) return { reason: no }; continue; }
    // A film wants a time of its own before a screen.
    const show = 'file' in t && t.kind === 'film' ? list.find(x => spec.some(s => s.name === x && s.kind === 'picture' && !s.many)) : undefined;
    if (show !== undefined) {
      const id = freshId(graphAt(now, path)!.nodes, 'timeline'), a = graphAt(now, path)!.nodes[from[0]]!.at, spotT = freePlace(boxes(now, path, pins), Math.min(a[0] + NODE_W + 48, target.at[0]), a[1], NODE_W, HEAD + 7 * ROW);
      const no = add([{ do: 'addNode', graph: path, id, node: { use: TIMELINE, at: spotT, set: freshSet(TIMELINE)! } }, { do: 'connect', graph: path, from, to: [id, 'Film 1'] }, { do: 'connect', graph: path, from: [id, 'Picture'], to: [on.node, show] }]);
      if (no) return { reason: no };
      taken.add(show); ids.push(id); says.push('A film needs a Timeline before a screen: one was put between'); continue;
    }
    if (on.pin !== undefined && i === 0) { const no = mayConnect(now, path, from, [on.node, on.pin], pins); return { reason: no.ok ? '' : no.reason }; }
  }
  return { edits, ids, says: says.at(-1) ?? null };
}
