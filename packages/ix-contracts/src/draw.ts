// The nodes that draw: 3D things, 2D layers, shaders, and the renderers that make a picture of them (plans/artlux-interactive/draw.md).
//
// The graph computes numbers, never pixels. A node that draws gives a NAME of itself (`Ref`), and the page that draws gets its inputs, flat, only
// when they change. So a scene is wired like anything else, a fade between two blocks works, and a visit can be saved and replayed.
// One row here gives a node its pins; the page has the code that draws it, under the same `use`.
import { CAMERA_NODES } from './av.ts';
import { SDF_NODES } from './sdf.ts';
import { WORLD_NODES } from './worlds.ts';
import type { Pins, PinSpec } from './nodes.ts';
import type { Id, RunId, Value } from './values.ts';

/** `entity`: something in a 3D scene. `points`: places on things, which only the page knows. `layer`: something on a 2D sheet. `effects`: what is done to the finished picture. `land`: a land without an edge, with all that is set on it (land.ts). `sdf`: shapes made of formulas, which melt and cut (sdf.ts). They travel on wires, never in channels. */
export type RefKind = 'entity' | 'points' | 'material' | 'camera' | 'effects' | 'layer' | 'paint' | 'land' | 'sdf';
export const REF_KINDS: RefKind[] = ['entity', 'points', 'material', 'camera', 'effects', 'layer', 'paint', 'land', 'sdf'];
export interface Ref { kind: 'ref'; of: RefKind; run: RunId; node: Id }
export const isRef = (v: unknown): v is Ref => typeof v === 'object' && v !== null && (v as Ref).kind === 'ref';

/** What the page is told of one node, as it is now. `use` says what it draws. Inputs and settings stay apart: an author may call a uniform `Width`, as the setting is called. */
export interface Drawn { run: RunId; node: Id; use: string; in: Record<string, Value>; set: Record<string, Value>; /** When its run started: what moves by itself counts from there. */ since: number }

/** A list on a pin makes copies: as many as the longest list; a shorter one starts again from its first. More than this are not drawn, and that is said. */
export const MAX_COPIES = 10_000;
/** Points of a Scatter, and their copies: the graphics card places them, so there may be more. Lists stay with MAX_COPIES. */
export const MAX_POINTS = 100_000;
/** Members of a Flock: each of them looks at its neighbours, on the processor. */
export const MAX_FLOCK = 3000;
/** Particles of one ParticleSystem: the graphics card moves them. */
export const MAX_PARTICLES = 100_000;

export interface DrawNode extends Pins { name: string; category: '3D' | '2D' | 'Shader' | 'SDF' | /** VideoIn: the page makes its picture as well. */ 'Video'; group: string; tags: string[]; about: string; /** It gives a picture of its own, in pixels. */ picture?: true }

// ── Pins ──
const num = (name: string, value: number, more: Partial<PinSpec> = {}): PinSpec => ({ name, kind: 'number', value, also: ['list'], ...more });
const one = (name: string, value: number, more: Partial<PinSpec> = {}): PinSpec => ({ name, kind: 'number', value, ...more });
const share = { min: 0, max: 1 }, more0 = { min: 0 }, late = { optional: true } as const;
const col = (name: string, r: number, g = r, b = r, more: Partial<PinSpec> = {}): PinSpec => ({ name, kind: 'colour', value: { r, g, b }, also: ['list'], ...more });
const at = (name: string, more: Partial<PinSpec> = {}): PinSpec => ({ name, kind: 'point', value: { x: 0, y: 0 }, also: ['list'], ...more });
const yes = (name: string, value = true, more: Partial<PinSpec> = {}): PinSpec => ({ name, kind: 'switch', value, ...more });
const pick = (name: string, choices: string[], more: Partial<PinSpec> = {}): PinSpec => ({ name, kind: 'choice', value: choices[0]!, choices, ...more });
const ref = (name: string, kind: RefKind | 'picture', more: Partial<PinSpec> = {}): PinSpec => ({ name, kind, value: more.many ? [] : null, ...more });
const move: PinSpec = { name: 'Transform', kind: 'transform', value: null, also: ['list'] }, /** In 3D also the points of a Scatter: the page makes a list of them. */ move3: PinSpec = { ...move, also: ['list', 'points'] }, on = yes('Enabled', true, late);
const out = (kind: RefKind | 'picture', name = ({ entity: 'Entity', points: 'Points', material: 'Material', camera: 'Camera', effects: 'Effects', layer: 'Layer', paint: 'Paint', land: 'Land', sdf: 'SDF', picture: 'Picture' } as const)[kind]): PinSpec[] => [{ name, kind, value: null }];
/** What both Touchables say of a finger. */
const touched: PinSpec[] = [{ name: 'Down', kind: 'switch', value: false }, { name: 'Which', kind: 'number', value: 0 }, { name: 'Tapped', kind: 'event' }, { name: 'At', kind: 'point', value: { x: 0, y: 0 }, ...late }];
/** The setting Size: the Renderer is as large as the screen it goes to (ix-graph/size.ts). Without it: its own Width and Height, as in every project before. */
export const AS_SCREEN = 'As the screen', OWN_SIZE = 'Own';
const size: PinSpec[] = [pick('Size', [AS_SCREEN, OWN_SIZE], { value: OWN_SIZE, fresh: AS_SCREEN }), one('Width', 1920, { min: 16, max: 4096, unit: 'px' }), one('Height', 1080, { min: 16, max: 4096, unit: 'px' })];

/** What the size of its picture is for those who draw: 1000 units high. They are known from the project alone, so they never wait for the picture: `givesSize`. (The Width of an SVGFile is not: the page reads it.) */
const sides: PinSpec[] = [one('Width', 1000 * 1920 / 1080, late), one('Height', 1000, late)];

const D: Record<string, DrawNode> = {};
const add = (category: DrawNode['category'], group: string, rows: [use: string, name: string, tags: string, about: string, ins: PinSpec[], outs: PinSpec[], set?: PinSpec[]][]) => {
  for (const [use, name, tags, about, ins, outs, set] of rows) D[`artlux/${use}@1`] = { name, category, group, tags: tags.split(' '), about, in: ins, out: outs, ...(set && { set }), ...(outs[0]?.kind === 'picture' && { picture: true as const }) };
};

// ── 3D ── x right, y up, z towards who looks. 1000 units are the height of the picture where the camera looks; on the table they are millimetres.
const thing = (...own: PinSpec[]): PinSpec[] => [move3, ...own, ref('Material', 'material'), yes('Shadow', true, late), on];
const lamp = (...own: PinSpec[]): PinSpec[] => [...own, col('Colour', 1), num('Intensity', 1, more0), on];
const spot = [num('X', 200), num('Y', 600), num('Z', 400)], aim = [num('Target X', 0, late), num('Target Y', 0, late), num('Target Z', 0, late)];
add('3D', 'Renderer', [
  ['renderer-3d', 'Renderer', 'render scene window preview texture view camera rootscene', 'Makes a picture of a 3D scene. The node shows it, and a double-click opens it larger. Without a lamp it brings its own light.', [ref('Scene', 'entity', { many: true }), ref('Camera', 'camera'), ref('Effects', 'effects'), col('Background', 0, 0, 0, { also: [] }), one('Opacity', 1, { ...share, ...late }), on], [...out('picture'), ...sides], [...size, pick('Edges', ['Automatic', 'Fast', 'Best'], late), pick('Resolution', ['Automatic', 'Full'], late)]],
]);
add('3D', 'Shapes', [
  ['box', 'Box', 'cube shape mesh', 'A box, in a 3D scene.', thing(num('Size X', 200, more0), num('Size Y', 200, more0), num('Size Z', 200, more0), num('Round', 0, { ...more0, ...late })), out('entity')],
  ['sphere', 'Sphere', 'ball globe shape mesh', 'A ball, in a 3D scene.', thing(num('Radius', 100, more0), one('Detail', 48, { min: 3, max: 128, ...late })), out('entity')],
  ['plane', 'Plane', 'quad ground floor wall card shape mesh', 'A flat rectangle: a ground or a wall.', thing(num('Width', 400, more0), num('Height', 400, more0), pick('Facing', ['Up', 'Front']), one('Detail', 1, { min: 1, max: 512, ...late })), out('entity')],
  ['cylinder', 'Cylinder', 'cone tube pipe shape mesh', 'A cylinder or a cone.', thing(num('Radius', 100, more0), num('Top', 100, more0), num('Height', 200, more0), one('Detail', 48, { min: 3, max: 128, ...late })), out('entity')],
  ['torus', 'Torus', 'ring donut shape mesh', 'A ring with a round tube, like a tyre.', thing(num('Radius', 100, more0), num('Thickness', 50, more0), num('Part', 1, { ...share, ...late }), one('Detail', 64, { min: 3, max: 256, ...late })), out('entity')],
  ['capsule', 'Capsule', 'pill shape mesh', 'A cylinder with round ends.', thing(num('Radius', 60, more0), num('Length', 160, more0)), out('entity')],
  ['quad', 'Quad', 'picture image film card billboard texture', 'A film or an image that stands in the 3D scene.', [move3, ref('Picture', 'picture'), num('Size', 400, more0), pick('Facing', ['Front', 'Up', 'Camera']), num('Opacity', 1, share), yes('Lit', false, late), on], out('entity')],
  ['text-3d', 'Text', 'words letters title font type', 'Words in the 3D scene, flat or thick.', thing({ name: 'Text', kind: 'text', value: 'Text', also: ['list'] }, num('Size', 100, more0), num('Depth', 0, more0), pick('Align', ['Middle', 'Left', 'Right'], late)), out('entity')],
  ['path-3d', 'Path', 'svg outline extrude shape logo icon mesh plate', 'A shape from an SVG path, in a 3D scene: flat, or thick like a plate.', thing({ name: 'SVG Path', kind: 'text', value: 'M0 -100 C40 -40 70 -5 70 35 A70 70 0 0 1 -70 35 C-70 -5 -40 -40 0 -100 Z M30 35 A30 30 0 1 0 -30 35 A30 30 0 1 0 30 35 Z', also: ['list'] }, num('Size', 0, more0), num('Depth', 30, more0)), out('entity')],
  ['curve-3d', 'Curve', 'line path tube spline wire', 'A smooth line through places, as a tube. Until lists arrive, you see a wave, and nobody else does.', [move3, num('X', 0), num('Y', 0), num('Z', 0), one('Thickness', 6, more0), yes('Closed', false), one('Part', 1, share), ref('Material', 'material'), on], out('entity')],
  ['model-file', 'ModelFile', 'gltf glb object mesh import load blender', 'A 3D model of the project, a glb file. When the model has a movement, Time plays it.', [move3, num('Size', 0, more0), one('Time', 0, { ...more0, unit: 's' }), ref('Material', 'material', late), yes('Shadow', true, late), on], out('entity'), [{ name: 'File', kind: 'content', value: null }, { name: 'Animation', kind: 'text', value: '' }]],
  ['axis-and-grid', 'AxisAndGrid', 'helper measure floor guide', 'Lines that show where things are: X red, Y green, Z blue. A square is 100 units.', [move3, one('Size', 1000, more0), on], out('entity')],
]);
add('3D', 'Group', [
  ['group-3d', 'Group', 'children parent scene together', 'Puts things together, so that one Transform moves them all.', [move3, ref('Entities', 'entity', { many: true }), on], out('entity')],
  ['touch-3d', 'Touchable', 'tap press pick mouse finger click interaction hittest hit test raycast multitouch touch hover drag button', 'Makes things of a 3D scene that a finger can touch, on the table or on a touch screen.', [ref('Entities', 'entity', { many: true }), on], [...out('entity'), ...touched]],
  ['model-parts', 'ModelParts', 'part piece select pick tap touch highlight name mesh object glb model explode submodel component', 'The parts of a model by their names: a finger selects one with a tap, or a wire says which. It lights up, and you learn its name and where it is.', [ref('Entities', 'entity', { many: true }), { name: 'Select', kind: 'text', value: '' }, { name: 'Clear', kind: 'event' }, { name: 'Words', kind: 'text', value: '', lines: true }, col('Colour', 1, 0.6, 0.1, { also: [] }), one('Glow', 0.35, more0), one('Others', 1, share), ref('Material', 'material', late), on], [...out('entity'), { name: 'Part', kind: 'text', value: '' }, { name: 'Text', kind: 'text', value: '' }, { name: 'Selected', kind: 'event' }, { name: 'Cleared', kind: 'event' }, one('X', 0), one('Y', 0), one('Z', 0), one('Size', 0), one('Which', -1, late), { name: 'Parts', kind: 'text', many: true, value: [], ...late }, { name: 'Answer', kind: 'list', value: [], ...late }]],
]);
add('3D', 'Points', [
  ['scatter', 'Scatter', 'points surface distribute faces sample random spread mesh from volume pointcloud attribute houdini geometry', 'Lays points on the surface of a shape or a model, evenly or where a picture is bright. CopyToPoints puts a thing on each.', [ref('Entities', 'entity', { many: true }), one('Count', 100, { min: 0, max: MAX_POINTS }), one('Seed', 0), one('Distance', 0, more0), one('Slope', 180, { min: 0, max: 180, unit: 'degrees' }), ref('Density', 'picture', late), num('Size', 1, { ...more0, ...late }), col('Colour', 1, 1, 1, late), one('Index', 0, late), on], [...out('points'), one('Found', 0), one('X', 0, late), one('Y', 0, late), one('Z', 0, late)]],
  ['copy-to-points', 'CopyToPoints', 'instance on points instancer instancing gpu graphics card many copies copy stamp clone duplicate attach trees grass houdini', 'Puts a copy of a thing on each point, standing on the surface: trees on a hill, stones on a ball.', [move3, ref('Entities', 'entity', { many: true }), { name: 'Points', kind: 'points', value: null, also: ['list', 'transform', 'point'] }, num('Size', 1, more0), one('Random Size', 0, share), num('Turn', 0, { unit: 'degrees' }), one('Random Turn', 0, share), num('Offset', 0, late), yes('Upright', false), yes('On Foot', true, late), pick('Choose', ['By chance', 'In turn'], late), one('Seed', 0, late), on], out('entity')],
  ['move-points', 'MovePoints', 'wind sway wave noise swirl swarm drift flutter breeze grass meadow gpu instancing animate motion jitter turbulence points push away repel attract magnet force part finger puck field', 'Moves points: wind, a wave, a swarm, or away from a finger. It goes between Scatter and CopyToPoints.', [{ name: 'Points', kind: 'points', value: null, also: ['list', 'transform', 'point'] }, pick('Move', ['Wind', 'Wave', 'Noise', 'Swirl', 'Lean Away', 'Push Away']), one('Amount', 20), one('Speed', 1), one('Scale', 400, { min: 1 }), one('Direction', 0, { unit: 'degrees', ...late }), one('Time', 0, { unit: 's' }), { name: 'Places', kind: 'transform', many: true, value: [], also: ['point', 'points'], ...late }, one('Reach', 200, { min: 1, ...late }), num('Strength', 1, late), one('Return', 1, { min: 0, max: 60, unit: 's', ...late }), on], out('points')],
  ['flock', 'Flock', 'boids fish shoal school swarm birds swim fly flight insects group animals steering separation alignment cohesion avoid flee attract follow agents crowd', 'A group that swims or flies together, like fish or birds. It goes round things, comes to a place and flees from another. CopyToPoints puts your model on each.', [one('Count', 100, { min: 0, max: MAX_FLOCK }), one('Length', 60, { min: 0.1 }), one('Speed', 200, more0), pick('Body', ['Fish', 'Eel', 'Stiff']), one('X', 0, late), one('Y', 0, late), one('Z', 0, late), one('Size X', 1200, more0), one('Size Y', 500, more0), one('Size Z', 600, more0), one('Together', 0.5, share), one('Apart', 0.5, share), one('Same Way', 0.5, share), one('Size Spread', 0.2, { min: 0, max: 0.9, ...late }), one('Shade Spread', 0.15, { ...share, ...late }), { name: 'Come To', kind: 'transform', many: true, value: [], also: ['point', 'points'] }, one('Come', 1, share), { name: 'Flee From', kind: 'transform', many: true, value: [], also: ['point', 'points'] }, one('Reach', 250, { min: 1, ...late }), { name: 'Obstacles', kind: 'transform', many: true, value: [], also: ['point', 'points'], ...late }, num('Radius', 100, { ...more0, ...late }), ref('Others', 'points', { many: true, ...late }), one('Seed', 0, late), { name: 'Reset', kind: 'event', ...late }, on], [...out('points'), one('Scared', 0), one('Arrived', 0), one('Restarts', 0, late)]],
  ['particle-system', 'ParticleSystem', 'particles emitter dust snow rain fire smoke sparks bubbles plankton spores pollen confetti stream flow turbulence curl gpu ambient burst explosion fountain vapour', 'Many small things that are born, drift and go: dust, snow, plankton, bubbles, sparks, or a stream from one thing to another. Entity gives soft dots or small pictures. Points gives the places for CopyToPoints, so that models drift.', [{ name: 'From', kind: 'transform', many: true, value: null, also: ['point', 'points'] }, { name: 'To', kind: 'transform', many: true, value: null, also: ['point', 'points'] }, one('Count', 500, { min: 0, max: MAX_PARTICLES }), one('Life', 8, { min: 0.05, max: 3600, unit: 's' }), { name: 'Burst', kind: 'event' }, one('Burst Count', 50, { min: 0, max: 20_000 }), one('Speed', 10, more0), one('Drift X', 0), one('Drift Y', 0), one('Drift Z', 0), one('Turbulence', 20, more0), one('Size', 6, more0), col('Colour', 1), one('Opacity', 0.7, share), one('Density', 1, share),
    one('X', 0, late), one('Y', 0, late), one('Z', 0, late), one('Size X', 1000, { ...more0, ...late }), one('Size Y', 600, { ...more0, ...late }), one('Size Z', 600, { ...more0, ...late }), yes('Stay In Space', true, late), one('Life Spread', 0.3, { min: 0, max: 0.9, ...late }), one('Seed', 0, late), one('Width', 10, { ...more0, ...late }), one('Bow', 0.2, { min: -4, max: 4, ...late }), one('Spread', 180, { min: 0, max: 180, unit: 'degrees', ...late }), one('Gravity', 0, late), one('Scale', 300, { min: 1, ...late }),
    { name: 'Come To', kind: 'transform', many: true, value: [], also: ['point', 'points'], ...late }, one('Pull', 100, { ...more0, ...late }), yes('Vanish There', false, late), { name: 'Flee From', kind: 'transform', many: true, value: [], also: ['point', 'points'], ...late }, one('Push', 200, { ...more0, ...late }), one('Reach', 250, { min: 1, ...late }), { name: 'Obstacles', kind: 'transform', many: true, value: [], also: ['point', 'points'], ...late }, num('Radius', 100, { ...more0, ...late }), one('Floor', -100_000, late),
    pick('Colours', ['One each', 'Through life'], late), one('End Size', 1, { min: 0, max: 100, ...late }), one('Size Spread', 0.4, { min: 0, max: 0.9, ...late }), one('Fade', 0.2, { min: 0, max: 0.5, ...late }), one('Softness', 0.7, { ...share, ...late }), pick('Blend', ['Cover', 'Light'], late), ref('Picture', 'picture', late), one('Columns', 1, { min: 1, max: 64, ...late }), one('Rows', 1, { min: 1, max: 64, ...late }), pick('Frames', ['One each', 'Through life'], late), one('Turn', 0, { unit: 'degrees', ...late }), on], [...out('entity'), ...out('points'), one('Bursts', 0, late)]],
  ['touch-places', 'TouchPlaces', 'finger puck surface hit raycast pick project ground touch mouse world', 'Tells where on a thing of a 3D scene the fingers are, also behind grass. MovePoints pushes the copies away from there.', [ref('Entities', 'entity', { many: true }), yes('Fingers', true, late), { name: 'Points', kind: 'point', many: true, value: [], ...late }, pick('Units', ['Millimetres', 'Picture'], late), on], [...out('entity'), { name: 'Places', kind: 'transform', many: true, value: [] }, one('Count', 0), one('X', 0, late), one('Y', 0, late), one('Z', 0, late)]],
]);
add('3D', 'Material', [
  ['colour-material', 'ColourMaterial', 'flat unlit plain', 'One plain colour. Light and shadow do not change it.', [col('Colour', 1), num('Opacity', 1, share), yes('Wireframe', false, late)], out('material')],
  ['pbr-material', 'PBRMaterial', 'metal rough shiny plastic glow texture surface normal', 'A surface as in the real world: metal, plastic, stone. It can glow and carry pictures.', [col('Colour', 0.8), num('Metalness', 0, share), num('Roughness', 0.5, share), num('Opacity', 1, share), col('Glow', 0), num('Glow Amount', 1, { ...more0, ...late }), ref('Picture', 'picture'), ref('Normal Map', 'picture', late), ref('Roughness Map', 'picture', late), ref('Metalness Map', 'picture', late), ref('Shade Map', 'picture', late), one('Relief', 1, { min: 0, max: 10, ...late }), one('Repeat', 1, { min: 0.01, ...late }), yes('Both Sides', false, late), yes('Wireframe', false, late)], out('material')],
  ['glass-material', 'GlassMaterial', 'transparent water crystal refraction', 'Glass or water: one sees through it, bent.', [col('Colour', 1), num('Roughness', 0, share), one('Bend', 1.5, { min: 1, max: 2.33 }), one('Thickness', 50, more0)], out('material')],
  ['shader-material', 'ShaderMaterial', 'glsl code displacement surface custom', 'Your own surface, written in GLSL. Its uniforms become inputs. Double-click the node to open the code.', [], out('material'), [{ name: 'Code', kind: 'text', value: '', lines: true }]],
]);
add('3D', 'Light', [
  ['directional-light', 'DirectionalLight', 'sun shadow', 'Light from far away, like the sun. It goes from its place towards the target.', lamp(...spot, ...aim, yes('Shadow', true), pick('Shadow Detail', ['Normal', 'Fine'], late), one('Shadow Softness', 0.3, { ...share, ...late }), one('Shadow Area', 0, { ...more0, ...late })), out('entity')],
  ['point-light', 'PointLight', 'lamp bulb', 'Light from one place in all directions, like a bulb.', lamp(...spot, num('Radius', 1500, more0), yes('Shadow', false, late)), out('entity')],
  ['spot-light', 'SpotLight', 'lamp cone stage', 'A cone of light from its place towards the target. It can throw a picture, like a slide.', lamp(...spot, ...aim, num('Angle', 40, { min: 1, max: 160, unit: 'degrees' }), num('Softness', 0.3, share), num('Radius', 3000, { ...more0, ...late }), yes('Shadow', true), ref('Picture', 'picture', late)), out('entity')],
  ['ambient-light', 'AmbientLight', 'fill everywhere', 'The same light everywhere, without shadows.', [col('Sky', 1, 1, 1, { also: [] }), col('Ground', 0.4, 0.4, 0.5, { also: [] }), one('Intensity', 0.6, more0), on], out('entity')],
  ['skybox-light', 'SkyboxLight', 'hdri hdr environment reflection panorama background sun sky photo real blend mix crossfade weather day evening mood', 'Light and reflections from a panorama, all around the scene. A sky as an hdr file brings its own sun, with shadows.', [ref('Picture', 'picture'), one('Intensity', 1, more0), one('Turn', 0, { unit: 'degrees' }), yes('Background', false), one('Blur', 0, share), yes('Sun', true, late), one('Mix', 0, { min: 0, max: 2 }), one('Turn 2', 0, { unit: 'degrees', ...late }), one('Turn 3', 0, { unit: 'degrees', ...late }), on], out('entity'), [{ name: 'File', kind: 'content', value: null, optional: true }, { name: 'File 2', kind: 'content', value: null, optional: true }, { name: 'File 3', kind: 'content', value: null, optional: true }]],
  ['fog', 'Fog', 'haze mist depth', 'Things far away fade into one colour.', [col('Colour', 0, 0, 0, { also: [] }), one('Near', 800, more0), one('Far', 3000, more0), yes('From Sky', false, late), on], out('entity')],
]);
add('3D', 'Water', [
  ['sea-3d', 'Sea', 'water ocean lake harbour harbor river pool aquarium underwater under waterline surface wave waves float boat ship fish caustics rays split cut section', 'Water in a 3D scene, cut open like an aquarium: the surface from above, the line at the glass, and the inside. A Stopwatch on Time moves it.', [pick('Look', ['Real', 'Drawn']), one('Level', 0), one('Wave Height', 30, { min: 0, max: 1000 }), one('Scale', 300, { min: 10, max: 10000 }), one('Time', 0, { unit: 's' }), one('Speed', 1, { min: 0, max: 10, ...late }), one('Direction', 0, { unit: 'degrees', ...late }), one('Ripples', 0.5, { ...share, ...late }), col('Colour', 0.21, 0.41, 0.4, { also: [] }), col('Deep', 0.05, 0.17, 0.2, { also: [] }), col('Sky', 0.8, 0.92, 0.97, { also: [], ...late }), one('Clear', 500, { min: 10, max: 100000 }), one('Richness', 1, share), one('Cut', 0), one('Left', -100000, late), one('Right', 100000, late), one('Line Width', 8, { min: 0, max: 200 }), one('Bend', 1, { min: 0, max: 4 }), one('Rays', 0.5, share), one('Light Net', 0.5, share), one('Foam', 0.5, { ...share, ...late }), one('Specks', 0.5, { ...share, ...late }), one('Drops', 0, { ...share, ...late }), one('Dark', 0, { ...share, ...late }), { name: 'Places', kind: 'transform', many: true, value: [], also: ['point'] }, one('Lean', 0.6, { ...share, ...late }), on], [...out('entity'), { name: 'Afloat', kind: 'transform', many: true, value: [] }]],
  ['foam-ring', 'FoamRing', 'foam froth white water splash surf around pile pillar post rock island wind turbine pier contact collar', 'White water around what stands in a Sea: a pile, a rock, a pier. Give it the same places as the thing.', [move3, num('Radius', 50, more0), num('Width', 30, more0), num('Streak', 150, more0), num('Amount', 0.8, share), on], out('entity')],
  ['wake', 'Wake', 'foam boat ship ferry trail track white water behind bow stern speed kelvin', 'The white track of a boat on a Sea. Wire the Afloat of the Sea here, as for the boat.', [move3, num('Length', 600, more0), num('Width', 80, more0), num('Spread', 0.3, { ...share, ...late }), num('Amount', 0.8, share), on], out('entity')],
  ['foam-patch', 'FoamPatch', 'foam froth scum white water float drift surf patch slick', 'Foam that floats on a Sea as a patch with a torn edge.', [move3, num('Size X', 300, more0), num('Size Z', 200, more0), num('Amount', 0.6, share), on], out('entity')],
]);
add('3D', 'Camera', [
  ['camera', 'Camera', 'look view perspective orthographic', 'From where one looks at the scene, and to which place.', [one('X', 0), one('Y', 300), one('Z', 1200), one('Target X', 0), one('Target Y', 0), one('Target Z', 0), one('Angle', 45, { min: 1, max: 160, unit: 'degrees' }), yes('Flat', false), one('Roll', 0, { unit: 'degrees', ...late }), one('Shift X', 0, { min: -2, max: 2, ...late }), one('Shift Y', 0, { min: -2, max: 2, ...late })], out('camera')],
  ['orbit-camera', 'OrbitCamera', 'turn around view rotate', 'A camera that goes around a target. An LFO on Yaw turns it slowly.', [one('Yaw', 0, { unit: 'turns' }), one('Pitch', 0.05, { min: -0.25, max: 0.25, unit: 'turns' }), one('Distance', 1200, { min: 1 }), one('Target X', 0, late), one('Target Y', 0, late), one('Target Z', 0, late), one('Angle', 45, { min: 1, max: 160, unit: 'degrees' })], out('camera')],
  ['world-to-screen', 'WorldToScreen', 'project projection unproject label pointer ring marker follow tag annotation callout track hud overlay in picture 3d to 2d', 'Tells where a place of a 3D scene is in the picture, so that a ring, a line or a word of a Renderer (2D) stands on an animal. Wire the Camera of the Renderer, and the same Points.', [{ name: 'Points', kind: 'transform', many: true, value: [], also: ['point', 'points'] }, ref('Camera', 'camera'), one('Ratio', 1.7778, { min: 0.01, max: 100 }), { name: 'Transform', kind: 'transform', value: null, ...late }, one('Count', 16, { min: 0, max: 64, ...late })], [{ name: 'At', kind: 'point', many: true, value: [] }, { name: 'Seen', kind: 'switch', many: true, value: [] }, { name: 'Scale', kind: 'number', many: true, value: [] }, { name: 'Distance', kind: 'number', many: true, value: [], ...late }]],
]);
add('3D', 'Effects', [
  ['effects', 'Effects', 'postfx bloom glow vignette depth of field tone grain look film photo real occlusion white balance', 'Changes the finished picture of a Renderer: light as on a film, bright things glow, far things are blurred, corners are darker.', [one('Exposure', 1, more0), one('Bloom', 0, share), one('Bloom From', 0.8, more0), one('Focus', 0, { ...more0, unit: 'away' }), one('Blur', 0, share), one('Vignette', 0, share), one('Grain', 0, share), one('Contrast', 1, { min: 0, max: 2 }), one('Saturation', 1, { min: 0, max: 2 }), pick('Tone', ['Neutral', 'Film'], late), one('Warmth', 0, { min: -1, max: 1, ...late }), one('Shade', 0, { ...share, ...late }), one('Shade Size', 60, { min: 1, ...late }), yes('Blur Clear', false, late)], out('effects')],
]);

// ── 2D ── 0, 0 is the middle, x right, y down, 1000 units are the height of the picture: as Transform (SRT) counts on a screen.
const flat = (...own: PinSpec[]): PinSpec[] => [move, ...own, ref('Paint', 'paint', { many: true }), on];
const wh = [num('Width', 300, more0), num('Height', 200, more0)];
add('2D', 'Renderer', [
  ['renderer-2d', 'Renderer', 'render canvas window preview draw sheet view', 'Makes a picture of 2D drawings. The node shows it, and a double-click opens it larger. Wire its outputs Width and Height back to your drawings, and they also fit an upright screen.', [ref('Layers', 'layer', { many: true }), col('Background', 0, 0, 0, { also: [] }), yes('Transparent', true), yes('Clear', true, late), on], [...out('picture'), ...sides], size],
]);
// *TrackingPicture* (tracking-picture.ts). It stands in the category Tracking and not in 2D: it hears the sensor (shelves.ts).
add('2D', 'To see', [
  ['tracking-picture', 'TrackingPicture', 'blobs dots markers trail comet tail tracking view show people visualise debug ids floor wall hands', 'A finished picture of everybody a sensor sees. Each has a dot in a colour of their own, a tail, and an arrow for the way they walk.', [ref('Behind', 'picture'), one('Radius', 40, more0), one('Seconds', 1.2, { min: 0, max: 60, unit: 's' }), col('Colour', 1), one('Opacity', 1, { ...share, ...late }), on], out('picture'), [{ name: 'Where', kind: 'text', value: '' }, pick('Colours', ['One for each', 'One for all']), yes('Numbers', false), yes('Arrow'), ...size]],
]);
add('2D', 'Shapes', [
  ['rectangle', 'Rectangle', 'square box shape', 'A rectangle, with sharp or round corners.', flat(at('At'), ...wh, num('Round', 0, more0)), out('layer')],
  ['circle', 'Circle', 'ellipse dot disc shape', 'A circle.', flat(at('At'), num('Radius', 100, more0)), out('layer')],
  ['arc', 'Arc', 'pie segment ring donut part gauge', 'A part of a ring, or a slice of a pie, clockwise from the top.', flat(at('At'), num('Radius', 200, more0), num('Inside', 150, more0), num('From', 0, { unit: 'turns' }), num('To', 0.75, { unit: 'turns' })), out('layer')],
  ['line', 'Line', 'stroke connect', 'A straight line between two points. A Stroke on Paint says how thick it is.', flat(at('From', { value: { x: -150, y: 0 } }), at('To', { value: { x: 150, y: 0 } })), out('layer')],
  ['polygon', 'Polygon', 'points path shape curve polyline', 'A shape through a list of points, with corners or as a curve.', flat({ name: 'Points', kind: 'list', value: [{ x: 0, y: -150 }, { x: 150, y: 110 }, { x: -150, y: 110 }] }, yes('Closed', true), one('Smooth', 0, share)), out('layer')],
  ['star', 'Star', 'polygon triangle hexagon spikes shape', 'A star, or a regular shape: Inside 1 and 3 spikes is a triangle.', flat(at('At'), num('Radius', 150, more0), num('Inside', 0.5, share), one('Spikes', 5, { min: 3, max: 200 })), out('layer')],
  ['points', 'Points', 'dots particles plot', 'A dot at each point of a list. Lists on Size and on the paint give each dot its own.', flat({ name: 'Points', kind: 'list', value: [{ x: -100, y: 0 }, { x: 0, y: 0 }, { x: 100, y: 0 }] }, num('Size', 20, more0), pick('Shape', ['Round', 'Square'], late)), out('layer')],
  ['path', 'Path', 'svg curve shape draw logo', 'A shape from a drawing program, as an SVG path. With Part it draws itself.', flat({ name: 'SVG Path', kind: 'text', value: 'M-100 0 C-50 -100 50 100 100 0' }, one('Part', 1, share)), out('layer')],
  ['svg-file', 'SVGFile', 'svg vector drawing illustration icon logo artwork graphic symbol illustrator inkscape figma affinity import load parts', 'A drawing from a drawing program, an SVG file. It is sharp at every size and keeps its colours. Part Name shows one part of it, and with Part it draws itself.', [move, { name: 'Part Name', kind: 'text', value: '' }, num('Size', 400, more0), one('Part', 1, share), { name: 'Colour', kind: 'colour', value: null, also: ['list'] }, num('Opacity', 1, share), on], [...out('layer'), { name: 'Names', kind: 'text', many: true, value: [] }, one('Width', 0), one('Height', 0)], [{ name: 'File', kind: 'content', value: null }]],
  ['text-2d', 'Text', 'words letters title font type write', 'Words on the sheet, in one line or several. 0, 0 is its middle, its height 1000. Part: letter by letter, as a typewriter.', [move, at('At'), { name: 'Text', kind: 'text', value: 'Text', lines: true, also: ['list'] }, num('Size', 80, more0), num('Break', 0, { ...more0, ...late }), num('Part', 1, { ...share, ...late }), pick('Align', ['Middle', 'Left', 'Right']), ref('Paint', 'paint', { many: true }), on], out('layer'), [{ name: 'Font', kind: 'text', value: '' }, yes('Bold', false), yes('Italic', false)]],
  ['draw-picture', 'DrawPicture', 'image film photo texture sprite', 'A picture on the sheet: an image, a film, a shader or another Renderer.', [move, ref('Picture', 'picture'), at('At'), num('Height', 400, more0), num('Opacity', 1, share), on], out('layer')],
  ['qr-code', 'QRCode', 'qr barcode code phone link url address website scan camera smartphone ticket download', 'A code that a phone reads with its camera, and then opens a page. Write in words beside it what will open.', flat(at('At'), { name: 'Text', kind: 'text', value: 'https://example.org', also: ['list'] }, num('Size', 200, more0), yes('Ground', true)), [...out('layer'), yes('Fits', true, late)]],
]);
add('2D', 'Group', [
  ['group-2d', 'Group', 'layers together order', 'Puts drawings over each other, so that one Transform moves them all.', [move, ref('Layers', 'layer', { many: true }), one('Opacity', 1, share), pick('Mix', ['Over', 'Add', 'Multiply', 'Screen', 'Difference'], late), on], out('layer')],
  ['mask-2d', 'Mask', 'clip cut hole stencil', 'Shows drawings only inside of another shape.', [ref('Layers', 'layer', { many: true }), ref('Mask', 'layer'), yes('Invert', false), on], out('layer')],
  ['touch-2d', 'Touchable', 'tap press pick mouse finger click interaction hittest hit test raycast multitouch touch hover drag button', 'Makes drawings that a finger can touch.', [ref('Layers', 'layer', { many: true }), on], [...out('layer'), ...touched]],
]);
add('2D', 'Paint', [
  ['fill-paint', 'Fill', 'colour paint inside', 'Fills a shape with one colour.', [col('Colour', 1), num('Opacity', 1, share)], out('paint')],
  ['stroke', 'Stroke', 'line outline border contour dash', 'Draws the outline of a shape. Wire a Fill too, and both are drawn.', [col('Colour', 1), num('Width', 6, more0), num('Opacity', 1, share), one('Dash', 0, { ...more0, ...late }), one('Dash Phase', 0, { unit: 'turns', ...late }), pick('Ends', ['Round', 'Flat'], late)], out('paint')],
  ['gradient-paint', 'GradientPaint', 'linear radial colour fade', 'Fills a shape with two colours that go softly into each other.', [col('From', 1), col('To', 0), pick('Kind', ['Linear', 'Radial', 'Around']), one('Angle', 0, { unit: 'degrees' }), num('Opacity', 1, share)], out('paint')],
  ['soft', 'Soft', 'blur glow shadow neon', 'Makes a paint soft, lets it glow, or gives it a shadow.', [ref('Paint', 'paint'), one('Blur', 0, more0), one('Glow', 0, more0), one('Shadow', 0, more0), { name: 'Shadow At', kind: 'point', value: { x: 10, y: 10 }, ...late }], out('paint')],
]);

// ── Shaders ── a picture computed for each pixel. Sources need nothing, filters change a picture, mixers join two.
const fx = (...own: PinSpec[]): PinSpec[] => [ref('Picture', 'picture'), ...own], two = (...own: PinSpec[]): PinSpec[] => [ref('Picture', 'picture'), ref('Picture 2', 'picture'), one('Fader', 0.5, share), ...own];
const time = one('Time', 0, { unit: 's' }), c0 = (n: string, r: number, g = r, b = r) => col(n, r, g, b, { also: [] }), amount = one('Amount', 1, share), both = { min: -1, max: 1 };
/** Where the middle of an effect is: in units, y down, as At in 2D. */
const here: PinSpec = { name: 'At', kind: 'point', value: { x: 0, y: 0 } };
add('Shader', 'Yours', [
  ['shader', 'Shader', 'glsl code texturefx custom fragment pixel shadertoy', 'Your own picture, written in GLSL. Its uniforms become inputs, also pictures. Double-click the node to open its code or its nodes.', [], [...out('picture'), ...sides], [...size, { name: 'Code', kind: 'text', value: '', lines: true }]],
]);
add('Shader', 'Sources', [
  ['noise-fx', 'Noise', 'clouds perlin simplex fractal smoke source', 'Soft clouds in two colours. A Stopwatch on Time moves them.', [time, one('Scale', 4, more0), one('Detail', 5, { min: 1, max: 8 }), c0('Colour A', 0), c0('Colour B', 1)], out('picture'), size],
  ['cells-fx', 'Cells', 'voronoi bubbles worley stones source', 'A pattern of cells that touch, like dried ground or bubbles. A Stopwatch on Time moves them.', [time, one('Scale', 8, more0), one('Edge', 0.1, share), c0('Colour A', 0), c0('Colour B', 1)], out('picture'), size],
  ['gradient-fx', 'Gradient', 'ramp fade background source', 'A picture that goes softly from one colour to another.', [c0('From', 0), c0('To', 1), pick('Kind', ['Linear', 'Radial', 'Around']), one('Angle', 0, { unit: 'degrees' })], out('picture'), size],
  ['checkerboard-fx', 'Checkerboard', 'pattern grid squares test source', 'Squares in two colours, for tests and patterns.', [one('Count', 8, { min: 1 }), c0('Colour A', 0), c0('Colour B', 1)], out('picture'), size],
  ['stripes-fx', 'Stripes', 'lines bars pattern wave source', 'Stripes in two colours, sharp or soft. An LFO on Phase lets them run.', [one('Count', 10, more0), one('Phase', 0, { unit: 'turns' }), one('Angle', 0, { unit: 'degrees' }), one('Soft', 0, share), c0('Colour A', 0), c0('Colour B', 1)], out('picture'), size],
  ['plasma-fx', 'Plasma', 'waves liquid colours psychedelic source', 'Three colours that flow into each other. A Stopwatch on Time moves them.', [time, one('Scale', 3, more0), c0('Colour A', 0.1, 0.2, 0.9), c0('Colour B', 0.9, 0.1, 0.5), c0('Colour C', 1, 0.8, 0.3)], out('picture'), size],
  ['water-fx', 'Water', 'sea caustics ripple waves source', 'Light on moving water. A Stopwatch on Time moves it.', [time, one('Scale', 4, more0), one('Bright', 1, more0), c0('Colour', 0, 0.35, 0.5)], out('picture'), size],
  ['halo-fx', 'Halo', 'ring glow light lamp aura circle source', 'A ring of light, with nothing behind it. With a Radius of 0 it is one soft lamp.', [here, one('Radius', 250, more0), one('Thickness', 20, more0), one('Soft', 150, more0), c0('Colour', 1, 0.8, 0.45)], out('picture'), size],
  ['tunnel-fx', 'Tunnel', 'tunnels fly corridor hole depth demo source', 'One flies through a tunnel of squares, or of a picture. A Stopwatch on Time starts the flight.', [time, pick('Shape', ['Round', 'Square']), one('Count', 12, { min: 2, max: 200 }), one('Twist', 0, { min: -2, max: 2 }), c0('Colour A', 0.02, 0.03, 0.1), c0('Colour B', 0.3, 0.75, 1), ref('Picture', 'picture', late)], out('picture'), size],
]);
add('Shader', 'Colour', [
  ['colour-fx', 'ColourAdjust', 'brightness contrast saturation hue grade temperature warm cold vibrance hsl color filter', 'Changes how bright, how hard and how colourful a picture is.', fx(one('Brightness', 0, { min: -1, max: 1 }), one('Contrast', 1, { min: 0, max: 3 }), one('Saturation', 1, { min: 0, max: 3 }), one('Hue', 0, { unit: 'turns' }), one('Temperature', 0, { ...both, ...late }), one('Vibrance', 0, { ...both, ...late })), out('picture')],
  ['levels-fx', 'Levels', 'black white gamma contrast exposure grade curves filter', 'Says which brightness becomes black and which becomes white. So a pale picture gets strong.', fx(one('Black', 0, share), one('White', 1, share), one('Middle', 1, { min: 0.1, max: 5 }), one('Darkest', 0, { ...share, ...late }), one('Brightest', 1, { ...share, ...late })), out('picture')],
  ['map-colour-fx', 'MapColour', 'duotone tint palette gradient map lut colorize grayscale filter', 'Gives a picture two new colours: one for its dark parts, one for its bright parts.', fx(c0('Dark', 0), c0('Bright', 1), amount, ref('Palette', 'picture', late)), out('picture')],
  ['invert-fx', 'Invert', 'negative opposite reverse filter', 'Turns a picture into its negative: dark becomes bright, and each colour its opposite.', fx(amount), out('picture')],
  ['threshold-fx', 'Threshold', 'black white cut filter', 'Makes a picture black and white, without grey.', fx(one('Level', 0.5, share), one('Soft', 0.02, share)), out('picture')],
  ['posterize-fx', 'Posterize', 'steps quantize reduce poster cartoon flat colours filter', 'Leaves only a few steps of each colour, as on a printed poster.', fx(one('Steps', 4, { min: 2, max: 32 }), pick('Kind', ['Each colour', 'Brightness'])), out('picture')],
  ['key-fx', 'Key', 'green screen chroma luma keying transparent cut filter', 'Removes one colour from a picture, like a green wall behind a person. One sees through there. Dark and bright green both go.', fx(c0('Colour', 0, 1, 0), one('Range', 0.3, share), one('Soft', 0.1, share), pick('By', ['Colour', 'Bright', 'Dark'], late)), out('picture')],
]);
add('Shader', 'Blur', [
  ['blur-fx', 'Blur', 'soft gaussian filter', 'Makes a picture soft, as if it was out of focus.', fx(one('Strength', 0.2, share)), out('picture')],
  ['directional-blur-fx', 'DirectionalBlur', 'motion speed movement linear soft streak filter', 'Makes a picture soft in one direction, as if it moved fast.', fx(one('Length', 100, { min: 0, max: 1000 }), one('Angle', 0, { unit: 'degrees' })), out('picture')],
  ['radial-blur-fx', 'RadialBlur', 'zoom spin rays speed soft filter', 'Makes a picture soft away from a place, or around it.', fx(one('Strength', 0.2, share), pick('Kind', ['Zoom', 'Turn']), here), out('picture')],
  ['glow-fx', 'Glow', 'bloom light filter', 'Lets the bright parts of a picture shine.', fx(one('Strength', 0.3, share), one('From', 0.6, share), amount), out('picture')],
]);
add('Shader', 'Edges', [
  ['edge-fx', 'Edge', 'outline contour filter', 'Draws the edges in a picture as lines.', fx(one('Width', 2, more0), amount), out('picture')],
  ['sharpen-fx', 'Sharpen', 'unsharp mask crisp clear detail filter', 'Makes the fine parts of a soft picture clearer.', fx(one('Strength', 2, { min: 0, max: 5 }), one('Radius', 6, { min: 0.5, max: 20 })), out('picture')],
  ['emboss-fx', 'Emboss', 'relief bump stone coin filter', 'Shows a picture as if it was pressed into grey paper, with light from one side.', fx(one('Strength', 2, { min: 0, max: 5 }), one('Width', 5, { min: 0.5, max: 50 }), one('Angle', 45, { unit: 'degrees' }), amount), out('picture')],
  ['dilate-fx', 'Dilate', 'erode grow shrink thick thin morphology outline filter', 'Lets the bright parts of a picture grow. With a Size below 0 they shrink.', fx(one('Size', 12, { min: -50, max: 50 })), out('picture')],
  ['drop-shadow-fx', 'DropShadow', 'shade depth behind cutout filter', 'Lays a soft shadow behind a picture that has transparent parts, like words or a cut-out person.', fx({ name: 'Shadow At', kind: 'point', value: { x: 15, y: 15 } }, one('Blur', 15, { min: 0, max: 200 }), one('Opacity', 0.6, share), c0('Colour', 0)), out('picture')],
]);
add('Shader', 'Look', [
  ['pixelate-fx', 'Pixelate', 'mosaic blocks filter', 'Makes a picture of large pixels.', fx(one('Count', 40, { min: 1 })), out('picture')],
  ['hexagonize-fx', 'Hexagonize', 'hexagon honeycomb mosaic cells filter', 'Makes a picture of large hexagons, like a honeycomb.', fx(one('Count', 30, { min: 1, max: 400 }), one('Gap', 0, share), c0('Colour', 0)), out('picture')],
  ['led-panel-fx', 'LEDPanel', 'led wall dots matrix pixels screen display filter', 'Shows a picture as a wall of round lamps, seen from near.', fx(one('Count', 48, { min: 1, max: 400 }), one('Size', 0.8, share), pick('Shape', ['Round', 'Square']), c0('Colour', 0.03)), out('picture')],
  ['halftone-fx', 'Halftone', 'print newspaper dots comic raster cmyk screen filter', 'Prints a picture with dots, as in a newspaper: dark parts have large dots.', fx(one('Count', 80, { min: 2, max: 600 }), pick('Kind', ['Colours', 'Two colours']), one('Angle', 45, { unit: 'degrees' }), c0('Dark', 0), c0('Bright', 1)), out('picture')],
  ['dither-fx', 'Dither', 'bayer retro old computer 8bit pixel pattern filter', 'Mixes a few colours in a fine pattern of squares, as old computers did.', fx(one('Count', 216, { min: 4, max: 2160 }), one('Steps', 2, { min: 2, max: 16 }), pick('Kind', ['Colours', 'Two colours']), c0('Dark', 0), c0('Bright', 1)), out('picture')],
  ['ascii-fx', 'ASCII', 'text letters characters terminal matrix code filter', 'Writes a picture with letters and signs, as on an old terminal.', fx(one('Count', 45, { min: 4, max: 200 }), yes('Colours'), c0('Ink', 0.2, 1, 0.4), c0('Behind', 0)), out('picture')],
  ['crt-fx', 'CRT', 'scanline scanlines tv television monitor tube old retro vhs filter', 'Shows a picture as on an old television: lines, small colour dots and bent glass.', fx(one('Lines', 200, { min: 10, max: 1080 }), one('Strength', 0.6, share), one('Dots', 0.35, share), one('Bend', 0.2, share)), out('picture')],
  ['grain-fx', 'Grain', 'film noise dust analog filter', 'Lays fine grain over a picture, as on film. A Stopwatch on Time lets it dance.', fx(time, one('Amount', 0.6, share), one('Size', 4, { min: 0.5, max: 50 }), one('Coloured', 0, share)), out('picture')],
  ['vignette-fx', 'Vignette', 'dark corners edge frame lens lomo filter', 'Makes the corners of a picture darker, so one looks to the middle.', fx(one('Amount', 0.8, share), one('From', 0.4, share), c0('Colour', 0)), out('picture')],
  ['glitch-fx', 'Glitch', 'broken error signal disturb datamosh digital filter', 'Breaks a picture like a bad signal. A Stopwatch on Time makes new faults all the time.', fx(time, one('Strength', 0.5, share), one('Count', 24, { min: 2, max: 200 })), out('picture')],
  ['shift-rgb-fx', 'ShiftRGB', 'chromatic aberration glitch filter', 'Pulls the red and the blue of a picture apart, like a broken screen.', fx(one('Amount', 0.01, share), one('Angle', 0, { unit: 'degrees' })), out('picture')],
  ['oil-paint-fx', 'OilPaint', 'kuwahara painting brush watercolour paint art filter', 'Makes flat strokes of colour, as in an oil painting. Borders stay sharp. A very smooth picture hardly changes: put a Grain before it.', fx(one('Size', 24, { min: 0, max: 30 })), out('picture')],
]);
add('Shader', 'Shape', [
  ['transform-fx', 'Crop', 'zoom tile repeat move cut filter', 'Shows a part of a picture larger, turned, or many times.', fx(one('X', 0), one('Y', 0), one('Zoom', 1, { min: 0.001 }), one('Turn', 0, { unit: 'degrees' }), pick('Outside', ['Empty', 'Repeat', 'Mirror'])), out('picture')],
  ['tiles-fx', 'Tiles', 'repeat grid many copies bricks wallpaper filter', 'Shows the picture many times, in columns and rows, also like bricks.', fx(one('Columns', 3, { min: 1, max: 100 }), one('Rows', 3, { min: 1, max: 100 }), one('Shift', 0, share), yes('Mirror', false), one('Gap', 0, { min: 0, max: 500 })), out('picture')],
  ['mirror-fx', 'Mirror', 'reflect symmetry flip half filter', 'Shows one half of a picture again on the other side, as in a mirror.', fx(one('Angle', 0, { unit: 'degrees' }), here, yes('Both Ways', false)), out('picture')],
  ['kaleidoscope-fx', 'Kaleidoscope', 'mirror symmetry filter', 'Mirrors a slice of the picture around the middle, again and again.', fx(one('Slices', 6, { min: 1, max: 64 }), one('Turn', 0, { unit: 'turns' }), one('Zoom', 1, { min: 0.01 })), out('picture')],
  ['twirl-fx', 'Twirl', 'swirl vortex spiral whirl distort filter', 'Turns the middle of a picture more than its border, like water that runs off.', fx(one('Turn', 0.25, { unit: 'turns' }), one('Radius', 500, { min: 1 }), here), out('picture')],
  ['ripple-fx', 'Ripple', 'waves rings water drop distort filter', 'Bends a picture in rings, as when a drop falls into water. An LFO on Phase lets them run.', fx(one('Phase', 0, { unit: 'turns' }), one('Height', 15, { min: 0, max: 200 }), one('Length', 120, { min: 5 }), here), out('picture')],
  ['bulge-fx', 'Bulge', 'magnify pinch lens zoom ball distort filter', 'Makes one place of a picture larger, as under a magnifying glass. Below 0 it is pulled together.', fx(one('Amount', 0.5, both), one('Radius', 400, { min: 1 }), here), out('picture')],
  ['lens-fx', 'Lens', 'undistort barrel pincushion fisheye wide angle straighten camera filter', 'Bends a picture like a lens. Below 0 it straightens the bent lines of a wide camera.', fx(one('Amount', 0.4, both), yes('Fill')), out('picture')],
  ['polar-fx', 'PolarCoordinates', 'polar cartesian circle ring planet round unroll filter', 'Bends a picture into a disc, or unrolls a disc into a strip.', fx(pick('Kind', ['Bend', 'Unroll']), one('Turn', 0, { unit: 'turns' }), one('Radius', 500, { min: 1 })), out('picture')],
  ['displace-fx', 'Displace', 'distort bend warp heat filter', 'Bends a picture with another one: where Map is bright, the pixels are pushed.', [ref('Picture', 'picture'), ref('Map', 'picture'), one('X', 100), one('Y', 100)], out('picture')],
]);
add('Shader', 'Mix', [
  ['blend-fx', 'Blend', 'mix add multiply screen layer mixer', 'Lays a second picture over the first one.', two(pick('Mode', ['Normal', 'Add', 'Multiply', 'Screen', 'Overlay', 'Difference', 'Lighten', 'Darken'])), out('picture')],
  ['mask-fx', 'Mask', 'alpha matte cut mixer', 'Shows a picture only where another one is bright.', [ref('Picture', 'picture'), ref('Mask', 'picture'), yes('Invert', false)], out('picture')],
  ['dissolve-fx', 'Dissolve', 'transition noise crossfade wipe mixer', 'Changes from one picture to another in spots. An Animator on Fader does it once.', two(one('Scale', 6, more0), one('Soft', 0.1, share)), out('picture')],
  ['wipe-fx', 'Wipe', 'transition slide circle iris blinds clock change mixer', 'Changes from one picture to another along a line, a circle, blinds or a clock. An Animator on Fader does it once.', two(pick('Kind', ['Line', 'Circle', 'Blinds', 'Clock']), one('Angle', 0, { unit: 'degrees' }), one('Soft', 0.02, share), one('Count', 8, { min: 1, max: 200 })), out('picture')],
]);
add('Shader', 'In time', [
  ['feedback-fx', 'Feedback', 'trail echo delay loop filter', 'Keeps a trail of the images before, and can let it grow or turn.', fx(one('Stay', 0.95, share), one('Zoom', 1.01, { min: 0.5, max: 2 }), one('Turn', 0, { unit: 'degrees' })), out('picture')],
  ['frame-difference-fx', 'FrameDifference', 'motion movement detect camera background subtraction change filter', 'Shows only what moves in a film or before a camera.', fx(one('From', 0.1, share), one('Memory', 0.3, { min: 0, max: 60, unit: 's' }), pick('Show', ['White', 'Picture'])), out('picture')],
  ['reaction-diffusion-fx', 'ReactionDiffusion', 'turing coral growth organic gray scott pattern source', 'A pattern that grows by itself, like coral or the skin of a fish. With a Picture it grows only where that is bright.', [pick('Kind', ['Coral', 'Worms', 'Spots', 'Maze']), one('Scale', 24, { min: 4, max: 60 }), one('Speed', 1, { min: 0, max: 4 }), c0('Colour A', 0), c0('Colour B', 1), ref('Picture', 'picture')], out('picture'), size],
]);

export const DRAW: Record<string, DrawNode> = { ...D, ...SDF_NODES, ...WORLD_NODES, ...CAMERA_NODES };
/** An output that is known before anything is drawn: a wire from it can never make a loop. */
export const givesSize = (use: string, pin: string): boolean => (pin === 'Width' || pin === 'Height') && Object.hasOwn(DRAW, use) && DRAW[use]!.picture === true && DRAW[use]!.out.some(p => p.name === pin);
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
//   Lists           `uniform vec2 People[32];` is an input that takes a list of points; also float (numbers) and vec3 (colours). `uniform int PeopleCount;`, the name of the list
//                   and Count, is no input: the node writes there how many there are now. Places behind the count hold nothing that is seen: points far away, numbers and colours 0.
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
/** So many places one list of a shader may have (as many as People tells of), and all its lists together. WebGL2 promises only 224 places for the uniforms of the pixels, and each thing of a
 *  list takes one, also a single number: 200 leaves room for the other inputs on the weakest card. */
export const MOST_IN_LIST = 100, MOST_IN_LISTS = 200;
export function shaderPins(code: unknown): PinSpec[] {
  const pins: PinSpec[] = [], counts = new Set<string>(), text = typeof code === 'string' ? code.replace(/\/\*[\s\S]*?\*\//g, '') : '';
  for (const m of text.matchAll(/^[ \t]*uniform\s+(?:(?:low|medium|high)p\s+)?(float|int|bool|vec2|vec3|sampler2D)\s+([A-Za-z]\w*)\s*(\[[^\]\n]*\])?\s*;[ \t]*(?:\/\/[ \t]*(.*))?$/gm)) {
    const [, type, id, list, note = ''] = m as unknown as [string, string, string, string?, string?], name = id.replaceAll('_', ' ');
    if (SHADER_GIVEN.has(id) || pins.some(p => p.name === name) || pins.length >= 64) continue;
    // A list keeps its pin also while the number in its brackets is wrong: its wire must not go while one types.
    if (list !== undefined) {
      const kind = type === 'float' ? 'number' : type === 'vec2' ? 'point' : type === 'vec3' ? 'colour' : null;
      if (kind) { pins.push({ name, kind, value: [], many: true }); counts.add(`${name}Count`); }
      continue;
    }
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
  // The number of things in a list is written by the node.
  return counts.size ? pins.filter(p => !(counts.has(p.name) && p.kind === 'number' && new RegExp(`^[ \\t]*uniform\\s+(?:\\w+p\\s+)?int\\s+${p.name.replaceAll(' ', '_')}\\s*;`, 'm').test(text))) : pins;
}
