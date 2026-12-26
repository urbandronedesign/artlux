// Which pictures on the *Background* of the table lie flat under everything. A layer of the 3D scene may be wired there as well, and stands in the scene instead. Pure.
import type { Picture } from '@artlux/ix-contracts';

/** `drawn`: a node of the patch that makes a picture. One flat part is enough: in a mix with a layer the flat one is what can be seen there. */
export function flatIn(p: Picture | null | undefined, drawn: (key: string) => boolean, deep = 0): boolean {
  if (!p || deep > 32) return false;
  if (p.kind === 'mix') return flatIn(p.a, drawn, deep + 1) || flatIn(p.b, drawn, deep + 1);
  if (p.kind === 'placed') return flatIn(p.picture, drawn, deep + 1);
  if (p.kind === 'stack') return p.layers.some(l => flatIn(l.picture, drawn, deep + 1));
  return p.kind === 'scene' ? drawn(`${p.run}/${p.node}`) : p.kind !== 'page';
}
