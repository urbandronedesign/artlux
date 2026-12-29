// The nodes of the wire `sdf` (plans/artlux-interactive/sdf.md, §5): shapes that are a formula and not a mesh, so they melt, cut and bend. What draws them: ix-draw src/sdf/nodes.ts, under the same `use`.
import type { DrawNode } from './draw.ts';
import type { PinSpec } from './nodes.ts';

const pin = (name: string, kind: PinSpec['kind'], about: string, more: Partial<PinSpec> = {}): PinSpec => ({ name, kind, value: null, about, ...more });
const late = { optional: true } as const, more0 = { min: 0 }, many = { also: ['list'] } as Partial<PinSpec>, share = { min: 0, max: 1 };
/** One number for each copy, and one for all. */
const n = (name: string, value: number, about: string, more: Partial<PinSpec> = {}): PinSpec => pin(name, 'number', about, { value, ...many, ...more }), one = (name: string, value: number, about: string, more: Partial<PinSpec> = {}): PinSpec => pin(name, 'number', about, { value, ...more });
const yes = (name: string, value: boolean, about: string, more: Partial<PinSpec> = {}): PinSpec => pin(name, 'switch', about, { value, ...more }), pick = (name: string, choices: string[], about: string, more: Partial<PinSpec> = {}): PinSpec => pin(name, 'choice', about, { value: choices[0]!, choices, ...more });
const on = yes('Enabled', true, 'Off: it is not there.', late), sdf = pin('SDF', 'sdf', 'The shape that is changed.'), all = (about: string, name = 'SDFs'): PinSpec => pin(name, 'sdf', about, { many: true, value: [] });
const place = pin('Transform', 'transform', 'Moves, turns and sizes it. A list makes copies.', many), colour = pin('Colour', 'colour', 'Dyes it. White leaves it the colour of the Material.', { value: { r: 1, g: 1, b: 1 }, ...many });
const gives = [pin('SDF', 'sdf', 'The shape, for a Melt, a Cut, a Twist… and at the end an SDFThing.')];
const shape = (...own: PinSpec[]): PinSpec[] => [place, ...own, colour, on];
const height = (about = 'How high it is.'): PinSpec => n('Height', 200, about, more0), round = n('Round', 0, 'How round its edges are. It stays as large as it is.', { ...more0, ...late });

export const SDF_THING = 'artlux/sdf-thing@1', SDF_SLICE = 'artlux/sdf-slice@1';
export const SDF_KINDS = ['Ellipsoid', 'Prism', 'Pyramid', 'Octahedron', 'Tetrahedron', 'Link', 'Frame', 'Lens', 'Scoop', 'Arc', 'Spring', 'Moebius', 'Gyroid'] as const;
export const SDF_NODES: Record<string, DrawNode> = {};
const add = (group: string, rows: [use: string, name: string, tags: string, about: string, ins: PinSpec[], outs?: PinSpec[], set?: PinSpec[]][]): void => {
  for (const [use, name, tags, about, ins, outs = gives, set] of rows) SDF_NODES[`artlux/sdf-${use}@1`] = { name, category: 'SDF', group, tags: tags.split(', '), about, in: ins, out: outs, ...(set && { set }), ...(outs[0]!.kind === 'picture' && { picture: true as const }) };
};
add('Shapes', [
  ['sphere', 'Sphere', 'ball, metaball, blob, drop, sdf, implicit', 'A ball that can melt into others. An SDFThing shows it.', shape(n('Radius', 100, 'From its middle to its edge.', more0))],
  ['box', 'Box', 'cube, rounded box, sdf, implicit', 'A box that can melt, cut and be bent. An SDFThing shows it.', shape(n('Size X', 200, 'How wide it is.', more0), n('Size Y', 200, 'How high it is.', more0), n('Size Z', 200, 'How deep it is.', more0), round)],
  ['cylinder', 'Cylinder', 'tube, disc, column, sdf, implicit', 'A column or a disc that can melt, cut and be bent.', shape(n('Radius', 100, 'From its middle to its edge.', more0), height(), round)],
  ['capsule', 'Capsule', 'pill, limb, branch, bone, sdf, implicit', 'A stick with round ends: arms, branches, bones.', shape(n('Radius', 60, 'How thick it is, from its middle to its edge.', more0), n('Length', 160, 'Only the straight part in the middle. 0 is a ball.', more0))],
  ['cone', 'Cone', 'spike, tip, frustum, sdf, implicit', 'A cone, or one without a tip.', shape(n('Radius', 100, 'How wide it is below.', more0), n('Top', 0, 'How wide it is above. 0 is a tip.', more0), height())],
  ['torus', 'Torus', 'ring, donut, sdf, implicit', 'A ring with a round tube, that can melt into others.', shape(n('Radius', 100, 'From its middle to the middle of the tube.', more0), n('Thickness', 50, 'How thick the tube is.', more0))],
  ['plane', 'Plane', 'ground, floor, half space, cut plane, sdf, implicit', 'All that lies below a level, without an end: a ground into which things melt, or a knife for a Cut.', shape()],
  ['shape', 'Shape', 'ellipsoid, egg, stone, prism, hexagon, pyramid, octahedron, crystal, tetrahedron, link, chain, frame, wire box, lens, leaf, scoop, bowl, arc, horseshoe, helix, coil, moebius, gyroid, sponge, sdf, implicit', 'The rarer shapes: egg, prism, crystal, link of a chain, frame, lens, arc, spring, sponge and more.', shape(
    pick('Kind', [...SDF_KINDS], 'Which shape it is. Gyroid is a ball of thin waves, like a sponge.'), n('Size', 100, 'From its middle to its edge.', more0), n('Height', 300, 'How high it is.', more0), n('Thickness', 20, 'Of a Link, Frame, Arc, Spring, Moebius and Gyroid: how thick it is.', more0),
    n('Count', 6, 'The sides of a Prism, the turns of a Spring, the waves of a Gyroid.', { min: 1, max: 64 }), n('Part', 0.3, 'How much of the ring there is of an Arc, and how much of the ball of a Scoop.', share))],
]);
const soft = (value: number, about: string): PinSpec => one('Softness', value, about, more0);
add('Put Together', [
  ['melt', 'Melt', 'smooth union, blend, metaballs, lava lamp, slime, jelly, merge, join, fuse, smin, blobs, combine, add, sdf', 'Lets shapes run into each other, with their colours. Each copy of a list melts too.', [all('The shapes that melt. A list on one of them is many shapes.'), soft(60, 'How far they reach out for each other. 0: they only touch, with a hard edge.'), on]],
  ['cut', 'Cut', 'subtract, difference, boolean, carve, cave, tunnel, window, arch, hole, drill, minus, bite, sdf', 'Takes shapes away from another: holes, bites, a cut through the middle. The wall of the hole has the colour of the cutter.', [{ ...sdf, about: 'What is cut.' }, all('What takes away. Each copy of a list cuts.', 'Cutters'), soft(8, 'How round the edge of the hole is. 0: sharp.'), on]],
  ['intersect', 'Intersect', 'intersection, boolean, common, overlap, and, clip, sdf', 'Leaves only what is in all of the shapes at once.', [all('The shapes. What one of them does not have is gone.'), soft(8, 'How round the new edges are. 0: sharp.'), on]],
]);
add('Bend Space', [
  ['transform', 'Transform', 'move, place, copy, turn all, group, sdf', 'Moves, turns or sizes a shape, or all that melted. A list makes copies.', [sdf, place, on]],
  ['repeat', 'Repeat', 'array, grid, rows, tile, instances, infinite, domain repetition, modulo, sdf', 'Repeats a shape in rows. A thousand copies cost as much as one.', [sdf,
    one('Step X', 250, 'From one copy to the next, to the side. 0: no row in this direction.', more0), one('Step Y', 250, 'From one copy to the next, upwards.', more0), one('Step Z', 250, 'From one copy to the next, in the depth.', more0),
    one('Count X', 3, 'How many stand side by side. 0: without an end.', more0), one('Count Y', 1, 'How many stand over each other. 0: without an end.', more0), one('Count Z', 1, 'How many stand behind each other. 0: without an end.', more0), yes('Mirrored', true, 'On: every second one is mirrored, which is right for any shape. Off: only for what is the same on both sides.', late), on]],
  ['ring', 'Ring', 'circle, radial array, polar, flower, petals, kaleidoscope, rotate copies, sdf', 'Repeats a shape in a circle: petals, spokes, a ring of stones. Many copies cost as much as one.', [sdf, one('Count', 8, 'How many stand in the circle.', { min: 1, max: 1000 }), one('Radius', 200, 'How far from the middle they stand.', more0), yes('Mirrored', true, 'On: each is the same on both sides, which is right for any shape. Off: only for what is so by itself.', late), on]],
  ['mirror', 'Mirror', 'symmetry, reflect, flip, both sides, face, animal, sdf', 'What stands on one side is seen on both. Good for faces, animals and flowers.', [sdf, yes('X', true, 'On: the right side is also seen on the left.'), yes('Y', false, 'On: the upper side is also seen below.'), yes('Z', false, 'On: the front is also seen behind.'), on]],
  ['twist', 'Twist', 'twirl, screw, spiral, wring, rotate along, sdf', 'Turns a shape more and more the higher it goes, like a wrung towel.', [sdf, one('Turn', 45, 'How many degrees for each 100 units of height. Much of it is slow to draw.', { unit: 'degrees' }), on]],
  ['bend', 'Bend', 'curve, arch, bow, banana, sdf', 'Bends a shape that lies from left to right, like a banana.', [sdf, one('Turn', 30, 'How many degrees for each 100 units of its length. Below 0 it bends the other way.', { unit: 'degrees' }), on]],
  ['stretch', 'Stretch', 'elongate, extend, long, pull, sdf', 'Draws the middle of a shape out, and its ends stay as they are: a ring becomes a link.', [sdf, one('X', 0, 'So much longer from left to right.', more0), one('Y', 100, 'So much higher.', more0), one('Z', 0, 'So much deeper.', more0), on]],
]);
add('Skin', [
  ['round', 'Round', 'offset, inflate, thicker, fat, soft edges, erode, grow, sdf', 'Makes a shape thicker all around, and its edges round.', [sdf, one('Radius', 10, 'How much is added all around. Below 0 it gets thinner.'), on]],
  ['shell', 'Shell', 'hollow, onion, wall, skin, empty, egg shell, sdf', 'Makes a shape hollow. One sees it when a Cut opens it.', [sdf, one('Thickness', 10, 'How thick the wall is.', more0), on]],
  ['displace', 'Displace', 'noise, rough, rock, stone, coral, reef, bark, asteroid, planet, moon, bumps, surface, displacement, organic, sdf', 'Makes the skin rough, with noise: stone, bark, coral.', [sdf, one('Depth', 12, 'How deep the bumps go. 0 is smooth.', more0), one('Size', 80, 'How wide a bump is. Small and deep at once is slow to draw.', { min: 1 }), one('Layers', 2, 'More layers add finer bumps.', { min: 1, max: 4 }), one('Seed', 1, 'Another whole number gives other bumps.', late), on]],
  ['ripples', 'Ripples', 'waves, knobs, rings, stripes, grooves, bumps, pattern, sdf', 'Lays even waves on the skin: knobs, rings or stripes. Wire a Stopwatch to Phase and they run.', [sdf, pick('Kind', ['Knobs', 'Rings', 'Stripes'], 'Knobs all over, rings around the middle, or stripes over each other.'), one('Height', 6, 'How high the waves are. 0 is smooth.', more0), one('Length', 60, 'From one wave to the next. Short and high at once is slow to draw.', { min: 1 }), one('Phase', 0, 'Moves the waves along. 1 is one whole wave.', { unit: 'turns' }), on]],
]);
add('Show', [
  ['thing', 'SDFThing', 'sdf thing, raymarch, raymarching, ray marcher, render sdf, sdf to scene, sdf entity, implicit surface, blob, metaballs, liquid, melt', 'Puts SDF shapes into a normal 3D scene, with its light, shadow, fog and Sea. At most 256 shapes in one.', [
    all('The shapes. To let them melt, a Melt goes between.'), pin('Transform', 'transform', 'Moves, turns and sizes all of it. A list or points make copies.', { also: ['list', 'points'] }), pin('Material', 'material', 'A PBRMaterial: its colour, Roughness, Metalness and Glow. Pictures and glass are left out.'),
    one('Shade', 0.7, 'How dark corners and dents are. 0: not at all.', { ...share, ...late }), one('Shade Size', 40, 'How far around a corner it gets dark.', { ...more0, ...late }), one('Reach', 2000, 'How far a shape without an end goes, from the middle: a Plane, or a Repeat with Count 0.', { min: 1, ...late }), yes('Shadow', true, 'On: it throws a shadow.', late), on],
    [pin('Entity', 'entity', 'The thing, for the Scene of a Renderer or for a Group.')]],
  ['slice', 'Slice', 'cross section, distance field, contour, isolines, debug, field lines, sdf viewer', 'Cuts through SDF shapes and shows the distance as lines, as heights on a map. So one sees what an SDF is.', [
    all('The shapes that are cut.'), pick('Facing', ['Front', 'Side', 'Up'], 'From where one looks at the cut.'), one('At', 0, 'Moves the cut towards who looks, or away below 0.'), one('Size', 800, 'How much is seen: so many units are the height of the picture.', { min: 1 }), one('Lines', 25, 'From one line to the next, in units. 0: no lines.', more0)],
    [pin('Picture', 'picture', 'The cut. Warm is inside, cold is outside, and the white line is the skin.')],
    [one('Width', 1080, 'How many pixels it is wide.', { min: 16, max: 4096, unit: 'px' }), one('Height', 1080, 'How many pixels it is high.', { min: 16, max: 4096, unit: 'px' })]],
]);
