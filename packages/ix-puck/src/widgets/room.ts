// A ring stands around the puck and cannot move aside: when something fixed is in its way, it must begin further out, or turn. Which place is free is
// not computed but tried, with the same `arrange` that lays out the page: so what is found here is what one sees.
import { libraryPins } from '@artlux/ix-contracts';
import type { Graph, Id, Project, Value } from '@artlux/ix-contracts';
import { arrange, isRing, RING_HALF, touches } from '../arrange.ts';
import type { Thing } from '../element.ts';
import { thingsOf } from '../layout.ts';
import { INNER } from './items.ts';

type Set_ = Record<string, Value>;
/** Further out a hand no longer reaches it, and on most of a table it would run off the edge. */
export const OUTMOST = 240;
/** Air to what the author has placed; between two others less is enough: they found their places by themselves. */
const AIR = 3, LESS = 0.9;
const boxed = (t: Thing) => t.group?.layout === 'Row' || t.group?.layout === 'Stack';
/** Who lies on whom, by their nodes. A free group or a ring of things is only what stands in it. */
export function clashes(things: readonly Thing[], me?: Id): Map<string, [Thing, Thing]> {
  const out = new Map<string, [Thing, Thing]>(), all = things.filter(t => !t.group || boxed(t)), up = new Map(things.map(t => [t.node, t.in])), within = (a: Thing, b: Thing) => { for (let g = isRing(a) ? undefined : a.in, k = 0; g !== undefined && k < 9; g = up.get(g), k++) if (g === b.node) return true; return false; };
  all.forEach((a, i) => { for (const b of all.slice(i + 1)) if (!within(a, b) && !within(b, a) && touches(a, b, (a.node === me && b.placed) || (b.node === me && a.placed) ? AIR : LESS)) out.set([a.node, b.node].sort().join('\n'), [a, b]); });
  return out;
}
/** What decides where the ring of this widget stands. The others are its form, and never touched. */
export function placing(use: string): string[] {
  const has = libraryPins(use, {})?.set?.map(s => s.name) ?? [];
  return [has.includes('Distance') ? 'Distance' : 'Size', ...(use === 'artlux/arc-slider@1' ? ['Middle'] : use === 'artlux/arc-label@1' ? ['Side'] : [])];
}
function* places(use: string, set: Set_): Generator<Set_> {
  const [far] = placing(use), at = function* (more: Set_): Generator<Set_> { yield more; for (let r = INNER + 4; r < OUTMOST; r += 4) yield { ...more, [far!]: far === 'Distance' ? r : 2 * (r + 2 * RING_HALF) }; };
  // A slider is as good at the other side of the puck. A title is not: under it, the hand covers it.
  if (use === 'artlux/arc-slider@1') { const want = typeof set.Middle === 'number' ? set.Middle : 90, all = [want, -want, 0].filter((v, i, l) => l.indexOf(v) === i); for (const s of at({})) for (const m of all) yield m === want ? s : { ...s, Middle: m }; }
  else if (use === 'artlux/arc-label@1') { yield* at({}); yield* at({ Side: set.Side === 'Bottom' ? 'Top' : 'Bottom' }); }
  else yield* at({});
}
/**
 * The settings with which the ring `id` lies on nothing, and nothing gives way to it onto something else. Empty: it is well as it is, or it is no ring.
 * Null: there is no such place, and the author must be told. `pages`: all on which it is seen.
 */
export function room(project: Project, graph: Graph, id: Id, pages: readonly string[]): Set_ | null {
  const node = graph.nodes[id]!, { [id]: _, ...others } = graph.nodes, seen = (page: string, more: Set_) => thingsOf(project, { ...graph, nodes: { ...others, [id]: { ...node, set: { ...node.set, ...more } } } }, page);
  if (!isRing(seen(pages[0]!, {}).find(t => t.node === id) ?? {})) return {};
  // What lay on something before is not made better by moving this one.
  const was = pages.map(p => arrange(thingsOf(project, { ...graph, nodes: others }, p))), old = was.map(l => clashes(l)), fixed = was.map(l => l.filter(t => t.placed));
  for (const more of places(node.use, node.set ?? {})) if (pages.every((p, i) => {
    const things = seen(p, more), me = things.find(t => t.node === id)!;
    // Most places fall here already, without a whole page being laid out.
    return me.w / 2 + me.band! <= OUTMOST && !fixed[i]!.some(t => (!t.group || boxed(t)) && touches(me, t, AIR)) && [...clashes(arrange(things), id).keys()].every(k => old[i]!.has(k));
  })) return more;
  return null;
}
/** On whom it lies, for the word to the author. */
export function onWhom(project: Project, graph: Graph, id: Id, pages: readonly string[]): string[] {
  return [...new Set(pages.flatMap(p => [...clashes(arrange(thingsOf(project, graph, p)), id).values()].flatMap(([a, b]) => (a.node === id ? [b] : b.node === id ? [a] : []).map(t => graph.nodes[t.node]!.name || t.text))))];
}
