// How large a Renderer is that takes the size of its screen. Worked out from the project alone, once for each place where it stands: the same block may stand before two screens.
import { AS_SCREEN, MAX_SIDE, MIN_SIDE, outputOrder, pictureSize, REF_KINDS } from '@artlux/ix-contracts';
import type { Id, Machine, Project, RefKind, Value } from '@artlux/ix-contracts';
import { own } from './convert.ts';
import type { GraphIx, NodeIx, ProjectIx } from './graphs.ts';

/** The nodes that some state of it plays, also inside. */
export function played(m: Machine | undefined, into = new Set<Id>()): Set<Id> {
  for (const s of Object.values(m?.states ?? {})) { if (s.play !== undefined) into.add(s.play); if (s.inside) played(s.inside, into); }
  return into;
}

/** Where a graph stands: the root, or one use of a part in another place. One object for each, for as long as the project is the same. */
export interface Place { path: string; up?: Place; /** The node of the part, in `up`. */ node?: Id; kids: Map<Id, Place>; sets: Map<NodeIx, NodeIx['set']> }
export const place = (path: string, up?: Place, node?: Id): Place => ({ path, ...(up && node !== undefined && { up, node }), kids: new Map(), sets: new Map() });
export function inside(up: Place, node: Id, path: string): Place { let p = up.kids.get(node); if (p?.path !== path) up.kids.set(node, p = place(path, up, node)); return p; }

export const sized = (set: Record<string, Value>): boolean => set.Size === AS_SCREEN;
const side = (v: unknown, or: number): number => Math.min(MAX_SIDE, Math.max(MIN_SIDE, Math.round(typeof v === 'number' && Number.isFinite(v) ? v : or)));
/** In the units of whoever draws: 1000 high. */
export const sideOf = (set: Record<string, Value>, pin: string): number => (pin === 'Height' ? 1000 : 1000 * side(set.Width, 1920) / side(set.Height, 1080));

/** Its settings, with the size that counts there. The same object as long as the project is the same. */
export function settings(ix: ProjectIx, project: Project, at: Place, n: NodeIx): NodeIx['set'] {
  let set = at.sets.get(n);
  if (!set) at.sets.set(n, set = Object.freeze({ ...n.set, ...size(ix.graph, project, at, n.id) }));
  return set;
}

/** Everything that a picture can go on as: another picture, or something that is drawn with it. */
const carries = (kind: string): boolean => kind === 'picture' || REF_KINDS.includes(kind as RefKind);
const users = new WeakMap<GraphIx, Map<string, [NodeIx, string][]>>();
function usersOf(g: GraphIx, node: Id, pin: string): [NodeIx, string][] {
  let m = users.get(g);
  if (!m) { users.set(g, m = new Map()); for (const to of g.nodes) for (const i of to.ins) for (const s of i.from ?? []) { const k = `${s.node.id}/${s.pin}`, l = m.get(k), u: [NodeIx, string] = [to, i.pin.name]; if (l) l.push(u); else m.set(k, [u]); } }
  return m.get(`${node}/${pin}`) ?? [];
}
function size(graph: ProjectIx['graph'], project: Project, from: Place, node: Id): { Width: number; Height: number } {
  const seen = new Map<Place, Set<string>>(), left: [Place, Id, string][] = [[from, node, 'Picture']], ends = new Set<string>();
  for (let l; (l = left.pop());) {
    const [at, id, pin] = l, k = `${id}/${pin}`, g = graph(at.path); let was = seen.get(at);
    if (!was) seen.set(at, was = new Set());
    if (!g || was.has(k)) continue;
    was.add(k);
    for (const [to, name] of usersOf(g, id, pin)) {
      if (to.room) { if (typeof to.set.Output === 'string') ends.add(to.set.Output); }
      else if (to.kind === 'out') {
        // Out of the block, by its node or by any Automata that plays it, now or later.
        if (at.up) for (const n of graph(at.up.path)?.nodes ?? []) if (n.id === at.node || n.kind === 'automata' && played(n.node.machine).has(at.node!)) left.push([at.up, n.id, name]);
      } else if (to.kind === 'block' || to.kind === 'region' || to.kind === 'puck') { for (const n of graph(to.use)?.nodes ?? []) if (n.kind === 'in') left.push([inside(at, to.id, to.use), n.id, name]); }
      else for (const o of to.outs) if (carries(o.kind)) left.push([at, to.id, o.name]);
    }
  }
  const all = project.room.outputs, of = (kind: string) => { const id = outputOrder(all).find(o => ends.has(o) && all[o]!.kind === kind); return id === undefined ? undefined : own(all, id); };
  const screen = of('screen') ?? of('sender'), table = screen ? undefined : of('table');
  // The table is measured in millimetres: only its shape counts.
  const pixels = screen?.kind === 'screen' || screen?.kind === 'sender' ? pictureSize(screen) : null;
  let [w, h] = pixels ? [pixels.width, pixels.height] : table?.kind === 'table' ? [table.widthMm, table.heightMm].map(v => v * 1080 / Math.min(table.widthMm, table.heightMm)) as [number, number] : [1920, 1080];
  if (!(w > 0 && h > 0 && Number.isFinite(w / h))) [w, h] = [1920, 1080];
  const less = Math.min(1, MAX_SIDE / Math.max(w, h));
  return { Width: side(w * less, 1920), Height: side(h * less, 1080) };
}

