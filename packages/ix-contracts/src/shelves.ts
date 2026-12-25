// The one order of the nodes: how they are sorted wherever a person looks for one (the node browser, the tree of help, Claude's list).
// A shelf follows the way a piece is made. Inside it the most used comes first, never the alphabet. The word in brackets behind a name ([3D]) stays the category of the node.
import type { Project } from './document.ts';

export interface Shelf { name: string; /** A few plain words. */ about: string; /** `use` of each node; `new block`, `new puck` and `new channel` are the things one makes. */ groups: { name?: string; uses: string[] }[] }
const a = (...names: string[]) => names.map(n => `artlux/${n}@1`);
export const SHELVES: Shelf[] = [
  { name: 'Blocks', about: 'Parts of the piece that one enters', groups: [{ uses: ['new block'] }] },
  { name: 'Logic', about: 'What happens, and when', groups: [{ uses: ['automata', ...a('threshold', 'switch', 'framedelay')] }] },
  { name: 'Time', about: 'What moves by itself', groups: [{ uses: a('timeline', 'animator', 'lfo', 'damper', 'transition', 'hour-to-value') }] },
  { name: 'Values', about: 'Numbers into other numbers', groups: [{ uses: a('map-range', 'multiply', 'add', 'subtract', 'divide') }] },
  { name: 'Pictures', about: 'Films, images and colours', groups: [{ uses: a('video-file', 'image-file', 'transform-video', 'fill', 'value-to-colour') }] },
  { name: '3D', about: 'Scenes, and where things stand', groups: [{ uses: a('scene-file', 'layer', 'transform-2d', 'transform-3d') }] },
  { name: 'Table', about: 'Pucks, fingers, visitors', groups: [{ uses: ['new puck', ...a('puck', 'touches', 'idle')] }] },
  { name: 'Puck UI', about: 'What is drawn around a puck', groups: [
    { name: 'Press', uses: a('button', 'radial-menu', 'button-ring', 'toggle', 'carousel') },
    { name: 'Set a value', uses: a('dial', 'arc-slider', 'step-ring', 'xy-pad') },
    { name: 'Show', uses: a('label', 'card', 'picture', 'arc-label', 'gauge', 'countdown', 'badges') },
    { name: 'Page', uses: a('puck-page', 'group') }] },
  { name: 'Outputs', about: 'Where it is seen', groups: [{ uses: a('table', 'screen', 'led-strip') }] },
  { name: 'Channels', about: 'Values with a name, for everybody', groups: [{ uses: ['new channel'] }] },
  { name: 'Help', about: 'Words on the canvas', groups: [{ uses: a('note') }] },
];

/** A small piece that shows one idea and runs alone. It opens beside the work of the author and is never saved by itself. */
export interface HelpPatch {
  /** The node it is about; absent for a lesson. */ use?: string;
  title: string;
  /** What to do and what is then seen, in one or two short sentences. */ tryThis: string;
  /** What stands beside the canvas. */ show: 'table' | 'outputs' | 'puck';
  /** Its files are in `packages/ix-help/assets` and are named `assets/<name>`, as in any project. */ project: Project;
}
/** Lessons are read in this order; each adds one idea to the one before. */
export interface Lesson extends HelpPatch { id: string; steps: string[] }
