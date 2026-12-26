// ForEach and Repeat are made here: empty, on the end of a wire, or around the chosen nodes.
import { COUNT, PART_FORMAT, REGION_LEAST, REGION_NAMES } from '@artlux/ix-contracts';
import type { Edit, GraphNode, Id, Part, Project, RegionKind } from '@artlux/ix-contracts';
import { regionOf, wrapNodes } from '@artlux/ix-project';
import type { Adding, CanvasApi } from './api.ts';
import { freshId, freshName, pinName } from './model.ts';
import { inputFrom, itemKind, pinFor, runIn } from './region.ts';
import { outputNow } from './values.ts';

const fresh = (p: Project, kind: RegionKind): { id: Id; name: string } => { const name = freshName(Object.values(p.blocks).map(b => b.name), REGION_NAMES[kind]); return { id: freshId(p.blocks, REGION_NAMES[kind].toLowerCase()), name }; };
/** An empty one. On a waiting wire it has that input already: a list is cut up, everything else goes to all runs. */
export function emptyFrame(api: CanvasApi, a: Pick<Adding, 'path' | 'at' | 'waiting'> & Partial<Pick<Adding, 'trail'>>, kind: RegionKind): { edits: Edit[]; node: GraphNode; wire: (node: Id) => { edit: Edit; pin: string } | null } {
  const { id, name } = fresh(api.project, kind), w = a.waiting, part: Part = { format: PART_FORMAT, id, name, inputs: [], outputs: [], graph: { nodes: { in: { use: 'in', at: [0, 0] }, out: { use: 'out', at: [REGION_LEAST[0], 0] } }, wires: [] }, region: { kind, size: [Math.max(REGION_LEAST[0], 336), Math.max(REGION_LEAST[1], 144)] } };
  let pin: string | undefined;
  // How many rounds: a number is mostly that.
  if (w?.side === 'out') { if (kind === 'repeat' && w.kind === 'number') pin = COUNT; else { pin = pinFor(part, [], pinName(w.pin)); part.inputs.push(inputFrom(pin, w.kind, itemKind(outputNow(api.painter.now, runIn(api.painter.now, a.trail ?? [], api.looked), w.node, w.pin)))); } }
  return { edits: [{ do: 'addPart', as: 'block', part }], node: { use: `block:${id}`, at: [a.at[0], a.at[1]] }, wire: node => (pin === undefined ? null : { edit: { do: 'connect', graph: a.path, from: [w!.node, w!.pin], to: [node, pin] }, pin }) };
}
/** Around the chosen nodes: they stay where they are seen. */
export function wrap(api: CanvasApi, path: string, trail: Id[], ids: Id[], kind: RegionKind): boolean {
  const p = api.project, { id, name } = fresh(p, kind), r = wrapNodes(p, path, ids, id, name, kind, api.pins);
  if ('reason' in r) { api.say(r.reason); return false; }
  if (!api.send(r.edits)) return false;
  const node = r.edits.find(e => e.do === 'addNode' && e.graph === path && e.node.use === `block:${id}`);
  if (node?.do === 'addNode') api.select({ is: 'nodes', path, trail, ids: [node.id] });
  tellLost(api, r.lost);
  return true;
}
export const tellLost = (api: CanvasApi, lost: readonly string[]): void => { if (lost.length) api.say(`${lost.length > 1 ? 'These wires no longer fit, and are' : 'This wire no longer fits, and is'} gone: ${lost.join(', ')}`); };
/** ForEach or Repeat, when this node is one. */
export const frameKind = (p: Project, use: string): RegionKind | undefined => regionOf(p, use)?.region!.kind;
