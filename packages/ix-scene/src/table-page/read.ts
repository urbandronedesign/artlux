// What the page needs of a project and of one image. The app sends no more than that (`slim`, `lean`), and the page reads it (`readImage`). Pure.
import { hasItems, WRITES } from '@artlux/ix-contracts';
import type { FrameResult, Graph, GraphNode, Id, Part, Picture, Project, Value, Visit } from '@artlux/ix-contracts';
import type { LayerIn } from '../life.ts';

const TABLE = 'artlux/table@1', LAYER = 'artlux/layer@1', FILE = 'artlux/scene-file@1', KEPT = new Set([TABLE, LAYER, FILE]);
const own = <T>(o: Record<string, T> | undefined, k: string): T | undefined => (o && Object.hasOwn(o, k) ? o[k] : undefined);
const byId = ([a]: [string, unknown], [b]: [string, unknown]) => (a < b ? -1 : a > b ? 1 : 0);
/** The graph of a run, by its `part`: `root`, `block:<id>` or `puck:<id>`. */
export const graphOf = (p: Project, part: string): Graph | undefined => part === 'root' ? p.root : part.startsWith('block:') ? own(p.blocks, part.slice(6))?.graph : part.startsWith('puck:') ? own(p.pucks, part.slice(5))?.graph : undefined;
const using = (g: Graph | undefined, use: string): [Id, GraphNode][] => Object.entries(g?.nodes ?? {}).filter(([, n]) => n.use === use).sort(byId);

const slimmed = new WeakMap<Graph, Graph>();
/** Without places, wires and machines: moving a node on the canvas changes nothing here. A graph that was not edited is the same object as before, so in a drag only one is looked at. */
function slimGraph(g: Graph): Graph {
  let s = slimmed.get(g);
  if (!s) slimmed.set(g, s = { wires: [], nodes: Object.fromEntries(Object.entries(g.nodes).filter(([, n]) => KEPT.has(n.use)).map(([id, n]) => [id, { use: n.use, at: [0, 0] as [number, number], ...(n.set && { set: n.set }), ...(n.use === LAYER && n.in && { in: n.in }) }])) });
  return s;
}
/** The puck UIs stay whole: where a node stands on the canvas orders the page. */
export const slim = (p: Project): Project => ({ format: p.format, name: '', root: slimGraph(p.root), blocks: Object.fromEntries(Object.entries(p.blocks).map(([id, b]) => [id, { format: b.format, id, name: '', inputs: [], outputs: [], graph: slimGraph(b.graph) } satisfies Part])), pucks: p.pucks, channels: p.channels, room: { format: p.room.format, outputs: {} } });

/** Of the values of an image: the node *Table*, every *Layer*, and all of the puck UIs. */
export function lean(p: Project, visit: Visit, values: FrameResult['values']): FrameResult['values'] {
  const out: FrameResult['values'] = {};
  for (const r of Object.values(visit.runs)) { const g = graphOf(p, r.part), all = r.part.startsWith('puck:'); for (const [id, n] of Object.entries(g?.nodes ?? {})) if (all || n.use === TABLE || n.use === LAYER) { const k = `${r.id}/${id}`, v = own(values, k); if (v) out[k] = v; } }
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
export function readImage(p: Project, visit: Visit, values: FrameResult['values']): { background: Picture | null; scene: Picture | null; layers: LayerIn[] } {
  const runs = Object.values(visit.runs).sort((a, b) => a.id - b.id), root = runs.find(r => r.part === 'root'), table = root && using(p.root, TABLE).map(([id]) => own(values, `${root.id}/${id}`)).find(Boolean);
  const layers = runs.flatMap(r => using(graphOf(p, r.part), LAYER).map(([node]): LayerIn => {
    const { Scene, '3D Scene': _, ...inputs } = own(values, `${r.id}/${node}`) ?? {};
    return { run: r.id, node, file: typeof Scene === 'string' && Scene !== '' ? Scene : null, since: r.since, inputs };
  }));
  return { background: picture(table?.Background), scene: picture(table?.['3D Scene']), layers };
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
