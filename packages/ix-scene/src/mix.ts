// A picture (a tree of mixes) → how much of each layer is seen. Pure.
import type { Id, Picture, RunId } from '@artlux/ix-contracts';

export interface Seen { run: RunId; node: Id; weight: number }
export const layerKey = (run: RunId, node: Id): string => `${run}/${node}`;
/** By run as a number, then node by character code: never the order of a file. */
export const byRun = (a: { run: RunId; node: Id }, b: { run: RunId; node: Id }): number => a.run - b.run || (a.node < b.node ? -1 : a.node > b.node ? 1 : 0);

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
// The same picture can feed both sides of a mix again and again (2^n ends): the walk must stop somewhere. As in ix-room.
const MAX_DEPTH = 32, MAX_ENDS = 4096;
const CANNOT: Record<string, string> = { film: 'A film', image: 'An image', fill: 'A colour', page: 'A puck page' };

/**
 * The weight of a layer is the product of the amounts that lead to it; if it stands twice, they are added. A layer with weight 0
 * is listed too: it lives, unseen. `wrong`: said to the author.
 */
export function weigh(picture: Picture | readonly Picture[] | null | undefined): { seen: Seen[]; wrong: string[] } {
  const found = new Map<string, Seen>(), wrong = new Set<string>();
  let ends = 0;
  // Two passes, first what is seen: a large side with amount 0 must not use up the limit before it.
  const walk = (p: Picture | null | undefined, weight: number, depth: number, silent: boolean): void => {
    if (ends >= MAX_ENDS || depth > MAX_DEPTH) { ends++; wrong.add('This mix is too large: a part of it is not shown.'); return; }
    if (p?.kind === 'mix') {
      if (!num(p.amount)) wrong.add('The amount of a mix is not a number: it counts as 0.');
      const k = num(p.amount) ? Math.min(1, Math.max(0, p.amount)) : 0;
      if (silent || weight * (1 - k) > 0) walk(p.a, weight * (1 - k), depth + 1, silent);
      if (silent || weight * k > 0) walk(p.b, weight * k, depth + 1, silent);
      return;
    }
    ends++;
    if (!p) return; // Nothing is no fault: the background alone.
    if (p.kind !== 'scene') { wrong.add(`${CANNOT[p.kind] ?? 'This'} cannot stand in the 3D scene of the table: only layers can.`); return; }
    if (silent && weight > 0) return;
    const key = layerKey(p.run, p.node), same = found.get(key);
    if (same) same.weight = Math.min(1, same.weight + weight); else found.set(key, { run: p.run, node: p.node, weight });
  };
  const all = Array.isArray(picture) ? picture as readonly Picture[] : [picture as Picture | null | undefined];
  for (const p of all) walk(p, 1, 0, false);
  ends = 0;
  for (const p of all) walk(p, 1, 0, true);
  return { seen: [...found.values()].sort(byRun), wrong: [...wrong] };
}

/**
 * Which part of the pixels each fading layer owns (fade.ts). One after the other, so that in a change from A to B every pixel has
 * one of them, and the bare background never shines through.
 */
export function shares(list: readonly number[]): { from: number; to: number }[] {
  let at = 0;
  return list.map(w => { const to = Math.min(1, at + w), from = Math.max(0, to - w); at = to; return { from, to }; });
}
