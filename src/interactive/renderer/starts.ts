// The first things one can put in an empty piece with a click. Each is whole: it does something at once, in the room that the project has.
import { FORMAT, outputOrder } from '@artlux/ix-contracts';
import type { Edit, GraphNode, Id, PinRef, Project } from '@artlux/ix-contracts';

export interface Begin { name: string; edits: Edit[] }
/** A room has at most one. */
export const tableId = (p: Project): Id | undefined => Object.keys(p.room.outputs).find(id => p.room.outputs[id]!.kind === 'table');
export const hasTable = (p: Project): boolean => tableId(p) !== undefined;
/** The one the film goes to: the wall of the usual room, else the first screen. */
const screenId = (p: Project, first: Id): Id | undefined => (p.room.outputs[first]?.kind === 'screen' ? first : outputOrder(p.room.outputs).find(id => p.room.outputs[id]!.kind === 'screen'));
const add = (id: string, use: string, x: number, y: number, more: Partial<GraphNode> = {}): Edit => ({ do: 'addNode', graph: 'root', id, node: { use, at: [x, y], ...more } });
const wire = (from: PinRef, to: PinRef): Edit => ({ do: 'connect', graph: 'root', from, to });
const shows = (p: Project, output: Id, use: string, id: string, x: number, y: number): Edit => add(id, use, x, y, { name: p.room.outputs[output]!.name, set: { Output: output } });
const film = (p: Project, screen: Id, x: number): Edit[] => [add('film', 'artlux/video-file@1', x, 144), add('timeline', 'artlux/timeline@1', x + 216, 96), shows(p, screen, 'artlux/screen@1', 'wall', x + 432, 96), wire(['film', 'Film'], ['timeline', 'Film 1']), wire(['timeline', 'Picture'], ['wall', 'Picture'])];
const puck = (p: Project, table: Id): Edit[] => [
  { do: 'addPart', as: 'puck', part: { format: FORMAT, id: 'start', name: 'StartPuck', inputs: [], outputs: [{ name: 'Start', kind: 'event' }, { name: 'Puck UI', kind: 'picture' }], graph: {
    nodes: { in: { use: 'in', at: [0, 0] }, start: { use: 'artlux/button@1', at: [0, 104], name: 'Start', set: { 'On Page': 'Menu' } }, page: { use: 'artlux/puck-page@1', at: [216, 104], in: { Page: { value: 'Menu' } } }, out: { use: 'out', at: [432, 48] } },
    wires: [{ from: ['start', 'Pressed'], to: ['out', 'Start'] }, { from: ['page', 'Puck UI'], to: ['out', 'Puck UI'] }] } } },
  add('puck', 'puck:start', 0, 0), shows(p, table, 'artlux/table@1', 'table', 432, 0), wire(['puck', 'Puck UI'], ['table', 'Puck UI'])];
/** A soft wave moves a circle from one side to the other and back. */
const circle = (p: Project, screen: Id): Edit[] => [
  add('lfo', 'artlux/lfo@1', 0, 0), add('across', 'artlux/map-range@1', 216, 0, { in: { 'Out Min': { value: -500 }, 'Out Max': { value: 500 } } }), add('place', 'artlux/transform-2d@1', 432, 0),
  add('circle', 'artlux/circle@1', 648, 0), add('renderer', 'artlux/renderer-2d@1', 864, 0), shows(p, screen, 'artlux/screen@1', 'screen', 1080, 0),
  wire(['lfo', 'Wave'], ['across', 'Input']), wire(['across', 'Output'], ['place', 'Translate X']), wire(['place', 'Transform'], ['circle', 'Transform']), wire(['circle', 'Layer'], ['renderer', 'Layers']), wire(['renderer', 'Picture'], ['screen', 'Picture'])];

/** What fits the room: nobody is offered a piece that needs a table where there is none. */
export function startsFor(p: Project): Begin[] {
  const table = tableId(p), wall = screenId(p, 'wall'), first = screenId(p, 'screen1');
  return [
    ...(wall !== undefined ? [{ name: 'A film on the wall', edits: film(p, wall, 0) }] : []),
    ...(table !== undefined ? [{ name: 'A puck with a button', edits: puck(p, table) }] : []),
    ...(table !== undefined && wall !== undefined ? [{ name: 'A button that starts a film', edits: [...puck(p, table), ...film(p, wall, 0), wire(['puck', 'Start'], ['timeline', 'Start'])] }] : []),
    ...(table === undefined && first !== undefined ? [{ name: 'A circle that moves', edits: circle(p, first) }] : []),
  ];
}
