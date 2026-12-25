// The nodes that draw: 3D things, 2D layers, shaders, and the renderers that make a picture of them (plans/artlux-interactive/draw.md).
//
// The graph computes numbers, never pixels. A node that draws gives a NAME of itself (`Ref`), and the page that draws gets its inputs, flat, only
// when they change. So a scene is wired like anything else, a fade between two blocks works, and a visit can be saved and replayed.
// One row here gives a node its pins; the page has the code that draws it, under the same `use`.
import type { Pins, PinSpec } from './nodes.ts';
import type { Id, RunId, Value } from './values.ts';

/** `entity`: something in a 3D scene. `layer`: something on a 2D sheet. `effects`: what is done to the finished picture. They travel on wires, never in channels. */
export type RefKind = 'entity' | 'material' | 'camera' | 'effects' | 'layer' | 'paint';
export const REF_KINDS: RefKind[] = ['entity', 'material', 'camera', 'effects', 'layer', 'paint'];
export interface Ref { kind: 'ref'; of: RefKind; run: RunId; node: Id }
export const isRef = (v: unknown): v is Ref => typeof v === 'object' && v !== null && (v as Ref).kind === 'ref';

/** What the page is told of one node, as it is now. `use` says what it draws. Inputs and settings stay apart: an author may call a uniform `Width`, as the setting is called. */
export interface Drawn { run: RunId; node: Id; use: string; in: Record<string, Value>; set: Record<string, Value>; /** When its run started: what moves by itself counts from there. */ since: number }

/** A list on a pin makes copies: as many as the longest list; a shorter one starts again from its first. More than this are not drawn, and that is said. */
export const MAX_COPIES = 10_000;

export interface DrawNode extends Pins { name: string; category: '3D' | '2D' | 'Shader'; group: string; tags: string[]; about: string; /** It gives a picture of its own, in pixels. */ picture?: true }

// ── Pins ──
const num = (name: string, value: number, more: Partial<PinSpec> = {}): PinSpec => ({ name, kind: 'number', value, also: ['list'], ...more });
const one = (name: string, value: number, more: Partial<PinSpec> = {}): PinSpec => ({ name, kind: 'number', value, ...more });
const share = { min: 0, max: 1 }, more0 = { min: 0 }, late = { optional: true } as const;
const col = (name: string, r: number, g = r, b = r, more: Partial<PinSpec> = {}): PinSpec => ({ name, kind: 'colour', value: { r, g, b }, also: ['list'], ...more });
const at = (name: string, more: Partial<PinSpec> = {}): PinSpec => ({ name, kind: 'point', value: { x: 0, y: 0 }, also: ['list'], ...more });
const yes = (name: string, value = true, more: Partial<PinSpec> = {}): PinSpec => ({ name, kind: 'switch', value, ...more });
const pick = (name: string, choices: string[], more: Partial<PinSpec> = {}): PinSpec => ({ name, kind: 'choice', value: choices[0]!, choices, ...more });
const ref = (name: string, kind: RefKind | 'picture', more: Partial<PinSpec> = {}): PinSpec => ({ name, kind, value: more.many ? [] : null, ...more });
const move: PinSpec = { name: 'Transform', kind: 'transform', value: null, also: ['list'] }, on = yes('Enabled', true, late);
const out = (kind: RefKind | 'picture', name = ({ entity: 'Entity', material: 'Material', camera: 'Camera', effects: 'Effects', layer: 'Layer', paint: 'Paint', picture: 'Picture' } as const)[kind]): PinSpec[] => [{ name, kind, value: null }];
/** The setting Size: the Renderer is as large as the screen it goes to (ix-graph/size.ts). Without it: its own Width and Height, as in every project before. */
export const AS_SCREEN = 'As the screen', OWN_SIZE = 'Own';
const size: PinSpec[] = [pick('Size', [AS_SCREEN, OWN_SIZE], { value: OWN_SIZE, fresh: AS_SCREEN }), one('Width', 1920, { min: 16, max: 4096, unit: 'px' }), one('Height', 1080, { min: 16, max: 4096, unit: 'px' })];

/** What the size of its picture is for those who draw: 1000 units high. They are known from the project alone, so they never wait for the picture: `givesSize`. */
const sides: PinSpec[] = [one('Width', 1000 * 1920 / 1080, late), one('Height', 1000, late)];

const D: Record<string, DrawNode> = {};
const add = (category: DrawNode['category'], group: string, rows: [use: string, name: string, tags: string, about: string, ins: PinSpec[], outs: PinSpec[], set?: PinSpec[]][]) => {
  for (const [use, name, tags, about, ins, outs, set] of rows) D[`artlux/${use}@1`] = { name, category, group, tags: tags.split(' '), about, in: ins, out: outs, ...(set && { set }), ...(outs[0]?.kind === 'picture' && { picture: true as const }) };
};

// ── 3D ── x right, y up, z towards who looks. 1000 units are the height of the picture where the camera looks; on the table they are millimetres.
const thing = (...own: PinSpec[]): PinSpec[] => [move, ...own, ref('Material', 'material'), yes('Shadow', true, late), on];
const lamp = (...own: PinSpec[]): PinSpec[] => [...own, col('Colour', 1), num('Intensity', 1, more0), on];
const spot = [num('X', 200), num('Y', 600), num('Z', 400)], aim = [num('Target X', 0, late), num('Target Y', 0, late), num('Target Z', 0, late)];
add('3D', 'Renderer', [
  ['renderer-3d', 'Renderer', 'render scene window preview texture view camera rootscene', 'Makes a picture of a 3D scene. The node shows it, and double-click opens it in a window, before it goes to any screen. With no camera wired, the mouse moves the view there. Without a light it brings one. Size As the screen: it is as large as the screen it goes to; Own: Width and Height count. Its outputs Width and Height give that size in the units of a drawing, where Height is always 1000.', [ref('Scene', 'entity', { many: true }), ref('Camera', 'camera'), ref('Effects', 'effects'), col('Background', 0, 0, 0, { also: [] }), one('Opacity', 1, { ...share, ...late }), on], [...out('picture'), ...sides], size],
]);
add('3D', 'Shapes', [
  ['box', 'Box', 'cube shape mesh', 'A box.', thing(num('Size X', 200, more0), num('Size Y', 200, more0), num('Size Z', 200, more0), num('Round', 0, { ...more0, ...late })), out('entity')],
  ['sphere', 'Sphere', 'ball globe shape mesh', 'A ball.', thing(num('Radius', 100, more0), one('Detail', 48, { min: 3, max: 128, ...late })), out('entity')],
  ['plane', 'Plane', 'quad ground floor wall card shape mesh', 'A flat rectangle. Facing Up it is a ground, Front it is a wall.', thing(num('Width', 400, more0), num('Height', 400, more0), pick('Facing', ['Up', 'Front']), one('Detail', 1, { min: 1, max: 512, ...late })), out('entity')],
  ['cylinder', 'Cylinder', 'cone tube pipe shape mesh', 'A cylinder. With Top at 0 it is a cone.', thing(num('Radius', 100, more0), num('Top', 100, more0), num('Height', 200, more0), one('Detail', 48, { min: 3, max: 128, ...late })), out('entity')],
  ['torus', 'Torus', 'ring donut shape mesh', 'A ring.', thing(num('Radius', 100, more0), num('Thickness', 50, more0), num('Part', 1, { ...share, ...late }), one('Detail', 64, { min: 3, max: 256, ...late })), out('entity')],
  ['capsule', 'Capsule', 'pill shape mesh', 'A cylinder with round ends.', thing(num('Radius', 60, more0), num('Length', 160, more0)), out('entity')],
  ['quad', 'Quad', 'picture image film card billboard texture', 'A picture standing in the 3D scene, with its own shape: Size is its height. Facing Camera it always looks at who looks. Without a picture only the author sees it, as a grey card.', [move, ref('Picture', 'picture'), num('Size', 400, more0), pick('Facing', ['Front', 'Up', 'Camera']), num('Opacity', 1, share), yes('Lit', false, late), on], out('entity')],
  ['text-3d', 'Text', 'words letters title font type', 'Words in the 3D scene. Depth 0 is flat.', thing({ name: 'Text', kind: 'text', value: 'Text', also: ['list'] }, num('Size', 100, more0), num('Depth', 0, more0), pick('Align', ['Middle', 'Left', 'Right'], late)), out('entity')],
  ['curve-3d', 'Curve', 'line path tube spline wire', 'A smooth line through places, as a tube. X, Y and Z are lists: one place for each value. Until lists arrive, the author sees a wave.', [move, num('X', 0), num('Y', 0), num('Z', 0), one('Thickness', 6, more0), yes('Closed', false), one('Part', 1, share), ref('Material', 'material'), on], out('entity')],
  ['model-file', 'ModelFile', 'gltf glb object mesh import load blender', 'A 3D model of the project (glb). Size is its largest side; 0 leaves it as it was made. A model that moves plays its movement Animation at Time.', [move, num('Size', 0, more0), one('Time', 0, { ...more0, unit: 's' }), ref('Material', 'material', late), yes('Shadow', true, late), on], out('entity'), [{ name: 'File', kind: 'content', value: null }, { name: 'Animation', kind: 'text', value: '' }]],
  ['axis-and-grid', 'AxisAndGrid', 'helper measure floor guide', 'Lines that show where things are: X red, Y green, Z blue. A square is 100 units.', [move, one('Size', 1000, more0), on], out('entity')],
]);
add('3D', 'Group', [
  ['group-3d', 'Group', 'children parent scene together', 'Puts things together: Transform moves them all.', [move, ref('Entities', 'entity', { many: true }), on], out('entity')],
  ['touch-3d', 'Touchable', 'tap press pick mouse finger click interaction', 'Things a finger can touch, on the table or on a touch screen. Tapped fires when one is tapped; Which is its number in a list, from 0.', [ref('Entities', 'entity', { many: true }), on], [...out('entity'), { name: 'Down', kind: 'switch', value: false }, { name: 'Which', kind: 'number', value: 0 }, { name: 'Tapped', kind: 'event' }]],
]);
add('3D', 'Material', [
  ['colour-material', 'ColourMaterial', 'flat unlit plain', 'One plain colour, not touched by light.', [col('Colour', 1), num('Opacity', 1, share), yes('Wireframe', false, late)], out('material')],
  ['pbr-material', 'PBRMaterial', 'metal rough shiny plastic glow texture surface normal', 'A surface as in the real world: Metalness, Roughness, light of its own (Glow), and pictures on it.', [col('Colour', 0.8), num('Metalness', 0, share), num('Roughness', 0.5, share), num('Opacity', 1, share), col('Glow', 0), num('Glow Amount', 1, { ...more0, ...late }), ref('Picture', 'picture'), ref('Normal Map', 'picture', late), ref('Roughness Map', 'picture', late), one('Repeat', 1, { min: 0.01, ...late }), yes('Both Sides', false, late), yes('Wireframe', false, late)], out('material')],
  ['glass-material', 'GlassMaterial', 'transparent water crystal refraction', 'Glass or water: one sees through it, bent.', [col('Colour', 1), num('Roughness', 0, share), one('Bend', 1.5, { min: 1, max: 2.33 }), one('Thickness', 50, more0)], out('material')],
  ['shader-material', 'ShaderMaterial', 'glsl code displacement surface custom', 'Your own surface in GLSL. Its uniforms become inputs. Double-click opens the code.', [], out('material'), [{ name: 'Code', kind: 'text', value: '', lines: true }]],
]);
add('3D', 'Light', [
  ['directional-light', 'DirectionalLight', 'sun shadow', 'Light from far away, as from the sun, from X, Y, Z towards the target.', lamp(...spot, ...aim, yes('Shadow', true)), out('entity')],
  ['point-light', 'PointLight', 'lamp bulb', 'Light from one place in all directions. Radius is how far it reaches.', lamp(...spot, num('Radius', 1500, more0), yes('Shadow', false, late)), out('entity')],
  ['spot-light', 'SpotLight', 'lamp cone stage', 'A cone of light from X, Y, Z towards the target. Picture is thrown like a slide.', lamp(...spot, ...aim, num('Angle', 40, { min: 1, max: 160, unit: 'degrees' }), num('Softness', 0.3, share), num('Radius', 3000, { ...more0, ...late }), yes('Shadow', true), ref('Picture', 'picture', late)), out('entity')],
  ['ambient-light', 'AmbientLight', 'fill everywhere', 'The same light everywhere, from Sky above and Ground below.', [col('Sky', 1, 1, 1, { also: [] }), col('Ground', 0.4, 0.4, 0.5, { also: [] }), one('Intensity', 0.6, more0), on], out('entity')],
  ['skybox-light', 'SkyboxLight', 'hdri environment reflection panorama background', 'Light and reflections from a panorama picture. Without one, a soft studio. Background shows it behind the scene.', [ref('Picture', 'picture'), one('Intensity', 1, more0), one('Turn', 0, { unit: 'degrees' }), yes('Background', false), one('Blur', 0, share), on], out('entity')],
  ['fog', 'Fog', 'haze mist depth', 'Things far away fade into Colour, between Near and Far.', [col('Colour', 0, 0, 0, { also: [] }), one('Near', 800, more0), one('Far', 3000, more0), on], out('entity')],
]);
add('3D', 'Camera', [
  ['camera', 'Camera', 'look view perspective orthographic', 'Looks from X, Y, Z at the target. Angle is how wide it sees; Flat removes the perspective.', [one('X', 0), one('Y', 300), one('Z', 1200), one('Target X', 0), one('Target Y', 0), one('Target Z', 0), one('Angle', 45, { min: 1, max: 160, unit: 'degrees' }), yes('Flat', false), one('Roll', 0, { unit: 'degrees', ...late })], out('camera')],
  ['orbit-camera', 'OrbitCamera', 'turn around view rotate', 'Turns around the target: Yaw around, Pitch up and down, Distance away. Yaw and Pitch are in turns, so an LFO turns it once.', [one('Yaw', 0, { unit: 'turns' }), one('Pitch', 0.05, { min: -0.25, max: 0.25, unit: 'turns' }), one('Distance', 1200, { min: 1 }), one('Target X', 0, late), one('Target Y', 0, late), one('Target Z', 0, late), one('Angle', 45, { min: 1, max: 160, unit: 'degrees' })], out('camera')],
]);
add('3D', 'Effects', [
  ['effects', 'Effects', 'postfx bloom glow vignette depth of field tone grain look', 'What is done to the finished picture: Bloom makes bright things glow, Focus blurs what is nearer or farther, Vignette darkens the corners.', [one('Exposure', 1, more0), one('Bloom', 0, share), one('Bloom From', 0.8, more0), one('Focus', 0, { ...more0, unit: 'away' }), one('Blur', 0, share), one('Vignette', 0, share), one('Grain', 0, share), one('Contrast', 1, { min: 0, max: 2 }), one('Saturation', 1, { min: 0, max: 2 })], out('effects')],
]);

// ── 2D ── 0, 0 is the middle, x right, y down, 1000 units are the height of the picture: as Transform (SRT) counts on a screen.
const flat = (...own: PinSpec[]): PinSpec[] => [move, ...own, ref('Paint', 'paint', { many: true }), on];
const wh = [num('Width', 300, more0), num('Height', 200, more0)];
add('2D', 'Renderer', [
  ['renderer-2d', 'Renderer', 'render canvas window preview draw sheet view', 'Makes a picture of 2D layers, the first wire behind. The node shows it, and double-click opens it in a window, before it goes to any screen. Clear off keeps what was drawn before, as long as somebody looks at it: it is not saved. Size As the screen: it is as large as the screen it goes to; Own: Width and Height count. Its outputs Width and Height give that size in the units of a drawing, where Height is always 1000: wire them back to your layers, and a layout fits an upright screen too.', [ref('Layers', 'layer', { many: true }), col('Background', 0, 0, 0, { also: [] }), yes('Transparent', true), yes('Clear', true, late), on], [...out('picture'), ...sides], size],
]);
add('2D', 'Shapes', [
  ['rectangle', 'Rectangle', 'square box shape', 'A rectangle; Round rounds its corners.', flat(at('At'), ...wh, num('Round', 0, more0)), out('layer')],
  ['circle', 'Circle', 'ellipse dot disc shape', 'A circle.', flat(at('At'), num('Radius', 100, more0)), out('layer')],
  ['arc', 'Arc', 'pie segment ring donut part gauge', 'A part of a ring, clockwise from the top: From and To in turns. Inside 0 is a slice of a pie.', flat(at('At'), num('Radius', 200, more0), num('Inside', 150, more0), num('From', 0, { unit: 'turns' }), num('To', 0.75, { unit: 'turns' })), out('layer')],
  ['line', 'Line', 'stroke connect', 'A straight line from From to To. Without a paint it is white; a Stroke says how wide.', flat(at('From', { value: { x: -150, y: 0 } }), at('To', { value: { x: 150, y: 0 } })), out('layer')],
  ['polygon', 'Polygon', 'points path shape curve polyline', 'A shape through a list of points. Smooth makes it a curve.', flat({ name: 'Points', kind: 'list', value: [{ x: 0, y: -150 }, { x: 150, y: 110 }, { x: -150, y: 110 }] }, yes('Closed', true), one('Smooth', 0, share)), out('layer')],
  ['star', 'Star', 'polygon triangle hexagon spikes shape', 'A star or a regular shape: Inside 1 and 3 spikes is a triangle.', flat(at('At'), num('Radius', 150, more0), num('Inside', 0.5, share), one('Spikes', 5, { min: 3, max: 200 })), out('layer')],
  ['points', 'Points', 'dots particles plot', 'A dot at each point of a list. Each dot is a copy: lists on Size and on the paint go with its number.', flat({ name: 'Points', kind: 'list', value: [{ x: -100, y: 0 }, { x: 0, y: 0 }, { x: 100, y: 0 }] }, num('Size', 20, more0), pick('Shape', ['Round', 'Square'], late)), out('layer')],
  ['path', 'Path', 'svg curve shape draw logo', 'A shape written as an SVG path. Part draws only its beginning: it can draw itself.', flat({ name: 'SVG Path', kind: 'text', value: 'M-100 0 C-50 -100 50 100 100 0' }, one('Part', 1, share)), out('layer')],
  ['text-2d', 'Text', 'words letters title font type write', 'Words. Size is the height of a capital letter, Break the width where a new line begins; 0 is never. At is the middle of the lines. Font is the name of a font on this PC, or a file of the project: assets/name.ttf.', [move, at('At'), { name: 'Text', kind: 'text', value: 'Text', lines: true, also: ['list'] }, num('Size', 80, more0), num('Break', 0, { ...more0, ...late }), pick('Align', ['Middle', 'Left', 'Right']), ref('Paint', 'paint', { many: true }), on], out('layer'), [{ name: 'Font', kind: 'text', value: '' }, yes('Bold', false), yes('Italic', false)]],
  ['draw-picture', 'DrawPicture', 'image film photo texture sprite', 'A picture on the sheet: an image, a film, a shader, another renderer. Its Height; the width follows its shape.', [move, ref('Picture', 'picture'), at('At'), num('Height', 400, more0), num('Opacity', 1, share), on], out('layer')],
]);
add('2D', 'Group', [
  ['group-2d', 'Group', 'layers together order', 'Puts layers over each other, the first wire behind. Transform moves them all.', [move, ref('Layers', 'layer', { many: true }), one('Opacity', 1, share), pick('Mix', ['Over', 'Add', 'Multiply', 'Screen', 'Difference'], late), on], out('layer')],
  ['mask-2d', 'Mask', 'clip cut hole stencil', 'Shows the layers only where Mask is drawn. Invert: only where it is not.', [ref('Layers', 'layer', { many: true }), ref('Mask', 'layer'), yes('Invert', false), on], out('layer')],
  ['touch-2d', 'Touchable', 'tap press pick mouse finger click interaction', 'Layers a finger can touch. Tapped fires when one is tapped; Which is its number in a list, from 0.', [ref('Layers', 'layer', { many: true }), on], [...out('layer'), { name: 'Down', kind: 'switch', value: false }, { name: 'Which', kind: 'number', value: 0 }, { name: 'Tapped', kind: 'event' }]],
]);
add('2D', 'Paint', [
  ['fill-paint', 'Fill', 'colour paint inside', 'Fills a shape with a colour.', [col('Colour', 1), num('Opacity', 1, share)], out('paint')],
  ['stroke', 'Stroke', 'line outline border contour dash', 'Draws the line of a shape. Dash is the length of its pieces and of the gaps; 0 is one whole line. With a Fill and a Stroke on one shape both are drawn.', [col('Colour', 1), num('Width', 6, more0), num('Opacity', 1, share), one('Dash', 0, { ...more0, ...late }), one('Dash Phase', 0, { unit: 'turns', ...late }), pick('Ends', ['Round', 'Flat'], late)], out('paint')],
  ['gradient-paint', 'GradientPaint', 'linear radial colour fade', 'Fills a shape from one colour to another. Angle 0 goes to the right, 90 down.', [col('From', 1), col('To', 0), pick('Kind', ['Linear', 'Radial', 'Around']), one('Angle', 0, { unit: 'degrees' }), num('Opacity', 1, share)], out('paint')],
  ['soft', 'Soft', 'blur glow shadow neon', 'Makes a paint soft. Glow adds light around it; the shadow falls to Shadow At.', [ref('Paint', 'paint'), one('Blur', 0, more0), one('Glow', 0, more0), one('Shadow', 0, more0), { name: 'Shadow At', kind: 'point', value: { x: 10, y: 10 }, ...late }], out('paint')],
]);

// ── Shaders ── a picture computed for each pixel. Sources need nothing, filters change a picture, mixers join two.
const fx = (...own: PinSpec[]): PinSpec[] => [ref('Picture', 'picture'), ...own], two = (...own: PinSpec[]): PinSpec[] => [ref('Picture', 'picture'), ref('Picture 2', 'picture'), one('Fader', 0.5, share), ...own];
const time = one('Time', 0, { unit: 's' }), c0 = (n: string, r: number, g = r, b = r) => col(n, r, g, b, { also: [] }), amount = one('Amount', 1, share);
add('Shader', 'Yours', [
  ['shader', 'Shader', 'glsl code texturefx custom fragment pixel shadertoy', 'Your own shader in GLSL, for each pixel. Its uniforms become inputs, also pictures. Double-click opens the code, or its nodes. Size As the screen: it is as large as the screen it goes to; Own: Width and Height count.', [], [...out('picture'), ...sides], [...size, { name: 'Code', kind: 'text', value: '', lines: true }]],
]);
add('Shader', 'Sources', [
  ['noise-fx', 'Noise', 'clouds perlin simplex fractal smoke source', 'Soft clouds that move with Time. Scale is how many in the height of the picture.', [time, one('Scale', 4, more0), one('Detail', 5, { min: 1, max: 8 }), c0('Colour A', 0), c0('Colour B', 1)], out('picture'), size],
  ['cells-fx', 'Cells', 'voronoi bubbles worley stones source', 'Cells that touch, like a dried ground or bubbles.', [time, one('Scale', 8, more0), one('Edge', 0.1, share), c0('Colour A', 0), c0('Colour B', 1)], out('picture'), size],
  ['gradient-fx', 'Gradient', 'ramp fade background source', 'From one colour to another.', [c0('From', 0), c0('To', 1), pick('Kind', ['Linear', 'Radial', 'Around']), one('Angle', 0, { unit: 'degrees' })], out('picture'), size],
  ['checkerboard-fx', 'Checkerboard', 'pattern grid squares test source', 'Squares, for tests and patterns: Count of them from top to bottom.', [one('Count', 8, { min: 1 }), c0('Colour A', 0), c0('Colour B', 1)], out('picture'), size],
  ['stripes-fx', 'Stripes', 'lines bars pattern wave source', 'Lines that run with Phase, sharp or soft: Count of them in the height of the picture.', [one('Count', 10, more0), one('Phase', 0, { unit: 'turns' }), one('Angle', 0, { unit: 'degrees' }), one('Soft', 0, share), c0('Colour A', 0), c0('Colour B', 1)], out('picture'), size],
  ['plasma-fx', 'Plasma', 'waves liquid colours psychedelic source', 'Colours that flow into each other.', [time, one('Scale', 3, more0), c0('Colour A', 0.1, 0.2, 0.9), c0('Colour B', 0.9, 0.1, 0.5), c0('Colour C', 1, 0.8, 0.3)], out('picture'), size],
  ['water-fx', 'Water', 'sea caustics ripple waves source', 'Light on moving water.', [time, one('Scale', 4, more0), one('Bright', 1, more0), c0('Colour', 0, 0.35, 0.5)], out('picture'), size],
]);
add('Shader', 'Filters', [
  ['blur-fx', 'Blur', 'soft gaussian filter', 'Makes a picture soft.', fx(one('Strength', 0.2, share)), out('picture')],
  ['glow-fx', 'Glow', 'bloom light filter', 'Bright parts shine around them. Strength is how far, From how bright a part must be, Amount how much light.', fx(one('Strength', 0.3, share), one('From', 0.6, share), amount), out('picture')],
  ['colour-fx', 'ColourAdjust', 'brightness contrast saturation hue levels grade filter', 'Brightness, Contrast, Saturation and Hue of a picture.', fx(one('Brightness', 0, { min: -1, max: 1 }), one('Contrast', 1, { min: 0, max: 3 }), one('Saturation', 1, { min: 0, max: 3 }), one('Hue', 0, { unit: 'turns' })), out('picture')],
  ['map-colour-fx', 'MapColour', 'duotone tint palette grayscale filter', 'Dark parts become Dark, bright ones Bright.', fx(c0('Dark', 0), c0('Bright', 1), amount), out('picture')],
  ['threshold-fx', 'Threshold', 'black white cut filter', 'Only white where it is brighter than Level.', fx(one('Level', 0.5, share), one('Soft', 0.02, share)), out('picture')],
  ['edge-fx', 'Edge', 'outline contour filter', 'Only the edges of things.', fx(one('Width', 2, more0), amount), out('picture')],
  ['pixelate-fx', 'Pixelate', 'mosaic blocks filter', 'Large pixels: Count of them from top to bottom.', fx(one('Count', 40, { min: 1 })), out('picture')],
  ['kaleidoscope-fx', 'Kaleidoscope', 'mirror symmetry filter', 'Mirrors a slice of the picture around the middle.', fx(one('Slices', 6, { min: 1, max: 64 }), one('Turn', 0, { unit: 'turns' }), one('Zoom', 1, { min: 0.01 })), out('picture')],
  ['displace-fx', 'Displace', 'distort bend warp heat filter', 'Pushes the pixels where Map is bright: X to the right, Y down. 1000 units are the height of the picture.', [ref('Picture', 'picture'), ref('Map', 'picture'), one('X', 100), one('Y', 100)], out('picture')],
  ['shift-rgb-fx', 'ShiftRGB', 'chromatic aberration glitch filter', 'Pulls red and blue apart.', fx(one('Amount', 0.01, share), one('Angle', 0, { unit: 'degrees' })), out('picture')],
  ['key-fx', 'Key', 'green screen chroma transparent cut filter', 'Makes one colour transparent.', fx(c0('Colour', 0, 1, 0), one('Range', 0.3, share), one('Soft', 0.1, share)), out('picture')],
  ['transform-fx', 'Crop', 'zoom tile repeat move cut filter', 'Shows a part of the picture, or repeats it. X, Y is its middle: 1000 units are the height of the picture.', fx(one('X', 0), one('Y', 0), one('Zoom', 1, { min: 0.001 }), one('Turn', 0, { unit: 'degrees' }), pick('Outside', ['Empty', 'Repeat', 'Mirror'])), out('picture')],
  ['feedback-fx', 'Feedback', 'trail echo delay loop filter', 'Keeps a trail of the images before: Stay is how much, Zoom and Turn move it a little each time.', fx(one('Stay', 0.95, share), one('Zoom', 1.01, { min: 0.5, max: 2 }), one('Turn', 0, { unit: 'degrees' })), out('picture')],
]);
add('Shader', 'Mixers', [
  ['blend-fx', 'Blend', 'mix add multiply screen layer mixer', 'Lays Picture 2 over Picture; Fader is how much.', two(pick('Mode', ['Normal', 'Add', 'Multiply', 'Screen', 'Overlay', 'Difference', 'Lighten', 'Darken'])), out('picture')],
  ['dissolve-fx', 'Dissolve', 'transition noise crossfade wipe mixer', 'Changes from Picture to Picture 2 in spots.', two(one('Scale', 6, more0), one('Soft', 0.1, share)), out('picture')],
  ['mask-fx', 'Mask', 'alpha matte cut mixer', 'Shows Picture where Mask is bright.', [ref('Picture', 'picture'), ref('Mask', 'picture'), yes('Invert', false)], out('picture')],
]);

export const DRAW: Record<string, DrawNode> = D;
/** An output that is known before anything is drawn: a wire from it can never make a loop. */
export const givesSize = (use: string, pin: string): boolean => (pin === 'Width' || pin === 'Height') && Object.hasOwn(DRAW, use) && DRAW[use]!.out.some(p => p.name === pin);
/** What to write into a new node of this kind. */
export function freshSet(use: string): Record<string, Value> | undefined { const l = (Object.hasOwn(DRAW, use) ? DRAW[use]!.set ?? [] : []).filter(p => p.fresh !== undefined); return l.length ? Object.fromEntries(l.map(p => [p.name, p.fresh!])) : undefined; }
/** The settings of a new node that somebody writes as text. Who writes a Width or a Height means it. */
export function bornSet(use: string, set?: Record<string, Value>): Record<string, Value> | undefined { const fresh = freshSet(use); return !fresh || (set && ['Size', 'Width', 'Height'].some(k => Object.hasOwn(set, k))) ? set : { ...fresh, ...set }; }
/** Those that make a picture: a preview, a screen, a strip can ask for it. */
export const makesPicture = (use: string): boolean => Object.hasOwn(DRAW, use) && DRAW[use]!.picture === true;
export const RENDERER_3D = 'artlux/renderer-3d@1', RENDERER_2D = 'artlux/renderer-2d@1', SHADER = 'artlux/shader@1', SHADER_MATERIAL = 'artlux/shader-material@1';

/** The uniforms of a shader, as pins: `uniform float Speed; // 1, 0 to 5`, `uniform vec3 Tint; // colour 1 0.5 0`, `uniform sampler2D Film;`. The app gives `resolution`, `time` and `uv` by itself. */
export const SHADER_GIVEN = new Set(['resolution', 'time', 'uv', 'fragColour', 'since', 'iTime', 'iResolution', 'iMouse', 'iFrame', 'iTimeDelta', 'iDate']);
// The author's GLSL (ES 3.00: 1.0 and not 1, `texture`). No #version, no precision, no `in` or `out`: they are given, as are these names.
//   Shader          own uniforms, then `void main() { fragColour = vec4(red, green, blue, 1.0); }`
//     given           vec2 uv: 0..1, 0, 0 is the bottom left corner. float time: seconds since the block began. vec2 resolution: in pixels
//     fragColour      the colour as it is seen on a screen, 0..1; the last number is how much it covers: 1.0 is opaque. Not premultiplied
//     texture(Film, uv)  the same: seen colours, not premultiplied; nothing wired is vec4(0.0)
//     also taken      `vec4 pixel(vec2 uv)`, the Shadertoy form `mainImage`, and gl_FragColor
//   ShaderMaterial  own uniforms, then `void main()`, which sets what it wants of: vec3 colour, vec3 glow (light of its own), float roughness, float metalness, float opacity.
//                   They begin as white, black, 0.5, 0.0, 1.0. Light, shadow and copies are done by the scene.
//     given           vec2 uv, float time, vec3 at: the place on the shape, in units, before it is pushed. vec3 normal. int copy: its number in a list, from 0
//     may be there    `vec3 push(vec3 at, vec3 normal)`: where this point of the surface goes. Shadows and light follow. It may use uv and pictures too; then the light is flat on each small face
//   Uniforms        float, int, bool, vec2 (a point), vec3 (a colour), sampler2D (a picture). One on each line, its start and limits in the note behind it. No other type
//   Ready to use    middle rotate repeat remap random noise clouds cells circle ring box line polygon star sphere torus join fill stroke shine hsv palette grey hue
//                   (`LIBRARY` in ix-draw/src/shaders/lib.ts says what each does). One's own function of the same name wins.
export const SHADER_STARTERS = {
  shader: `// The graphics card asks for the colour of each pixel, all at once.
// Each uniform is an input of the node. Behind it: its start, and its limits.
uniform float Zoom; // 3, 1 to 12
uniform float Swirl; // 1, 0 to 2
uniform vec3 Colour; // colour 0.1 0.75 0.8

void main() {
  vec2 p = middle(uv) * Zoom; // 0, 0 is the middle now
  for (int i = 1; i < 5; i++) p += Swirl * sin(p.yx * float(i) + time * 0.4) / float(i);
  float light = 0.5 + 0.5 * sin(p.x + p.y);
  fragColour = vec4(Colour * light, 1.0); // red, green, blue, and 1.0: nothing shines through
}
`,
  material: `// Each uniform is an input of the node. Behind it: its start, and its limits.
uniform float Height; // 30, 0 to 100
uniform float Rough; // 0.3, 0 to 1
uniform vec3 Colour; // colour 0.1 0.55 0.8

// 0 to 1, moving
float waves(vec3 at) { return noise(vec3(at.xy / 60.0 + at.z / 45.0, time * 0.4)); }

// Where each point of the surface goes. normal shows outwards.
vec3 push(vec3 at, vec3 normal) {
  return at + normal * Height * waves(at);
}

// What the surface is made of. The scene gives light and shadow.
void main() {
  float up = waves(at);
  colour = mix(Colour * 0.3, Colour, up);
  glow = Colour * smoothstep(0.65, 1.0, up);
  roughness = Rough;
}
`,
};
export function shaderPins(code: unknown): PinSpec[] {
  const pins: PinSpec[] = [], text = typeof code === 'string' ? code.replace(/\/\*[\s\S]*?\*\//g, '') : '';
  for (const m of text.matchAll(/^[ \t]*uniform\s+(?:(?:low|medium|high)p\s+)?(float|int|bool|vec2|vec3|sampler2D)\s+([A-Za-z]\w*)\s*;[ \t]*(?:\/\/[ \t]*(.*))?$/gm)) {
    const [, type, id, note = ''] = m as unknown as [string, string, string, string?], name = id.replaceAll('_', ' ');
    if (SHADER_GIVEN.has(id) || pins.some(p => p.name === name) || pins.length >= 64) continue;
    const n = (note.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number), limits = /(-?\d+(?:\.\d+)?)\s*(?:to|\.\.)\s*(-?\d+(?:\.\d+)?)/.exec(note), first = /^\s*(-?\d+(?:\.\d+)?)\s*(?:,|$|[^\d\s.])/.exec(note);
    if (type === 'sampler2D') pins.push({ name, kind: 'picture', value: null });
    else if (type === 'bool') pins.push({ name, kind: 'switch', value: /\b(on|true|1)\b/i.test(note) });
    else if (type === 'vec3') pins.push({ name, kind: 'colour', value: n.length >= 3 ? { r: n[0]!, g: n[1]!, b: n[2]! } : { r: 1, g: 1, b: 1 } });
    else if (type === 'vec2') pins.push({ name, kind: 'point', value: n.length >= 2 ? { x: n[0]!, y: n[1]! } : { x: 0, y: 0 } });
    else {
      const min = limits ? Math.min(Number(limits[1]), Number(limits[2])) : undefined, max = limits ? Math.max(Number(limits[1]), Number(limits[2])) : undefined, start = first && first.index + first[0].indexOf(first[1]!) !== limits?.index ? Number(first[1]) : 0;
      pins.push({ name, kind: 'number', value: Math.min(max ?? Infinity, Math.max(min ?? -Infinity, start)), ...(min !== undefined && { min, max }) });
    }
  }
  return pins;
}
