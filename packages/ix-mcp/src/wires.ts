// What only a wire can bring: a shape, points, a material, a picture. Small models write the names of the nodes into "in" instead, so the refusal shows the wires with those names.
import { libraryPins } from '@artlux/ix-contracts';
import type { GraphNode, Pins, Project, Value } from '@artlux/ix-contracts';
import { aKind, graphAt, pinsOfNode, takes } from '@artlux/ix-project';
import { nodeNames } from './say.ts';
import { json, only, pin, plural, quote, some } from './text.ts';

type Loose = Record<string, any>;
const isObj = (v: unknown): v is Loose => typeof v === 'object' && v !== null && !Array.isArray(v);
const TYPED = new Set(['text', 'choice', 'colour', 'number', 'switch', 'event', 'list']);
const wire = (graph: string, from: string, to: string) => json({ do: 'connect', ...(graph !== 'root' && { graph }), from, to });

/** `p`: the piece with the edits before `e`. `all`: the whole list, as nodes may come behind it. Null: this is not what is wrong. */
export function byWire(p: Project, all: readonly unknown[], e: unknown): string | null {
  if (!isObj(e) || e.do !== 'addNode' && e.do !== 'setInput' || typeof e.id !== 'string') return null;
  const path = String(e.graph ?? 'root'), g = graphAt(p, path); if (!g) return null;
  const news = (all as (Loose | null)[]).flatMap(x => (x?.do === 'addNode' && String(x.graph ?? 'root') === path && typeof x.id === 'string' && isObj(x.node) ? [[x.id, x.node as GraphNode] as const] : [])), nodes = { ...Object.fromEntries(news), ...g.nodes };
  const pins = (id: string): Pins | null => { const n = nodes[id]; return !n ? null : Object.hasOwn(g.nodes, id) ? pinsOfNode(p, path, id, libraryPins) : libraryPins(String(n.use), isObj(n.set) ? n.set as Record<string, Value> : {}); };
  const known = [...nodeNames(p, g), ...news.map(([id, n]) => ({ id, name: String(n.name ?? id) }))], mine = pins(e.id)?.in ?? [];
  for (const [name, input] of e.do === 'setInput' ? [[String(e.name), e.input]] : Object.entries(isObj(e.node?.in) ? e.node.in : {})) {
    const s = mine.find(x => x.name === name), v = isObj(input) && 'value' in input ? input.value : undefined; if (!s || TYPED.has(s.kind) || v === undefined || v === null || Array.isArray(v) && !v.length) continue;
    const names = [v].flat(), wires: string[] = [], none: string[] = [];
    for (const w of names) {
      const [, node, out] = typeof w === 'string' ? /^(?:root\/)?([^.]+)(?:\.(.+))?$/.exec(w) ?? [] : [], id = node === undefined ? undefined : Object.hasOwn(nodes, node) ? node : only(node, known);
      const fit = id === undefined || id === e.id ? [] : (pins(id)?.out ?? []).filter(o => takes(s, o.kind)), o = fit.find(x => x.name === out) ?? fit.find(x => x.kind === s.kind) ?? fit[0];
      if (o) wires.push(wire(path, `${id}.${o.name}`, `${e.id}.${name}`)); else if (typeof w === 'string') none.push(id === undefined ? `there is no node ${quote(w, 60)}` : `${quote(w, 60)} gives nothing for ${pin(name)}`);
    }
    if (!wires.length && !none.length && names.some(w => !isObj(w))) none.push('no node is named');
    if (!wires.length && !none.length) return null;
    return `Only a wire brings ${aKind(s.kind)}. ${e.do === 'addNode' ? `Leave ${pin(name)} out of "in", and add` : 'Instead of setInput send'} ${wires.length ? `${plural(wires.length, 'edit')}${e.do === 'addNode' ? ' behind it' : ''}: ${some(wires, 8)}` : `for each thing: ${wire(path, `<node>.${s.kind === 'entity' ? 'Entity' : '<output>'}`, `${e.id}.${name}`)}`}${none.length ? ` (${some(none, 4)})` : ''}`;
  }
  return null;
}

/** Nothing arrives at the table: which wire is missing, with the nodes that are there. */
export function emptyTable(p: Project, output: string): string {
  const of = (use: string) => Object.keys(p.root.nodes).filter(k => p.root.nodes[k]!.use === use), top = of('artlux/table@1').find(k => p.root.nodes[k]!.set?.Output === output), id = top ?? output, used = (k: string, pin: string) => p.root.wires.some(w => w.from[0] === k && w.from[1] === pin);
  const eyes = of('artlux/renderer-3d@1').filter(k => !used(k, 'Picture')), first = top === undefined ? `${json({ do: 'addNode', id, use: 'artlux/table@1', set: { Output: output } })}, then ` : '';
  const things = Object.keys(p.root.nodes).filter(k => libraryPins(p.root.nodes[k]!.use, p.root.nodes[k]!.set ?? {})?.out.some(o => o.kind === 'entity' && o.name === 'Entity') && !used(k, 'Entity'));
  return eyes.length ? `Give it the picture of the Renderer: ${first}${wire('root', `${eyes[0]}.Picture`, `${id}.Background`)}.`
    : things.length ? `Wire each thing to it: ${first}${some(things.map(k => wire('root', `${k}.Entity`, `${id}.3D Scene`)), 4)}. Or put them into a renderer-3d with a camera, and its Picture into Background.`
    : `Give it a picture, such as ${first}${wire('root', '<node>.Picture', `${id}.Background`)}, or 3D things in its input "3D Scene".`;
}
