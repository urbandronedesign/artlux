// What the page needs of a project and of one image. The app sends no more than that (`slim`, `lean`), and the page reads it (`readImage`). Pure.
import { hasItems, isRef, THREE_CODE, WRITES } from '@artlux/ix-contracts';
import type { FrameResult, Graph, GraphNode, Id, Part, Picture, Project, Ref, Value, Visit } from '@artlux/ix-contracts';
import { codeKey, codeText, inputsOf, pinsOf } from '../code.ts';
import type { LayerIn } from '../life.ts';

export const refsIn = (v: Value | undefined): Ref[] => (Array.isArray(v) ? v as unknown[] : [v]).filter(isRef);
const RENDERER = 'artlux/renderer-3d@1', TABLE = 'artlux/table@1', LAYER = 'artlux/layer@1', BUTTON = 'artlux/button@1', FILE = 'artlux/scene-file@1', KEPT = new Set([TABLE, LAYER, FILE, BUTTON]);
const own = <T>(o: Record<string, T> | undefined, k: string): T | undefined => (o && Object.hasOwn(o, k) ? o[k] : undefined);
const byId = ([a]: [string, unknown], [b]: [string, unknown]) => (a < b ? -1 : a > b ? 1 : 0);
/** The graph of a run, by its `part`: `root`, `block:<id>` or `puck:<id>`. */
export const graphOf = (p: Project, part: string): Graph | undefined => part === 'root' ? p.root : part.startsWith('block:') ? own(p.blocks, part.slice(6))?.graph : part.startsWith('puck:') ? own(p.pucks, part.slice(5))?.graph : undefined;
const using = (g: Graph | undefined, use: string): [Id, GraphNode][] => Object.entries(g?.nodes ?? {}).filter(([, n]) => n.use === use).sort(byId);

/** On the table: things in its scene. The others have a page of their own (studio-page). */
const here = (n: GraphNode): boolean => KEPT.has(n.use) || n.use === THREE_CODE && codeText(n).space === 'Table';
/** Does this wire carry what the code of a scene says all the time? Then it must run, also unseen. Events of a *Layer* do not count: they come from fingers. */
const says = (n: GraphNode | undefined, pin: string): boolean => n?.use === THREE_CODE ? pin !== 'Picture' && pin !== 'Entity' : n?.use === LAYER && pinsOf(n.set).out.some(p => p.name === pin);
const slimmed = new WeakMap<Graph, Graph>();
/** Without places, machines, and most of the wires: moving a node on the canvas changes nothing here. A graph that was not edited is the same object as before, so in a drag only one is looked at. */
function slimGraph(g: Graph): Graph {
  let s = slimmed.get(g);
  if (!s) slimmed.set(g, s = { wires: g.wires.filter(w => { const n = own(g.nodes, w.from[0]); return !!n && here(n) && says(n, w.from[1]); }), nodes: Object.fromEntries(Object.entries(g.nodes).filter(([, n]) => here(n)).map(([id, n]) => [id, { use: n.use, at: [0, 0] as [number, number], ...(n.set && { set: n.set }), ...(n.use === LAYER && n.in && { in: n.in }), ...(n.use === BUTTON && n.name && { name: n.name }) }])) });
  return s;
}
/** The puck UIs stay whole: where a node stands on the canvas orders the page. */
export const slim = (p: Project): Project => ({ format: p.format, name: '', root: slimGraph(p.root), blocks: Object.fromEntries(Object.entries(p.blocks).map(([id, b]) => [id, { format: b.format, id, name: '', inputs: [], outputs: [], graph: slimGraph(b.graph) } satisfies Part])), pucks: p.pucks, channels: p.channels, room: { format: p.room.format, outputs: {} } });

/** All that the table needs drawn: what stands in its 3D scene, the picture that lies under it, the pictures on the inputs of its layers, and code that something listens to. */
export function wantedByTable(p: Project, visit: Visit, values: FrameResult['values']): { values: Value[]; keys: string[]; /** Renderers that are wired and switched off: the page makes them ready (ix-draw, core/ahead.ts). */ later: string[] } {
  const out: Value[] = [], keys: string[] = [], later: string[] = [];
  for (const r of Object.values(visit.runs)) for (const [id, n] of Object.entries(graphOf(p, r.part)?.nodes ?? {})) {
    const key = `${r.id}/${id}`;
    if (n.use === THREE_CODE && graphOf(p, r.part)!.wires.some(w => w.from[0] === id)) keys.push(key);
    if (n.use === RENDERER && graphOf(p, r.part)!.wires.some(w => w.from[0] === id)) later.push(key);
    if (n.use !== TABLE && n.use !== LAYER) continue;
    for (const [name, v] of Object.entries(own(values, key) ?? {})) if (n.use === TABLE ? name === '3D Scene' || name === 'Background' : name !== '3D Scene') if (v !== null && v !== undefined) out.push(v);
  }
  return { values: out, keys, later };
}
/** Of the values of an image: the node *Table*, every *Layer* and *Button*, and all of the puck UIs. */
export function lean(p: Project, visit: Visit, values: FrameResult['values']): FrameResult['values'] {
  const out: FrameResult['values'] = {};
  for (const r of Object.values(visit.runs)) { const g = graphOf(p, r.part), all = r.part.startsWith('puck:'); for (const [id, n] of Object.entries(g?.nodes ?? {})) if (all || n.use === TABLE || n.use === LAYER || n.use === BUTTON || n.use === THREE_CODE) { const k = `${r.id}/${id}`, v = own(values, k); if (v) out[k] = v; } }
  return out;
}

const writes = (n: GraphNode): Id | null => ((Object.hasOwn(WRITES, n.use) || hasItems(n.use)) && typeof n.set?.Channel === 'string' && n.set.Channel !== '' ? n.set.Channel : null);
/** The channels that something on the page of a puck can write. */
export const writesOf = (p: Project): Set<Id> => new Set(Object.values(p.pucks).flatMap(u => Object.values(u.graph.nodes).flatMap(n => writes(n) ?? [])));
/** What a hand can turn now: `<puck>/<channel>`, and `/<channel>` without the puck. */
export function dialsOf(p: Project, visit: Visit, values: FrameResult['values']): string[] {
  return Object.values(visit.runs).flatMap(r => {
    if (r.puck === undefined || !r.part.startsWith('puck:') || !visit.pucks[r.puck]?.here) return [];
    const all = Object.entries(graphOf(p, r.part)?.nodes ?? {}), ui = all.find(([, n]) => n.use === 'artlux/puck-page@1'), shown = ui && own(values, `${r.id}/${ui[0]}`)?.['Puck UI'], page = shown && typeof shown === 'object' && 'page' in shown ? shown.page : null;
    return page === null ? [] : all.flatMap(([id, n]) => { const c = writes(n), v = own(values, `${r.id}/${id}`); return c !== null && (n.set?.['On Page'] || page) === page && v?.Show !== false && v?.Enabled !== false ? [`${r.puck}/${c}`, `/${c}`] : []; });
  });
}

/** Every scene file that the author has put somewhere: loaded before a block needs it. */
export function scenesOf(p: Project): string[] {
  const all = new Set<string>(), put = (v: unknown) => { if (typeof v === 'string' && v !== '') all.add(v); };
  for (const g of [p.root, ...Object.values(p.blocks).map(b => b.graph), ...Object.values(p.pucks).map(b => b.graph)]) { for (const [, n] of using(g, FILE)) put(n.set?.File); for (const [, n] of using(g, LAYER)) { const i = own(n.in, 'Scene'); if (i && 'value' in i) put(i.value); } }
  return [...all].sort();
}

const picture = (v: Value | undefined): Picture | null => (v && typeof v === 'object' && 'kind' in v && v.kind !== 'transform' ? v as Picture : null);
export function readImage(p: Project, visit: Visit, values: FrameResult['values']): { background: Picture | null; scene: Picture[]; things: Ref[]; layers: LayerIn[] } {
  const runs = Object.values(visit.runs).sort((a, b) => a.id - b.id), root = runs.find(r => r.part === 'root'), table = root && using(p.root, TABLE).map(([id]) => own(values, `${root.id}/${id}`)).find(Boolean);
  const all = table?.['3D Scene'], some: unknown[] = Array.isArray(all) ? all : [all];
  const wired = (part: string, node: Id) => (graphOf(p, part)?.wires.some(w => w.from[0] === node) ? { wired: true as const } : {});
  const layers = runs.flatMap(r => using(graphOf(p, r.part), LAYER).map(([node, n]): LayerIn => {
    const { Scene, '3D Scene': _, ...inputs } = own(values, `${r.id}/${node}`) ?? {};
    // Beside its inputs stand its outputs, which came from the scene itself.
    const pins = pinsOf(n.set);
    for (const o of pins.out) if (!pins.in.some(i => i.name === o.name)) delete inputs[o.name];
    return { run: r.id, node, file: typeof Scene === 'string' && Scene !== '' ? Scene : null, since: r.since, inputs, ...wired(r.part, node) };
  })), codes = runs.flatMap(r => using(graphOf(p, r.part), THREE_CODE).map(([node, n]): LayerIn => ({ run: r.id, node, file: codeText(n).code.trim() ? codeKey(r.part, node) : null, since: r.since, inputs: inputsOf(n, own(values, `${r.id}/${node}`)), ...wired(r.part, node) })));
  return { background: picture(table?.Background), scene: some.flatMap(v => (isRef(v) ? [] : picture(v as Value) ?? [])), things: refsIn(all), layers: [...layers, ...codes] };
}

/** `next`, but every part of it that says the same as before is the OLD object: who compares objects then does nothing. */
export function sameParts<T>(old: T, next: T): T {
  if (Object.is(old, next)) return old;
  if (typeof old !== 'object' || typeof next !== 'object' || !old || !next || Array.isArray(old) !== Array.isArray(next)) return next;
  const a = old as Record<string, unknown>, b = next as Record<string, unknown>, keys = Object.keys(b);
  let same = keys.length === Object.keys(a).length;
  for (const k of keys) { if (!Object.hasOwn(a, k)) { same = false; continue; } b[k] = sameParts(a[k], b[k]); same &&= b[k] === a[k]; }
  return same ? old : next;
}
