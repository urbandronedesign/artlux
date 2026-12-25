// What a case is written with: `n(use, inputs)` is a node with the defaults of the contract, `wire(n)` its name on a wire.
import { DRAW, type Drawn, type Picture, type Ref, type Value } from '@artlux/ix-contracts';
import type { View } from '../../src/index.ts';

let next = 1;
export type Node = Drawn & { /** Those it needs. */ with: Node[] };
/** `use` without `artlux/` and `@1`. An input may be another node, or a list of them: it is wired. */
export function n(use: string, more: Record<string, Value | Node | Node[]> = {}, id = `n${next++}`): Node {
  const full = `artlux/${use}@1`, d = DRAW[full], input: Record<string, Value> = {}, set: Record<string, Value> = {}, needs: Node[] = [];
  for (const p of d?.in ?? []) input[p.name] = structuredClone(p.value) as Value;
  for (const p of d?.set ?? []) set[p.name] = structuredClone(p.value) as Value;
  const isNode = (v: unknown): v is Node => typeof v === 'object' && v !== null && 'use' in v;
  for (const [k, v] of Object.entries(more)) {
    if (isNode(v)) { needs.push(v); input[k] = d?.in.find(p => p.name === k)?.many ? [wire(v)] : wire(v); }
    else if (Array.isArray(v) && isNode(v[0])) { needs.push(...v as Node[]); input[k] = (v as Node[]).map(wire); }
    else (k in set ? set : input)[k] = v as Value;
  }
  return { run: 0, node: id, use: full, in: input, set, since: 0, with: needs };
}
export const wire = (x: Node): Ref | Picture => { const o = DRAW[x.use]?.out[0]; return !o || o.kind === 'picture' ? { kind: 'scene', run: x.run, node: x.node, width: Number(x.set.Width) || 0, height: Number(x.set.Height) || 0 } : { kind: 'ref', of: o.kind as Ref['of'], run: x.run, node: x.node }; };
export const key = (x: Drawn) => `${x.run}/${x.node}`;
/** All nodes below this one, each once. */
export const tree = (x: Node, out = new Map<string, Node>()): Drawn[] => { if (!out.has(key(x))) { out.set(key(x), x); for (const w of x.with) tree(w, out); } return [...out.values()].map(({ with: _, ...d }) => d); };
export const range = (count: number, from: number, to: number) => Array.from({ length: count }, (_, i) => from + (to - from) * (count > 1 ? i / (count - 1) : 0));
export const rgb = (hex: string) => ({ r: parseInt(hex.slice(1, 3), 16) / 255, g: parseInt(hex.slice(3, 5), 16) / 255, b: parseInt(hex.slice(5, 7), 16) / 255 });
/** Files of the project, made by the tests. */
export const files: Record<string, Uint8Array> = {};
/** A picture for the contact sheet. `t`: the moment, in ms. */
export interface Case { name: string; of: Node; t?: number; /** Images before this one, 16 ms each. */ before?: number; /** As the author looks at it. */ view?: View; /** Alone, as for the pointer on a wire. */ look?: true }
