// The first things one can put in an empty piece with a click. Each is whole: it does something at once, on the simulated table.
import { FORMAT } from '@artlux/ix-contracts';
import type { Edit, GraphNode, PinRef } from '@artlux/ix-contracts';

export interface Begin { name: string; edits: Edit[] }
const add = (id: string, use: string, x: number, y: number, more: Partial<GraphNode> = {}): Edit => ({ do: 'addNode', graph: 'root', id, node: { use, at: [x, y], ...more } });
const wire = (from: PinRef, to: PinRef): Edit => ({ do: 'connect', graph: 'root', from, to });
const film = (x: number): Edit[] => [add('film', 'artlux/video-file@1', x, 144), add('timeline', 'artlux/timeline@1', x + 216, 96), add('wall', 'artlux/screen@1', x + 432, 96, { name: 'Wall', set: { Output: 'wall' } }), wire(['film', 'Film'], ['timeline', 'Film 1']), wire(['timeline', 'Picture'], ['wall', 'Picture'])];
const puck: Edit[] = [
  { do: 'addPart', as: 'puck', part: { format: FORMAT, id: 'start', name: 'StartPuck', inputs: [], outputs: [{ name: 'Start', kind: 'event' }, { name: 'Puck UI', kind: 'picture' }], graph: {
    nodes: { in: { use: 'in', at: [0, 0] }, start: { use: 'artlux/button@1', at: [0, 104], name: 'Start', set: { 'On Page': 'Menu' } }, page: { use: 'artlux/puck-page@1', at: [216, 104], in: { Page: { value: 'Menu' } } }, out: { use: 'out', at: [432, 48] } },
    wires: [{ from: ['start', 'Pressed'], to: ['out', 'Start'] }, { from: ['page', 'Puck UI'], to: ['out', 'Puck UI'] }] } } },
  add('puck', 'puck:start', 0, 0), add('table', 'artlux/table@1', 432, 0, { set: { Output: 'table' } }), wire(['puck', 'Puck UI'], ['table', 'Puck UI'])];

export const STARTS: Begin[] = [
  { name: 'A film on the wall', edits: film(0) },
  { name: 'A puck with a button', edits: puck },
  { name: 'A button that starts a film', edits: [...puck, ...film(0), wire(['puck', 'Start'], ['timeline', 'Start'])] },
];

