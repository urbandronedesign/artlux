// Is this a frame, where does it stand, and what may stand in it. Apart from the edits of regions.ts, because those ask apply.ts, and apply.ts asks this.
import { LIBRARY, MAKES, OSC_IN, OSC_OUT, PICTURE_FOLDER, REGION_NAMES, WS_IN, WS_OUT } from '@artlux/ix-contracts';
import type { GraphNode, Id, Part, PinsOf, Project } from '@artlux/ix-contracts';
import { get, graphAt, graphs, sorted, splitUse } from './core.ts';

/** The part behind `block:<id>` when it is a frame. */
export function regionOf(p: Pick<Project, 'blocks'>, use: string): Part | undefined { if (!use.startsWith('block:')) return undefined; const part = get(p.blocks, use.slice(6)); return part?.region ? part : undefined; }
export const hasRegions = (p: Pick<Project, 'blocks'>): boolean => { for (const k in p.blocks) if (p.blocks[k]!.region) return true; return false; };

/** The frame that this graph runs in, itself or somewhere around it: the nearest. */
export function frameAround(p: Project, path: string): Part | undefined {
  if (!hasRegions(p)) return undefined;
  const seen = new Set([path]), all = graphs(p);
  for (const at of seen) {
    const own = regionOf(p, at);
    if (own) return own;
    for (const g of all) if (!seen.has(g.path) && Object.values(g.graph.nodes).some(n => n.use === at)) seen.add(g.path);
  }
  return undefined;
}
const INPUT = '. Put it outside and wire its picture in', ONCE: Record<string, string> = {
  'artlux/video-in@1': INPUT, 'artlux/ndi-receiver@1': INPUT, 'artlux/spout-receiver@1': INPUT,
  'artlux/audio-in@1': '. Put it outside and wire its value in', 'artlux/audio-player@1': '. Sounds stand outside, once', 'artlux/show@1': '. It changes the whole piece: put it outside',
  [OSC_IN]: '. Put it outside and wire its value in', [WS_IN]: '. Put it outside and wire its value in', [OSC_OUT]: '. All its runs would send to one address: put it outside and wire a list into it', [WS_OUT]: '. All its runs would send under one name: put it outside and wire a list into it',
};
/** Why this node cannot run many times, as the end of a sentence; or null. Not what is deeper inside. */
function once(n: GraphNode, pins: PinsOf): string | null {
  if (n.use === 'automata' || n.machine) return '. States belong to the visit: put the Automata outside, or use Damper, Counter and S+H inside';
  if (n.use.startsWith('puck:')) return '. Put it outside';
  const said = get(ONCE, n.use) ?? (get(MAKES, n.use) && '. Sounds stand outside, once'), lib = get(LIBRARY, n.use);
  if (said) return said;
  if (lib?.place === 'root') return '. It is one output for the whole piece: wire the frame into it';
  if (lib?.place === 'puck' || lib?.category === 'Interface') return '. It has one place on the table: put it outside';
  // Its folder is the same in each run, but Index is not: a wall of pictures.
  if (n.use === PICTURE_FOLDER) return null;
  const spec = pins(n.use, n.set ?? {});
  if (spec && [...spec.in, ...spec.set ?? []].some(s => s.kind === 'content')) return lib?.category === 'Sound' ? '. Sounds stand outside, once' : n.use === 'artlux/film-info@1' ? '. Put it outside and wire its numbers in' : n.use === 'artlux/model-file@1' ? '. Put it outside and wire its thing in' : INPUT;
  return null;
}
/** May this node run many times, and all that is in it? The reason, or null. */
export function notInRegion(p: Project, node: GraphNode, title: string, frame: Pick<Part, 'region'>, pins: PinsOf): string | null {
  const name = REGION_NAMES[frame.region!.kind], own = once(node, pins);
  if (own) return `"${title}" cannot stand in ${name}${own}`;
  if (!node.use.startsWith('block:')) return null;
  const seen = new Set([node.use]);
  for (const use of seen) for (const id of sorted(graphAt(p, use)?.nodes ?? {})) {
    const n = graphAt(p, use)!.nodes[id]!, why = once(n, pins);
    if (why) return `"${title}" cannot stand in ${name}, because of "${n.name ?? get(LIBRARY, n.use)?.name ?? (n.machine ? 'Automata' : id)}" in it${why}`;
    if (n.use.startsWith('block:')) seen.add(n.use);
  }
  return null;
}

/** Where each frame stands. */
export function frameNodes(p: Project): Map<Id, { path: string; id: Id }[]> {
  const out = new Map<Id, { path: string; id: Id }[]>();
  if (!hasRegions(p)) return out;
  for (const id of sorted(p.blocks)) if (p.blocks[id]!.region) out.set(id, []);
  for (const { path, graph } of graphs(p)) for (const id of sorted(graph.nodes)) { const [kind, part] = splitUse(graph.nodes[id]!.use); if (kind === 'block') out.get(part)?.push({ path, id }); }
  return out;
}
