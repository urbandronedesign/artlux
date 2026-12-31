// The one list of the categories of nodes (in the code: shelves): where a person looks for one, in the node browser, the Library, the help, the page of all
// nodes, Claude's list and the skills. A category is named by what a person wants to do, and has one level of groups. The order follows the way a piece is
// made; inside a group the most used comes first, never the alphabet. Every node stands in exactly one group (test/shelves.test.ts).
// The word in brackets behind a name ([3D]) is not this: it is the `category` of the node, and behaviour depends on it.
import type { Project } from './document.ts';
import { DRAW } from './draw.ts';
import { HEARS_SENSOR } from './tracking.ts';

/** `words`: more words by which the search finds what stands here, above all the names that a category had before. */
export interface Group { name?: string; words?: string; /** `use` of each node; `new block`, `new puck`, `new channel`, `new foreach` and `new repeat` are the things one makes. */ uses: string[] }
export interface Shelf { name: string; /** A few plain words. */ about: string; groups: Group[] }
/** More than this are a list that nobody reads; a new node takes one of them, and may open a group. */
export const MAX_SHELVES = 13;
const a = (...names: string[]) => names.map(n => `artlux/${n}@1`);
/** Its groups in the order of the catalogue. A node that draws and hears the sensor stands in *Tracking* alone. */
function drawn(category: string): Group[] { const l: Group[] = []; for (const [use, d] of Object.entries(DRAW)) if (d.category === category && !HEARS_SENSOR.has(use)) { const g = l.find(x => x.name === d.group); if (g) g.uses.push(use); else l.push({ name: d.group, uses: [use] }); } return l; }
/** The effects, group by group: they stand in *Pictures*, among the films and colours. */
const EFFECTS = drawn('Shader');
const fx = (group: string): string[] => EFFECTS.find(g => g.name === group)!.uses;
/** The words by which the groups of *Tracking* are found, those of its old places among them. */
const TRACKED = 'tracking lidar sensor controls people';
export const SHELVES: Shelf[] = [
  { name: 'Patch', about: 'Your own parts, and words on the canvas', groups: [{ name: 'Blocks', words: 'blocks', uses: ['new block'] }, { name: 'Puck UIs', words: 'controls', uses: ['new puck'] }, { name: 'Channels', words: 'channels', uses: ['new channel', ...a('channel')] }, { name: 'On the canvas', words: 'help', uses: a('note', 'io-box') }] },
  { name: 'Logic', about: 'What happens, and when', groups: [{ name: 'States', uses: ['automata'] }, { name: 'Decide', uses: a('choose', 'switch', 'threshold', 'equal', 'and', 'or', 'not', 'changed') }, { name: 'Keep and count', uses: a('sample-hold', 'counter', 'mono-flop', 'framedelay') }, { name: 'Several projects', uses: a('show') }] },
  { name: 'Time', about: 'What moves by itself', groups: [{ uses: a('timeline', 'animator', 'glide', 'actor', 'keys', 'lfo', 'damper', 'wanderer', 'transition', 'stopwatch', 'local-time', 'hour-to-value') }] },
  { name: 'Numbers', about: 'Calculate, write, make many', groups: [
    { name: 'Calculate', words: 'values', uses: a('map-range', 'lerp', 'round', 'random', 'multiply', 'add', 'subtract', 'divide', 'modulo', 'power', 'absolute', 'sine', 'cosine', 'formula') },
    { name: 'Words', words: 'values', uses: a('format-number', 'format-text', 'separate') },
    { name: 'Make a list', words: 'lists', uses: a('linear-spread', 'random-spread', 'grid-spread', 'circular-spread', 'cons') },
    { name: 'Use a list', words: 'lists', uses: a('randomizer', 'get-slice', 'sum', 'sort', 'random-item', 'relations', 'look-up', 'nearest') },
    { name: 'Many times', words: 'lists', uses: ['new foreach', 'new repeat'] },
    { name: 'Data', words: 'lists', uses: a('table-file') }] },
  { name: 'Input', about: 'What people and devices do', groups: [{ name: 'On the table', words: 'controls', uses: a('puck', 'table-object') }, { name: 'Touch', words: 'controls', uses: a('touches', 'touch-gesture', 'touch-orbit', 'hit-zone', 'drag') }, { name: 'Devices', words: 'controls', uses: a('key-in', 'websocket-receiver', 'osc-receiver') }, { name: 'Anyone', words: 'controls', uses: a('idle') }] },
  { name: 'Tracking', about: 'Who walks there, and whose hand is on the wall', groups: [
    { name: 'Who is there', words: TRACKED, uses: a('people',
      'hands',
      //
      //
      //
      'person',
    ) },
    //
    //
    //
    { name: 'What they do', words: TRACKED, uses: a('trigger-zone') },
    //
    //
    //
    { name: 'To see', words: TRACKED, uses: a('tracking-picture') },
  ] },
  { name: 'Interface', about: 'What they press, turn and read', groups: [
    { name: 'Press', uses: a('button', 'radial-menu', 'button-ring', 'toggle', 'carousel') },
    { name: 'Set a value', uses: a('dial', 'arc-slider', 'step-ring', 'time-ring', 'xy-pad') },
    { name: 'Show', uses: a('label', 'card', 'picture', 'arc-label', 'gauge', 'countdown', 'badges') },
    { name: 'Page', uses: a('puck-page', 'group') }] },
  { name: 'Pictures', about: 'Films, images, colours, effects', groups: [
    { name: 'Files', uses: a('video-file', 'film-info', 'image-file', 'picture-folder') },
    { name: 'Live', uses: a('video-in', 'ndi-receiver', 'spout-receiver') },
    { name: 'Make', words: 'shaders', uses: fx('Sources') },
    { name: 'Colour', words: 'shaders', uses: [...a('fill', 'value-to-colour', 'from-hsl'), ...fx('Colour')] },
    { name: 'Shape', words: 'shaders', uses: [...a('transform-video'), ...fx('Shape')] },
    ...['Blur', 'Edges', 'Look', 'Mix', 'In time'].map(name => ({ name, words: 'shaders', uses: fx(name) })),
    { name: 'Your own', words: 'shaders', uses: fx('Yours') }] },
  { name: 'Sound', about: 'What one hears, and what the piece hears', groups: [{ name: 'Play and hear', uses: a('audio-player', 'audio-in') }, { name: 'Made sounds', uses: a('wind-sound', 'water-sound', 'underwater-sound', 'turbine-sound', 'engine-sound', 'noise-sound', 'tone-sound') }, { name: 'Place', uses: a('sound-place') }, { name: 'Your own', uses: a('pd-sound') }] },
  { name: '2D', about: 'Shapes and words on a flat sheet', groups: [...drawn('2D'), { name: 'Place', uses: a('transform-2d', 'point-join', 'point-split', 'distance', 'heading', 'push-away', 'make-room', 'sample-path') }] },
  { name: '3D', about: 'Things, light and cameras, and the picture of them', groups: [...drawn('3D'), { name: 'Place', uses: a('transform-3d', 'decompose') }, { name: 'Your own', uses: a('three', 'scene-file', 'layer') }] },
  { name: 'SDF', about: 'Shapes that melt, lands without an edge', groups: drawn('SDF').map(g => (g.name === 'World' ? { ...g, words: 'land', uses: [...g.uses, ...a('world-point')] } : { ...g, words: 'melt' })) },
  { name: 'Outputs', about: 'Where it is seen', groups: [{ name: 'Room', uses: a('table', 'screen', 'led-strip', 'dmx-light', 'preview') }, { name: 'Other programs', uses: a('ndi-sender', 'spout-sender') }, { name: 'Devices', uses: a('websocket-sender', 'osc-sender') }] },
];
/** Where a node or a thing one makes stands, by its key: the name of its category, and the other words by which it is found there. */
export const PLACES: ReadonlyMap<string, { shelf: string; words: string }> = new Map(SHELVES.flatMap(s => s.groups.flatMap(g => g.uses.map(u => [u, { shelf: s.name, words: g.words ?? '' }] as const))));

/** A small piece that shows one idea and runs alone. It opens beside the work of the author and is never saved by itself. */
export interface HelpPatch {
  /** The node it is about; absent for a lesson. */ use?: string;
  title: string;
  /** Of a patch that is no node: by these words it is found in the node browser and in Learn, with a comma between them. */ words?: string;
  /** What to do and what is then seen, in one or two short sentences. */ tryThis: string;
  /** What stands beside the canvas. */ show: 'table' | 'outputs' | 'mapping' | 'puck' | 'people';
  /** Its files are in `packages/ix-help/assets` and are named `assets/<name>`, as in any project. */ project: Project;
}
/** Lessons are read in this order; each adds one idea to the one before. */
export interface Lesson extends HelpPatch { id: string; steps: string[] }
