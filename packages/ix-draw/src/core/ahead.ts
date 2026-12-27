// What is wired but switched off is made ready for the graphics card while nothing else is to do: models read, pictures sent, shaders made. So the moment in which it
// is switched on costs no more than any other. All of it in small steps, one for each image, and it is given back only when the card gets full.
import { isRef, THREE_CODE, type Value } from '@artlux/ix-contracts';
import type { Key, Maker } from '../api.ts';

export interface Node { key: Key; maker: Maker | null; input: Record<string, Value>; made: boolean }
/** Never run for somebody who does not see it: the code of an author may do anything. */
const CODE = new Set([THREE_CODE, 'artlux/layer@1']);
export const isOff = (e: Node): boolean => e.input.Enabled === false && !e.maker?.offToo;
export const isCode = (e: Node): boolean => !!e.maker && CODE.has(e.maker.use);
function refs(v: Value | undefined, to: Key[], deep = 0): void {
  if (Array.isArray(v)) { if (deep < 8 && typeof v[0] === 'object') for (const x of v) refs(x, to, deep + 1); } else if (isRef(v)) to.push(`${v.run}/${v.node}`);
}
export const below = <E extends Node>(all: ReadonlyMap<Key, E>, e: E): E[] => { const l: Key[] = []; for (const k in e.input) refs(e.input[k], l); return l.flatMap(k => all.get(k) ?? []); };
/** The first things on each way down from here that are switched off. */
export function hiddenIn<E extends Node>(all: ReadonlyMap<Key, E>, root: E): E[] {
  const out: E[] = [], been = new Set<E>([root]), todo = below(all, root);
  while (todo.length) { const e = todo.pop()!; if (been.has(e) || !e.maker || e.maker.draw || isCode(e)) continue; been.add(e); if (isOff(e)) out.push(e); else todo.push(...below(all, e)); }
  return out.reverse();
}
/** This one and all it needs, those first that need nothing. `whole`: also what is switched off. */
export function madeOf<E extends Node>(all: ReadonlyMap<Key, E>, top: E, whole: boolean): E[] {
  const out: E[] = [], been = new Set<E>(), walk: { e: E; to: E[]; i: number }[] = [], enter = (e: E) => { been.add(e); walk.push({ e, to: below(all, e), i: 0 }); };
  enter(top);
  while (walk.length) { const x = walk.at(-1)!, d = x.to[x.i++]; if (!d) { out.push(x.e); walk.pop(); } else if (!been.has(d) && d.maker && !d.maker.draw && !isCode(d) && (whole || !isOff(d))) enter(d); }
  return out;
}
