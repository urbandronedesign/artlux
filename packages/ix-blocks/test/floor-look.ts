// People for tests and pictures: made up, in metres on a floor of 6.4 x 3.6, and the project that has the node People beside a block.
import type { PeopleFacts, Project, Value } from '@artlux/ix-contracts';
import { alone, blockOf, change, connect } from './stage.ts';
import { n } from '../src/make.ts';

export const floor = (at: [x: number, y: number, id?: number][], heard = true): PeopleFacts => ({ Floor: { width: 6.4, height: 3.6, heard, people: at.map(([x, y, id], i) => ({ id: id ?? i + 1, x, y, speed: 0, direction: 0 })) } });
/** `count` people at the step `k` of their walk, each on a loop of their own. */
export const feet = (count: number, k: number): PeopleFacts => floor(Array.from({ length: count }, (_, i): [number, number, number] => { const a = k * 0.04 + i * 2.1; return [Math.sin(a + i) * (1.2 + (i % 4) * 0.5), Math.cos(a * 0.8 + i * 1.7) * 1.4, i + 1]; }));
/** The block with the node People wired to the inputs of these names. */
export function room(id: string, pins: string[], values: Record<string, Value> = {}, tall = false): Project {
  const b = blockOf(id), seen = b.patches.blocks[b.card.main.id]!.outputs.some(o => o.name === 'Picture');
  return change(alone(id, values, tall), [...(seen ? [connect('it.Picture', 'wall.Picture')] : []), { do: 'addNode', graph: 'root', id: 'people', node: { ...n('people'), at: [-400, 0] } }, ...pins.map(k => connect(`people.${k}`, `it.${k}`))]);
}
