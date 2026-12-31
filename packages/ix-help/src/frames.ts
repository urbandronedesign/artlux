// ForEach and Repeat: what runs many times. The inside is drawn like any patch, without its two edges, which stand around it.
import { PART_FORMAT, REGION_PAD } from '@artlux/ix-contracts';
import type { HelpPatch, Id, Part, Pin, RegionKind } from '@artlux/ix-contracts';
import { graph, is, node, patch, screen, table, WARM } from './make.ts';
import type { Drawing } from './make.ts';
import { r2, r3, to, wave, with_ } from './draw.ts';

/** Wires of the left edge begin at `in`, those of the right one end at `out`. */
export function frame(id: Id, name: string, kind: RegionKind, inputs: Pin[], outputs: Pin[], d: Drawing): Part {
  const g = graph(d, {}, { in: inputs, out: outputs }, true), l = Object.values(g.nodes); for (const n of l) n.at = [n.at[0] + REGION_PAD, n.at[1] + REGION_PAD];
  const w = Math.max(...l.map(n => n.at[0])) + 168 + REGION_PAD;
  return { format: PART_FORMAT, id, name, inputs, outputs, region: { kind, size: [w, 192] }, graph: { ...g, nodes: { in: { use: 'in', at: [0, 0] }, ...g.nodes, out: { use: 'out', at: [w, 0] } } } };
}
const split = (name: string, value = 0): Pin => ({ name, kind: 'number', value, edge: 'split' });

export const FRAME_HELP: Record<string, HelpPatch> = {
  foreach: patch({ use: 'foreach', title: 'ForEach: twenty fish, each on its own', show: 'outputs', tryThis: 'Watch: each fish swims to its goal, and each has its own speed. Click Goals and set Width to 600: they stay closer.',
    notes: ['All inside the frame runs once for each thing in a list. Twenty goals make twenty fish.', 'Each run has its own memory. So each Damper is on its own way.', 'Index is the number of the run. Here it makes the first fish quick and the last one slow.'],
    blocks: [frame('fish', 'Fish', 'each', [split('Goal'), split('Lane')], [{ name: 'Body', kind: 'layer' }], {
      columns: [{ slow: with_('map-range', { 'In Max': 19, 'Out Min': 0.2, 'Out Max': 1.6 }, 'Slow') }, { soft: node('damper', undefined, { name: 'Soft' }) }, { place: node('transform-2d') }, { body: with_('circle', { Radius: 18 }) }],
      wires: 'in.Index > slow.Input; slow.Output > soft.Time; in.Goal > soft.Input; soft.Output > place.Translate X; in.Lane > place.Translate Y; place.Transform > body.Transform; body.Layer > out.Body' })],
    columns: [{ beat: node('lfo', { Shape: 'Square' }, { name: 'Beat', in: { Speed: { value: 0.2 } } }) }, { goals: with_('random-spread', { Width: 1600, Count: 20 }, 'Goals'), lanes: with_('linear-spread', { Width: 860, Count: 20 }, 'Lanes') }, { fish: { use: 'block:fish' } }, { renderer: r2() }],
    wires: 'beat.Wave > goals.Seed; goals.Values > fish.Goal; lanes.Values > fish.Lane; fish.Body > renderer.Layers' }),
  repeat: patch({ use: 'repeat', title: 'Repeat: each part stands on the last', show: 'outputs', tryThis: 'Watch the tail curl. Then click Tail and set Count to 20: it gets longer.',
    notes: ['All inside the frame runs so many times, one round after the other.', 'Place goes from round to round. Each round begins where the one before has ended.', 'A small turn in each round makes a large curl at the end.'],
    blocks: [frame('tail', 'Tail', 'repeat', [{ name: 'Place', kind: 'transform', edge: 'carry' }, { name: 'Bend', kind: 'number', value: 0 }], [{ name: 'Place', kind: 'transform', edge: 'carry' }, { name: 'Parts', kind: 'entity' }], {
      columns: [{ next: with_('transform-3d', { 'Translate Y': 58 }, 'Next') }, { bar: with_('box', { 'Size X': 40, 'Size Y': 50, 'Size Z': 40, Round: 12 }) }],
      wires: 'in.Place > next.Transform In; in.Bend > next.Rotate Z; next.Transform > bar.Transform; next.Transform > out.Place; bar.Entity > out.Parts' })],
    columns: [{ wave: wave(0.2) }, { bend: to('Bend', -22, 22) }, { tail: { use: 'block:tail', in: { Count: { value: 12 } } } }, { camera: with_('orbit-camera', { Pitch: 0.03, Distance: 1300, 'Target Y': 350 }) }, { renderer: r3() }],
    wires: 'wave.Wave > bend.Input; bend.Output > tail.Bend; tail.Parts > renderer.Scene; camera.Camera > renderer.Camera' }),
  'how:touch-each': { words: 'touch each, tap each, many buttons, a button for each, own button, copies to touch, memory game', ...patch({ use: 'foreach', title: 'Touch each: five boxes, five lights', show: 'table', tryThis: 'Tap one of the boxes: only this one gets a light around it. Tap it again: the light goes out.',
    notes: ['One box, one Touchable and one Counter stand in the frame. The list makes five of each.', 'A tap reaches only the run it belongs to. Each Counter remembers its own taps.'],
    blocks: [frame('tiles', 'Tiles', 'each', [split('X')], [{ name: 'Tile', kind: 'entity' }, { name: 'Light', kind: 'entity' }], {
      columns: [{ place: with_('transform-2d', { 'Translate Y': 220 }) }, { box: with_('box', { 'Size X': 150, 'Size Y': 60, 'Size Z': 150, Round: 16 }) }, { touch: node('touch-3d') }, { taps: node('counter', { Mode: 'Wrap' }, { name: 'Taps', ...is({ Max: 1 }) }), warm: with_('colour-material', { Colour: WARM }, 'Warm') }, { light: with_('box', { 'Size X': 210, 'Size Y': 10, 'Size Z': 210, Round: 5 }, 'Light') }],
      wires: 'in.X > place.Translate X; place.Transform > box.Transform; box.Entity > touch.Entities; touch.Tapped > taps.Up; taps.At Max > light.Enabled; place.Transform > light.Transform; warm.Material > light.Material; touch.Entity > out.Tile; light.Entity > out.Light' })],
    columns: [{ row: with_('linear-spread', { Centre: 830, Width: 1300, Count: 5 }, 'Row') }, { tiles: { use: 'block:tiles' } }, { table: table() }],
    wires: 'row.Values > tiles.X; tiles.Tile > table.3D Scene; tiles.Light > table.3D Scene' }) },
  'how:person-arrow': { words: 'arrow for direction, person direction, pointer, which way somebody walks, one per person, for each person', ...patch({ use: 'foreach', title: 'ForEach: an arrow that shows the way', show: 'people', tryThis: 'Watch the arrows turn softly with each walker. Click Soft inside the frame and set Time to 1.',
    notes: ['Key is Ids of People: each arrow stays with its person, also when others come and go.', 'Inside, a Damper turns softly. Each run has its own, so no arrow takes the memory of another.'],
    blocks: [frame('arrows', 'Arrows', 'each', [{ name: 'At', kind: 'point', edge: 'split' }, split('Way')], [{ name: 'Arrow', kind: 'layer' }], {
      columns: [{ parts: node('point-split'), soft: node('damper', { Kind: 'Angle' }, { name: 'Soft', ...is({ Time: 0.3 }) }) }, { place: node('transform-2d') }, { shape: node('polygon', { Points: [{ x: 0, y: -180 }, { x: 120, y: 140 }, { x: 0, y: 60 }, { x: -120, y: 140 }] }, { name: 'Arrow' }) }],
      wires: 'in.At > parts.Point; in.Way > soft.Input; parts.X > place.Translate X; parts.Y > place.Translate Y; soft.Output > place.Rotation; place.Transform > shape.Transform; shape.Layer > out.Arrow' })],
    columns: [{ people: node('people') }, { arrows: { use: 'block:arrows' } }, { renderer: r2() }, { wall: screen() }],
    wires: 'people.Points > arrows.At; people.Direction > arrows.Way; people.Ids > arrows.Key; arrows.Arrow > renderer.Layers; renderer.Picture > wall.Picture' }) },
};
