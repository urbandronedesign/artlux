// The patches of the lands without an edge: Land, Erode, Biomes, World, WorldPoint, and one flight over a living landscape.
import type { HelpPatch, Value } from '@artlux/ix-contracts';
import { of, patch } from './make.ts';
import type { Bare, Idea } from './make.ts';
import { clock, r3, to, wave, with_ } from './draw.ts';

const h = (word: string, idea: Omit<Idea, 'use' | 'show'>): HelpPatch => patch({ use: of(word), show: 'outputs', ...idea });
const land = (Kind: string, more: Record<string, Value> = {}): Bare => with_('land', { Kind, ...more }), world = (): Bare => with_('world', {});
export const WORLD_HELP: HelpPatch[] = [
  h('land', { title: 'Land: mountains without an edge', tryThis: 'Watch the mountains grow. Then click Land and set Kind to Canyon, or write another number in Seed.',
    notes: ['A Land is only a form. A World makes it visible, and a Renderer makes the picture.', 'Height can change all the time. Seed and Kind give another land: it takes a moment.'],
    columns: [{ wave: wave(0.08) }, { high: to('High', 0.2, 1.3) }, { land: land('Mountains') }, { world: world() }, { renderer: r3() }], wires: 'wave.Wave > high.Input; high.Output > land.Height; land.Land > world.Land; world.Entity > renderer.Scene' }),
  h('erode', { title: 'Erode: what the rain does to a land', tryThis: 'Watch the valleys cut into the hills. Then click Erode and set Valleys to 0.4: they are wider.',
    notes: ['Strength 0 is a land on which it never rained. 1 is as in nature.', 'It stands between Land and World. Both can stay as they are.'],
    columns: [{ wave: wave(0.1) }, { rain: to('Rain', 0, 2), land: land('Mountains', { Seed: 2 }) }, { erode: with_('erode', {}) }, { world: world() }, { renderer: r3() }], wires: 'wave.Wave > rain.Input; rain.Output > erode.Strength; land.Land > erode.Land; erode.Land > world.Land; world.Entity > renderer.Scene' }),
  h('biomes', { title: 'Biomes: winter comes and goes', tryThis: 'Watch the snow come down. Then click Biomes and set Trees to 0.9: the woods climb up.',
    notes: ['0.5 is always as this land has it by itself. So you change only what you want.', 'Wire the Angle of a puck to Snow Line: then a visitor turns the seasons.'],
    columns: [{ wave: wave(0.08) }, { line: to('Line', 0.1, 0.7), land: land('Mountains') }, { biomes: with_('biomes', {}) }, { world: world() }, { renderer: r3() }], wires: 'wave.Wave > line.Input; line.Output > biomes.Snow Line; land.Land > biomes.Land; biomes.Land > world.Land; world.Entity > renderer.Scene' }),
  h('world', { title: 'World: a land with sun and sky', tryThis: 'Watch the shadows go over the dunes. Then click World and set Haze to 0.9: the far land fades.',
    notes: ['World brings its own sky. The sky follows the DirectionalLight: a low sun is red.', 'The land has no end. A Camera can fly over it as far as you want.'],
    columns: [{ wave: wave(0.06) }, { side: to('Side', -900, 900), land: land('Dunes') }, { sun: with_('directional-light', { Y: 220, Z: -500 }), world: world() }, { renderer: r3() }], wires: 'wave.Wave > side.Input; side.Output > sun.X; land.Land > world.Land; world.Entity > renderer.Scene; sun.Entity > renderer.Scene' }),
  h('world-point', { title: 'WorldPoint: houses that stand on a land', tryThis: 'Watch the land rise: the houses go with it. Then click WorldPoint and set Lean to 1.',
    notes: ['X and Z are lists of places. WorldPoint finds how high the ground is at each one.', 'With Above and its output Height a Camera walks over the land.'],
    columns: [{ x: with_('random-spread', { Width: 700, Seed: 1, Count: 14 }, 'Across'), z: with_('random-spread', { Centre: 200, Width: 700, Seed: 2, Count: 14 }, 'Deep'), wave: wave(0.1) }, { land: land('Hills') }, { place: with_('world-point', {}), world: world() }, { house: with_('box', { 'Size X': 50, 'Size Y': 70, 'Size Z': 40 }, 'House') }, { renderer: r3() }],
    wires: 'x.Values > place.X; z.Values > place.Z; wave.Wave > land.Height; land.Land > place.Land; land.Land > world.Land; place.Transform > house.Transform; house.Entity > renderer.Scene; world.Entity > renderer.Scene' }),
];
export const WORLD_HOW: Record<string, HelpPatch> = {
  landscape: { ...h('world', { title: 'Living landscape: a flight over islands', tryThis: 'Watch the flight. Then click Land and set Kind to Mountains, or click Fly and set Speed to -300.',
    notes: ['Fly counts how far we are. WorldPoint tells how high the ground is there, and 380 more.', 'The Damper makes a soft way of it. The OrbitCamera looks at that place, from a little behind.', 'A Sea in the same scene fills the land with water up to its Level.'],
    columns: [{ seconds: clock(), fly: with_('stopwatch', { Speed: -90 }, 'Fly') }, { land: land('Islands', { Seed: 2 }) }, { ground: with_('world-point', { Above: 380 }) }, { soft: with_('damper', { Time: 1.5 }) }, { camera: with_('orbit-camera', { Pitch: 0.03, Distance: 700 }), world: world(), sea: with_('sea-3d', { 'Wave Height': 4, Scale: 120, Clear: 40 }) }, { renderer: r3() }],
    wires: 'fly.Time > ground.Z; land.Land > ground.Land; land.Land > world.Land; ground.Height > soft.Input; soft.Output > camera.Target Y; fly.Time > camera.Target Z; seconds.Time > sea.Time; world.Entity > renderer.Scene; sea.Entity > renderer.Scene; camera.Camera > renderer.Camera' }),
    words: 'landscape, flight, fly over, terrain, islands, nature, scenery, open world, drone, world' },
};
