// People for tests and pictures: made up, in metres on a floor of 6.4 x 3.6, and the project that has the node People beside a block.
import type { PeopleFacts, Project, Value } from '@artlux/ix-contracts';
import { alone, blockOf, change, connect } from './stage.ts';
import { n, rgb } from '../src/make.ts';

export const floor = (at: [x: number, y: number, id?: number][], heard = true): PeopleFacts => ({ Floor: { width: 6.4, height: 3.6, heard, people: at.map(([x, y, id], i) => ({ id: id ?? i + 1, x, y, speed: 0, direction: 0 })) } });
/** `count` people at the step `k` of their walk, each on a loop of their own. */
export const feet = (count: number, k: number): PeopleFacts => floor(Array.from({ length: count }, (_, i): [number, number, number] => { const a = k * 0.04 + i * 2.1; return [Math.sin(a + i) * (1.2 + (i % 4) * 0.5), Math.cos(a * 0.8 + i * 1.7) * 1.4, i + 1]; }));
/** The block with the node People wired to the inputs of these names. */
export function room(id: string, pins: string[], values: Record<string, Value> = {}, tall = false): Project {
  const b = blockOf(id), seen = b.patches.blocks[b.card.main.id]!.outputs.some(o => o.name === 'Picture') && id !== 'somebody-at-door';
  return change(alone(id, values, tall), [...(seen ? [connect('it.Picture', 'wall.Picture')] : []), { do: 'addNode', graph: 'root', id: 'people', node: { ...n('people'), at: [-400, 0] } }, ...pins.map(k => connect(`people.${k}`, `it.${k}`))]);
}
/** Somebody at the Door shows nothing: here its values are drawn, the place and the people, for the picture of the library. */
export function door(tall = false): Project {
  let p = room('somebody-at-door', ['Points', 'Ids'], { At: { x: 0, y: 0 } }, tall);
  p = change(p, [
    { do: 'addNode', graph: 'root', id: 'edge', node: { ...n('stroke', { Width: 14, Colour: rgb('ffb15c') }), at: [-200, 500] } }, { do: 'addNode', graph: 'root', id: 'place', node: { ...n('circle', { Radius: 250 }), at: [0, 500] } },
    { do: 'addNode', graph: 'root', id: 'dots', node: { ...n('circle', { Radius: 46 }), at: [0, 700] } }, { do: 'addNode', graph: 'root', id: 'word', node: { ...n('text-2d', { At: { x: 0, y: -360 }, Size: 80 }), at: [0, 900] } },
    { do: 'addNode', graph: 'root', id: 'says', node: { ...n('choose', { 'Input 1': 'Nobody at the door', 'Input 2': 'Somebody is here' }, { set: { Kind: 'Text' } }), at: [-200, 900] } },
    { do: 'addNode', graph: 'root', id: 'sheet', node: { ...n('renderer-2d', { Transparent: false, Background: rgb('0c111b') }, { set: { Size: 'As the screen' } }), at: [300, 700] } },
    connect('edge.Paint', 'place.Paint'), connect('it.Inside', 'says.Which'), connect('says.Output', 'word.Text'), connect('people.Points', 'dots.At'), connect('place.Layer', 'sheet.Layers'), connect('dots.Layer', 'sheet.Layers'), connect('word.Layer', 'sheet.Layers'), connect('sheet.Picture', 'wall.Picture')]);
  if (p.root.wires.every(w => w.to[0] !== 'wall')) throw new Error('nothing on the wall');
  return p;
}
