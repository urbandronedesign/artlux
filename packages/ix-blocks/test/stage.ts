// Projects that play the blocks: one alone, and a whole visit with all six. Taken from the library as the app takes them.
import { FORMAT, libraryPins } from '@artlux/ix-contracts';
import type { Edit, Id, Machine, Project, Value } from '@artlux/ix-contracts';
import { applyEdits, takeBlock } from '@artlux/ix-project';
import { BUILT } from '../src/index.ts';
import { machine, n } from '../src/make.ts';

export const blockOf = (id: Id) => { const b = BUILT.find(b => b.card.id === id); if (!b) throw new Error(id); return { card: b.card, patches: { blocks: b.blocks, pucks: b.pucks }, code: false }; };
export const empty = (tall = false): Project => ({ format: FORMAT, name: 'P', root: { nodes: { wall: { use: 'artlux/screen@1', name: 'Wall', at: [1200, 0], set: { Output: 'wall' } }, table: { use: 'artlux/table@1', name: 'Table', at: [1200, 300], set: { Output: 'table' } } }, wires: [] }, blocks: {}, pucks: {}, channels: {}, room: { format: FORMAT, outputs: { wall: { kind: 'screen', name: 'Wall', width: tall ? 1080 : 1920, height: tall ? 1920 : 1080 }, table: { kind: 'table', name: 'Table', widthMm: 1660, heightMm: 930 } } } });
export function change(p: Project, edits: Edit[]): Project { const r = applyEdits(p, edits, libraryPins); if (!r.ok) throw new Error(r.reason); return r.project; }
export const connect = (from: string, to: string): Edit => { const pin = (s: string): [string, string] => { const i = s.indexOf('.'); return [s.slice(0, i), s.slice(i + 1)]; }; return { do: 'connect', graph: 'root', from: pin(from), to: pin(to) }; };
export const give = (p: Project, node: Id, values: Record<string, Value>): Project => ({ ...p, root: { ...p.root, nodes: { ...p.root.nodes, [node]: { ...p.root.nodes[node]!, in: { ...p.root.nodes[node]!.in, ...Object.fromEntries(Object.entries(values).map(([k, value]) => [k, { value }])) } } } } });
export function place(p: Project, id: Id, as: Id, at: [number, number]): Project {
  const t = takeBlock(p, blockOf(id), 'artlux', { graph: 'root', at }); if ('reason' in t) throw new Error(t.reason);
  // Without what it wires by itself (joins.test.ts): here the wires are drawn by hand.
  return change(p, t.edits.slice(0, t.edits.findIndex(e => e.do === 'addNode') + 1).map(e => (e.do === 'addNode' ? { ...e, id: as } : e)));
}
export const alone = (id: Id, values: Record<string, Value> = {}, tall = false): Project => {
  const b = blockOf(id), main = (b.patches.blocks[b.card.main.id] ?? b.patches.pucks[b.card.main.id])!, p = give(place(empty(tall), id, 'it', [0, 0]), 'it', values), q = main.outputs.some(o => o.name === 'Wall') ? change(p, [connect('it.Wall', 'wall.Picture')]) : main.outputs.some(o => o.name === 'Puck UI') ? change(p, [connect('it.Puck UI', 'table.Puck UI')]) : p;
  return q;
};
type To = Parameters<typeof machine>[1][number];
export interface Media { film?: string; pictures?: string[] }
/** Attract → Film → Quiz → Attract. With the puck also: Attract → Menu → Film, Slides, Object, Quiz. */
export function visit(tall = false, { film = 'assets/waves.mp4', pictures = ['assets/hills.jpg', 'assets/sea.png', 'assets/moon.png'] }: Media = {}): Project {
  let p = empty(tall);
  ['attract', 'film', 'slides', 'object', 'quiz'].forEach((id, i) => { p = place(p, id, id, [0, i * 260]); });
  p = place(p, 'attract', 'choose', [0, 1300]); p = place(p, 'menu', 'menu', [0, 1600]);
  p = give(p, 'attract', { Title: 'Venez voir', Call: 'Touchez pour commencer' }); p = give(p, 'choose', { Title: 'Que voulez-vous voir ?', Call: 'Choisissez avec le puck' });
  p = give(p, 'film', { Title: 'La mer, la nuit', Words: 'Un film de huit secondes', Seconds: 8 }); p = give(p, 'slides', { 'Words 1': 'Les collines, tôt le matin', 'Words 2': 'La mer', 'Words 3': 'La lune se lève', 'How many': 3, Seconds: 4 });
  p = give(p, 'object', { Name: 'Les trois anneaux', Words: 'Chacun tourne à sa façon' }); p = give(p, 'quiz', { Goodbye: 'Merci d’avoir joué' }); p = give(p, 'menu', { 'Choice 1': 'Film', 'Choice 2': 'Slides', 'Choice 3': 'Object', 'Choice 4': 'Quiz' });
  const plays = (name: string, play: Id, i: number) => ({ name, play, at: [(i % 3) * 260, Math.floor(i / 3) * 200] as [number, number] }), F = 900;
  const logic: Machine = machine({ attract: plays('Attract', 'attract', 0), film: plays('Film', 'film', 1), quiz: plays('Quiz', 'quiz', 2), menu: plays('Menu', 'choose', 3), slides: plays('Slides', 'slides', 4), object: plays('Object', 'object', 5) }, [
    ['attract', 'film', { word: 'Touched' }, F], ['film', 'quiz', { block: 'finished' }, F], ['quiz', 'attract', { block: 'finished' }, F], ['attract', 'menu', { word: 'Start' }, F],
    ...(['film', 'slides', 'object', 'quiz'].map((s, i): To => ['menu', s, { word: `Choice ${i + 1}` }, F])), ['slides', 'menu', { block: 'finished' }, F], ['object', 'menu', { word: 'Back' }, F]]);
  const add = (id: Id, node: ReturnType<typeof n>, at: [number, number]): Edit => ({ do: 'addNode', graph: 'root', id, node: { ...node, at } });
  p = change(p, [add('logic', { use: 'automata', name: 'Logic', machine: logic }, [500, 0]), add('puck', n('puck', {}, { set: { Which: '1' } }), [-300, 700]), add('movie', n('video-file', {}, { set: { File: film } }), [-300, 0]), ...pictures.map((f, i) => add(`picture${i + 1}`, n('image-file', {}, { set: { File: f } }), [-300, 150 * (i + 1)])),
    connect('movie.Film', 'film.Film'), connect('picture1.Picture', 'attract.Picture'), ...pictures.map((_, i) => connect(`picture${i + 1}.Picture`, `slides.Picture ${i + 1}`)),
    connect('logic.Wall', 'wall.Picture'), connect('logic.Start', 'logic.Touched'), connect('logic.State', 'menu.Page'), connect('menu.Start', 'logic.Start'), connect('menu.Back', 'logic.Back'), connect('puck.Turns', 'object.Turn'), connect('menu.Puck UI', 'table.Puck UI'),
    connect('menu.Next', 'film.Next'), connect('menu.Next', 'slides.Next'), connect('menu.Back', 'slides.Back'), connect('menu.Next', 'quiz.Next'), ...[1, 2, 3, 4].flatMap(k => [connect(`menu.Choice ${k}`, `logic.Choice ${k}`), connect(`menu.Answer ${k}`, `quiz.Answer ${k}`)])]);
  return p;
}
