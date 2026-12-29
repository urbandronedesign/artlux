// The one order of the nodes: how they are sorted wherever a person looks for one (the node browser, the tree of help, Claude's list).
// A shelf follows the way a piece is made. Inside it the most used comes first, never the alphabet. The word in brackets behind a name ([3D]) stays the category of the node.
import type { Project } from './document.ts';
import { DRAW } from './draw.ts';

export interface Shelf { name: string; /** A few plain words. */ about: string; /** `use` of each node; `new block`, `new puck` and `new channel` are the things one makes. */ groups: { name?: string; uses: string[] }[] }
const a = (...names: string[]) => names.map(n => `artlux/${n}@1`);
/** Its groups in the order of the catalogue. */
function drawn(category: string): Shelf['groups'] { const l: Shelf['groups'] = []; for (const [use, d] of Object.entries(DRAW)) if (d.category === category) { const g = l.find(x => x.name === d.group); if (g) g.uses.push(use); else l.push({ name: d.group, uses: [use] }); } return l; }
export const SHELVES: Shelf[] = [
  { name: 'Blocks', about: 'What stands in the Experience, each with a patch inside', groups: [{ uses: ['new block'] }] },
  { name: 'Logic', about: 'What happens, and when', groups: [{ uses: ['automata'] }, { name: 'Decide', uses: a('choose', 'switch', 'threshold', 'equal', 'and', 'or', 'not', 'changed') }, { name: 'Keep and count', uses: a('sample-hold', 'counter', 'mono-flop', 'framedelay') }, { name: 'Several projects', uses: a('show') }] },
  { name: 'Time', about: 'What moves by itself', groups: [{ uses: a('timeline', 'animator', 'glide', 'actor', 'keys', 'lfo', 'damper', 'wanderer', 'transition', 'stopwatch', 'local-time', 'hour-to-value') }] },
  { name: 'Values', about: 'Numbers into other numbers', groups: [{ uses: a('map-range', 'lerp', 'round', 'random', 'multiply', 'add', 'subtract', 'divide', 'modulo', 'power', 'absolute', 'sine', 'cosine') }, { name: 'Words', uses: a('format-number', 'format-text', 'separate') }] },
  { name: 'Pictures', about: 'Films, images and colours', groups: [{ uses: a('video-file', 'film-info', 'image-file', 'video-in', 'ndi-receiver', 'spout-receiver', 'transform-video', 'fill', 'value-to-colour', 'from-hsl') }] },
  { name: 'Sound', about: 'What one hears, and what the piece hears', groups: [{ uses: a('audio-player', 'audio-in') }, { name: 'Made sounds', uses: a('wind-sound', 'water-sound', 'underwater-sound', 'turbine-sound', 'engine-sound', 'noise-sound', 'tone-sound') }, { name: 'Place', uses: a('sound-place') }, { name: 'Your own', uses: a('pd-sound') }] },
  { name: '3D', about: 'Things, light and cameras, and the picture of them', groups: [...drawn('3D'), { name: 'Place', uses: a('transform-3d', 'decompose') }, { name: 'Your own', uses: a('three', 'scene-file', 'layer') }] },
  { name: 'SDF', about: 'Shapes that melt and lands without an edge, made of nothing but numbers', groups: drawn('SDF').map(g => (g.name === 'World' ? { ...g, uses: [...g.uses, ...a('world-point')] } : g)) },
  { name: '2D', about: 'Shapes and words on a flat sheet', groups: [...drawn('2D'), { name: 'Place', uses: a('transform-2d', 'point-join', 'point-split', 'distance', 'heading', 'push-away', 'make-room', 'sample-path') }] },
  { name: 'Shaders', about: 'Pictures computed for each pixel', groups: drawn('Shader') },
  { name: 'Lists', about: 'Many at once: a list on a pin makes copies', groups: [{ uses: a('linear-spread', 'random-spread', 'grid-spread', 'circular-spread', 'cons') }, { name: 'Change and take', uses: a('randomizer', 'get-slice', 'sum', 'random-item', 'relations', 'look-up', 'nearest') }, { name: 'Run many times', uses: ['new foreach', 'new repeat'] }] },
  { name: 'Controls', about: 'How people act on the piece', groups: [{ name: 'Pucks', uses: ['new puck', ...a('puck')] }, { name: 'Objects', uses: a('table-object') }, { name: 'Touch', uses: a('touches', 'touch-gesture', 'touch-orbit', 'hit-zone') }, { name: 'Devices', uses: a('websocket-receiver', 'osc-receiver') }, { name: 'Anyone', uses: a('idle') }] },
  { name: 'Interface', about: 'What they press, turn and read', groups: [
    { name: 'Press', uses: a('button', 'radial-menu', 'button-ring', 'toggle', 'carousel') },
    { name: 'Set a value', uses: a('dial', 'arc-slider', 'step-ring', 'time-ring', 'xy-pad') },
    { name: 'Show', uses: a('label', 'card', 'picture', 'arc-label', 'gauge', 'countdown', 'badges') },
    { name: 'Page', uses: a('puck-page', 'group') }] },
  { name: 'Outputs', about: 'Where it is seen', groups: [{ uses: a('table', 'screen', 'led-strip', 'dmx-light', 'preview') }, { name: 'Other programs', uses: a('ndi-sender', 'spout-sender') }, { name: 'Devices', uses: a('websocket-sender', 'osc-sender') }] },
  { name: 'Channels', about: 'Values with a name, for everybody', groups: [{ uses: ['new channel', ...a('channel')] }] },
  { name: 'Help', about: 'Words on the canvas', groups: [{ uses: a('note', 'io-box') }] },
];

/** A small piece that shows one idea and runs alone. It opens beside the work of the author and is never saved by itself. */
export interface HelpPatch {
  /** The node it is about; absent for a lesson. */ use?: string;
  title: string;
  /** Of a patch that is no node: by these words it is found in the node browser and in Learn, with a comma between them. */ words?: string;
  /** What to do and what is then seen, in one or two short sentences. */ tryThis: string;
  /** What stands beside the canvas. */ show: 'table' | 'outputs' | 'mapping' | 'puck';
  /** Its files are in `packages/ix-help/assets` and are named `assets/<name>`, as in any project. */ project: Project;
}
/** Lessons are read in this order; each adds one idea to the one before. */
export interface Lesson extends HelpPatch { id: string; steps: string[] }
