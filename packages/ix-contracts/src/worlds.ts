// The nodes of a land without an edge (plans/artlux-interactive/sdf.md): their pins, and what the words on them mean for the land (land.ts).
import type { DrawNode } from './draw.ts';
import type { LibraryPins } from './library.ts';
import { LAND, LAND_BIOMES, LAND_KINDS, LAND_VALLEYS, landIn, type LandKind, type LandNow } from './land.ts';
import type { PinSpec } from './nodes.ts';
import type { Colour, Value } from './values.ts';

const pin = (name: string, kind: PinSpec['kind'], about: string, more: Partial<PinSpec> = {}): PinSpec => ({ name, kind, value: null, about, ...more }), n = (name: string, value: number, about: string, more: Partial<PinSpec> = {}): PinSpec => pin(name, 'number', about, { value, ...more });
const share = { min: 0, max: 1 }, late = { optional: true } as const, many = { also: ['list'] } as Partial<PinSpec>, white = { value: { r: 1, g: 1, b: 1 }, ...late };
const land = pin('Land', 'land', 'The land, from a Land or from a node that changes one. Nothing wired: mountains.'), gives = [pin('Land', 'land', 'The land as it is now, for a World, a WorldPoint, or another node that changes it.')];
export const LAND_NODE = 'artlux/land@1', ERODE = 'artlux/erode@1', BIOMES_NODE = 'artlux/biomes@1', WORLD = 'artlux/world@1', WORLD_POINT = 'artlux/world-point@1';

const row = (name: string, tags: string, about: string, ins: PinSpec[], outs: PinSpec[]): DrawNode => ({ name, category: 'SDF', group: 'World', tags: tags.split(', '), about, in: ins, out: outs });
export const WORLD_NODES: Record<string, DrawNode> = {
  [LAND_NODE]: row('Land', 'terrain, landscape, mountain, mountains, hills, island, islands, dunes, desert, canyon, ground, heightfield, procedural, sdf, nature', 'A land without an edge: mountains, hills, islands, dunes or a canyon, with valleys that the rain has cut. A World shows it.', [
    pin('Kind', 'choice', 'What land it is.', { value: 'Mountains', choices: ['Mountains', 'Hills', 'Islands', 'Dunes', 'Canyon'] }),
    n('Seed', 1, 'Another whole number gives another land. The same number always gives the same one, on every PC.'),
    n('Size', 4000, 'How far it is from one mountain to the next. All of the land grows with it.', { min: 100, max: 100_000 }),
    n('Height', 1, 'How high it is. 1 is as high as such a land is in nature, 0 is flat. It can change all the time.', { min: 0, max: 3 }),
  ], gives),
  [ERODE]: row('Erode', 'erosion, rivers, gullies, valleys, weather, terrain, ravines, hydraulic', 'Lets the rain work more or less on a land: gullies that run together into valleys, and sharp ridges between them.', [
    land, n('Strength', 1.5, 'How deep the rain has cut. 0: it never rained. 1: as in nature. It can change all the time.', { min: 0, max: 2 }),
    n('Valleys', LAND_VALLEYS, 'How wide the widest valleys are, as a part of Size. A change counts the land anew.', { min: 0.05, max: 0.5, ...late }),
  ], gives),
  [BIOMES_NODE]: row('Biomes', 'snow line, vegetation, grass, seasons, winter, summer, autumn, terrain texture, ground cover, rock', 'What covers a land: snow, woods, grass and rock. In the middle, at 0.5, all is as this land has it by itself. All of it can change all the time, as seasons do.', [
    land, n('Snow Line', 0.5, 'Snow lies above it. 0: snow everywhere. 1: no snow.', share), n('Trees', 0.5, 'How many trees there are, and how high up they grow. 0: none. Dunes and canyons only have bushes.', share),
    n('Green', 0.5, 'How much of the ground is green. 0: only stone and earth.', share), n('Layers', 0.5, 'How clearly one sees layers in the stone.', { ...share, ...late }),
    pin('Rock', 'colour', 'Dyes the stone. White leaves it as it is.', white), pin('Plants', 'colour', 'Dyes grass and trees: orange for autumn. White leaves them as they are.', white), pin('Sand', 'colour', 'Dyes the sand. White leaves it as it is.', white),
  ], gives),
  [WORLD]: row('World', 'terrain, landscape, nature, outdoor, environment, flight, fly, fly over, planet, horizon, mountains, open world, terrain renderer, sky, sdf', 'Shows a land in a 3D scene, as far as one sees. It brings its own sky and haze, as long as the scene has none. A Sea in the same scene fills it with water.', [
    land, n('Haze', 0.5, 'How soon far mountains fade into the sky. 0: clear air. A Fog in the scene comes before it.', share),
    pin('Sky', 'switch', 'On: a sky that follows the DirectionalLight. A picture in a SkyboxLight comes before it.', { value: true, ...late }), pin('Shadow', 'switch', 'On: it throws a shadow on what stands on it.', { value: true, ...late }),
    pin('Quality', 'choice', 'Best needs about 330 MB of the graphics card for each Renderer. Fast needs a quarter, and is less fine close by.', { value: 'Best', choices: ['Best', 'Fast'], ...late }), pin('Enabled', 'switch', 'Off: it is not there.', { value: true, ...late }),
  ], [pin('Entity', 'entity', 'The land, for the Scene of a Renderer, a Touchable or TouchPlaces.')]),
};
/** Counted in the graph, so that what it gives is there in the same image. */
export const WORLD_POINTS: Record<string, LibraryPins> = {
  [WORLD_POINT]: { name: 'WorldPoint', category: 'SDF', tags: ['terrain height', 'height', 'ground', 'stand on', 'place', 'on the ground', 'sample', 'follow terrain', 'walk', 'camera height', 'get height', 'raycast'], about: 'Tells how high a land is at a place, so that a house, an animal or a camera stands on it. Lists give many places.', in: [
    land, n('X', 0, 'The place, from left to right.', many), n('Z', 0, 'The place, from back to front.', many), n('Above', 0, 'So far over the ground: for a bird, or for the eyes of a camera.', many),
    n('Lean', 0, '0: it stands upright, as a tree. 1: it leans as the ground does, as a stone.', { ...share, ...late }),
  ], out: [pin('Transform', 'transform', 'The place on the ground, for the Transform of a thing or the Points of CopyToPoints.', many), n('Height', 0, 'How high that place is, with Above. For the Y of a Camera.', many)] },
};

const num = (v: Value | undefined, or: number, min: number, max: number): number => typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) + 0 : or;
const col = (v: Value | undefined): Colour => { const c = v as Colour | null | undefined; return c && typeof c === 'object' && typeof c.r === 'number' ? { r: c.r, g: c.g, b: c.b } : LAND_BIOMES.rock; };
/** What one of these three nodes makes of the land that it gets. */
export function landOf(use: string, i: Record<string, Value>): LandNow {
  if (use === LAND_NODE) { const k = String(i.Kind ?? '').toLowerCase() as LandKind; return { ...LAND, form: { kind: LAND_KINDS.includes(k) ? k : 'mountains', seed: Math.round(num(i.Seed, 1, -1e9, 1e9)) + 0, valleys: LAND_VALLEYS }, size: num(i.Size, 4000, 100, 100_000), height: num(i.Height, 1, 0, 3) }; }
  const from = landIn(i.Land) ?? LAND;
  if (use === ERODE) return { ...from, form: { ...from.form, valleys: num(i.Valleys, LAND_VALLEYS, 0.05, 0.5) }, strength: num(i.Strength, 1.5, 0, 2) };
  return { ...from, biomes: { snow: num(i['Snow Line'], 0.5, 0, 1), trees: num(i.Trees, 0.5, 0, 1), green: num(i.Green, 0.5, 0, 1), layers: num(i.Layers, 0.5, 0, 1), rock: col(i.Rock), plants: col(i.Plants), sand: col(i.Sand) } };
}
export const LANDS: ReadonlySet<string> = new Set([LAND_NODE, ERODE, BIOMES_NODE]);
