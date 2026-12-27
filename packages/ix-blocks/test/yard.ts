// A yard with three things, seen by a camera that goes round: the scene on which the blocks of scene.ts are tried.
import { checkProject } from '@artlux/ix-project';
import { libraryPins } from '@artlux/ix-contracts';
import type { Edit, Id, Project, Value } from '@artlux/ix-contracts';
import { n, rgb } from '../src/make.ts';
import { change, connect, empty, give, place } from './stage.ts';

export const YARD = 'Lantern\nBench\nWell';
/** The wall shows the scene with what the block draws over it. `more`: wires, and nodes by their name. */
export function yard(id: Id, values: Record<string, Value>, nodes: Record<string, ReturnType<typeof n>>, wires: string[], turns = 0.02): Project {
  const all: Record<string, ReturnType<typeof n>> = {
    swing: n('lfo', { Speed: 0.1 }, { name: 'Swing' }), round: n('lfo', { Speed: turns }, { name: 'Round' }), way: n('map-range', { 'Out Min': -500, 'Out Max': 500 }, { name: 'Way' }),
    lantern: n('transform-3d', { 'Translate X': -420, 'Translate Y': 260, 'Translate Z': 60 }), bench: n('transform-3d', { 'Translate Y': 60, 'Translate Z': 260 }), well: n('transform-3d', { 'Translate X': 460, 'Translate Y': 90, 'Translate Z': -240 }), below: n('transform-3d', { 'Translate Y': -20 }),
    glow: n('pbr-material', { Colour: rgb('ffd27a'), Glow: rgb('ffb03a'), 'Glow Amount': 1 }), wood: n('pbr-material', { Colour: rgb('8a5a34') }), stone: n('pbr-material', { Colour: rgb('9a9a92') }), grass: n('pbr-material', { Colour: rgb('4c6a3c') }),
    ball: n('sphere', { Radius: 70 }), seat: n('box', { 'Size X': 320, 'Size Y': 90, 'Size Z': 110 }), rim: n('cylinder', { Radius: 120, Top: 120, Height: 180 }), floor: n('cylinder', { Radius: 1100, Top: 1100, Height: 40 }),
    camera: n('orbit-camera', { Pitch: 0.06, Distance: 1700, 'Target Y': 120 }), sun: n('directional-light', { Intensity: 2.4 }), sky: n('ambient-light', { Intensity: 0.8 }),
    space: n('renderer-3d', { Background: rgb('b9cfe0') }, { set: { Size: 'As the screen' } }), picture: n('draw-picture', { Height: 1000 }), sheet: n('renderer-2d', {}, { set: { Size: 'As the screen' } }), ...nodes };
  let k = 0; const p = place(empty(), id, 'it', [0, 3000]);
  return give(change(p, [...Object.entries(all).map(([id, node]): Edit => ({ do: 'addNode', graph: 'root', id, node: { ...node, at: [-1200 + 200 * (k % 6), 170 * Math.floor(k++ / 6)] } })),
    ...['swing.Wave > way.Input', 'way.Output > bench.Translate X', 'round.Phase > camera.Yaw', 'glow.Material > ball.Material', 'wood.Material > seat.Material', 'stone.Material > rim.Material', 'grass.Material > floor.Material', 'lantern.Transform > ball.Transform', 'bench.Transform > seat.Transform', 'well.Transform > rim.Transform', 'below.Transform > floor.Transform',
      'floor.Entity > space.Scene', 'ball.Entity > space.Scene', 'seat.Entity > space.Scene', 'rim.Entity > space.Scene', 'camera.Camera > space.Camera', 'space.Picture > picture.Picture', 'picture.Layer > sheet.Layers', 'sheet.Picture > wall.Picture', ...wires].map(w => { const [a, b] = w.split(' > '); return connect(a!, b!); })]), 'it', values);
}
const PLACES: Record<string, ReturnType<typeof n>> = { places: n('cons', {}, { name: 'All places' }) };
export const pointed = (values: Record<string, Value> = {}): Project => yard('point-at', { Names: YARD, Thing: 'Lantern', 'Puck At': { x: -500, y: 260 }, ...values }, PLACES,
  ['lantern.Transform > places.Input', 'bench.Transform > places.Input', 'well.Transform > places.Input', 'places.List > it.Places', 'camera.Camera > it.Camera', 'it.Layer > sheet.Layers', 'sun.Entity > space.Scene', 'sky.Entity > space.Scene']);
/** A lamp in the yard burns at night, and the sun goes round it. */
export const sunny = (values: Record<string, Value> = {}): Project => change(yard('day-and-night', values, { lit: n('map-range', { 'Out Min': 0, 'Out Max': 1.6 }, { name: 'Lamp at night' }) }, ['it.Lights > space.Scene', 'it.Night > lit.Input', 'lit.Output > glow.Glow Amount'], 0), [{ do: 'disconnect', graph: 'root', from: ['round', 'Phase'], to: ['camera', 'Yaw'] } as Edit, connect('it.Sky', 'space.Background')]);
/** From the yard to the well, to a stone on it, to a grain on the stone. */
export const SCALES = { widths: [2600, 500, 40, 2], x: [0, 460, 540, 546], y: [100, 90, 184, 190.6], z: [0, -240, -190, -186] };
export const scaled = (values: Record<string, Value> = {}): Project => { const { widths, x, y, z } = SCALES, list = (l: number[]) => l as unknown as Value; const p = yard('way-through-scales', { Words: 'Yard\nWell\nStone\nGrain', Widths: list(widths), Pitch: 0.1, ...values }, {
  stops: n('transform-3d', { 'Translate X': list(x), 'Translate Y': list(y), 'Translate Z': list(z) }, { name: 'Stops' }), on: n('transform-3d', { 'Translate X': 540, 'Translate Y': 184, 'Translate Z': -190 }), pebble: n('sphere', { Radius: 8 }), at: n('transform-3d', { 'Translate X': 546, 'Translate Y': 190.6, 'Translate Z': -186 }), grain: n('box', { 'Size X': 0.5, 'Size Y': 0.5, 'Size Z': 0.5 }), says: n('text-2d', { Size: 60, At: { x: 0, y: -420 } }) },
  ['stops.Transform > it.Places', 'on.Transform > pebble.Transform', 'at.Transform > grain.Transform', 'glow.Material > grain.Material', 'pebble.Entity > space.Scene', 'grain.Entity > space.Scene', 'sun.Entity > space.Scene', 'sky.Entity > space.Scene', 'it.Word > says.Text', 'says.Layer > sheet.Layers'], 0);
  return change(p, [{ do: 'disconnect', graph: 'root', from: ['camera', 'Camera'], to: ['space', 'Camera'] } as Edit, connect('it.Camera', 'space.Camera')]); };
export const faults = (p: Project): string[] => checkProject(p, libraryPins).map(x => x.text);
