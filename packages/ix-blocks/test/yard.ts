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
/** Who has to do with whom in the yard: a table, streams, the light on the partners, and a finger. */
export const DEALS = 'Well | gives water to | Bench | sure\nWell | gives water to | Lantern | maybe\nLantern | shines on | Bench';
export const linked = (Who = 'Well', Action = 'gives water to', values: Record<string, Value> = {}): Project => {
  let p = yard('streams-between-names', { Names: YARD, ...values }, { ...PLACES, deals: n('relations', { Table: DEALS, Who, Action }, { set: { 'Not Now': 'Keep the place' } }), eye: n('camera', { X: 0, Y: 260, Z: 1700, 'Target Y': 120 }) },
    ['lantern.Transform > places.Input', 'bench.Transform > places.Input', 'well.Transform > places.Input', 'places.List > it.Places', 'deals.From > it.From', 'deals.To > it.To', 'deals.Now > it.Now', 'deals.Class > it.Class', 'sun.Entity > space.Scene', 'sky.Entity > space.Scene'], 0);
  p = place(place(p, 'light-on-partners', 'lit', [300, 3000]), 'tap-a-thing', 'tap', [600, 3000]);
  p = change(p, [{ do: 'disconnect', graph: 'root', from: ['camera', 'Camera'], to: ['space', 'Camera'] } as Edit, ...['eye.Camera > space.Camera', 'eye.Camera > lit.Camera', 'eye.Camera > tap.Camera', 'places.List > lit.Places', 'places.List > tap.Places', 'deals.Partners > lit.Partners', 'deals.Now > lit.Now', 'it.Entity > lit.Light', 'lit.Layer > sheet.Layers'].map(w => { const [a, b] = w.split(' > '); return connect(a!, b!); })]);
  return give(give(p, 'lit', { Names: YARD, Thing: Who }), 'tap', { Names: YARD });
};
/** A sentence under each thing of the yard, the puck beside them. */
export const told = (values: Record<string, Value> = {}): Project => { const p = yard('words-make-room', { Text: ['The lantern shines at night', 'The bench was made by the smith of the village', 'Well'] as unknown as Value, Radius: 60, 'Keep Clear': [{ x: 100, y: 160 }] as unknown as Value, 'Clear Radius': 150, ...values }, { ...PLACES, seen: n('world-to-screen') },
  ['lantern.Transform > places.Input', 'bench.Transform > places.Input', 'well.Transform > places.Input', 'places.List > seen.Points', 'camera.Camera > seen.Camera', 'seen.At > it.At', 'it.Layer > sheet.Layers', 'sun.Entity > space.Scene', 'sky.Entity > space.Scene'], 0); return p; };
/** The camera goes aside while a puck, drawn as a disc, stands on the thing one looks at. */
export const roomy = (puck: { x: number; y: number }, values: Record<string, Value> = {}): Project => change(yard('room-for-the-puck', { Radius: 70, ...values }, {
  eye: n('camera', { X: 0, Y: 260, Z: 1700, 'Target Y': 120 }), seen: n('world-to-screen'), one: n('get-slice', {}, { set: { Kind: 'Point' } }), puck: n('io-box', {}, { name: 'Puck', set: { Kind: 'Point', Point: puck as unknown as Value } }), last: n('framedelay', {}, { name: 'One image later' }), disc: n('circle', { Radius: 150 }) },
  ['lantern.Transform > seen.Points', 'eye.Camera > seen.Camera', 'seen.At > one.List', 'one.Value > it.At', 'puck.Output > it.Puck At', 'puck.Output > disc.At', 'it.Shift X > last.Input', 'last.Output > eye.Shift X', 'disc.Layer > sheet.Layers', 'sun.Entity > space.Scene', 'sky.Entity > space.Scene'], 0),
  [{ do: 'disconnect', graph: 'root', from: ['camera', 'Camera'], to: ['space', 'Camera'] } as Edit, connect('eye.Camera', 'space.Camera')]);
/** Birds over the yard, and a bench that stands there twice: what one may touch. */
export const shoals = (): Project => give(change(linked(), [...Object.entries({ birds: n('flock', { Count: 30, 'Size X': 500, 'Size Y': 160, 'Size Z': 200 }), bees: n('flock', { Count: 12 }), swarm: n('cons', {}, { name: 'Shoals' }), bird: n('sphere', { Radius: 9 }), many: n('copy-to-points') }).map(([id, node], k): Edit => ({ do: 'addNode', graph: 'root', id, node: { ...node, at: [2400, k * 300] } })),
  ...['birds.Points > swarm.Input', 'bees.Points > swarm.Input', 'swarm.List > tap.Shoals', 'birds.Points > many.Points', 'bird.Entity > many.Entities', 'many.Entity > space.Scene'].map(w => { const [a, b] = w.split(' > '); return connect(a!, b!); })]), 'tap', { Names: 'Lantern\nBench\nBench', 'Shoal Names': 'Birds\nBees', Size: [60, 60, 700] as unknown as Value, Least: 40 });
export const faults = (p: Project): string[] => checkProject(p, libraryPins).map(x => x.text);
