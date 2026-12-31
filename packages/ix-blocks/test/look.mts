// The blocks as pictures, for one's own eyes: drawn by ix-draw in a hidden window, on the processor. It fails on what a drawer says.
//   node packages/ix-blocks/test/look.mts <folder> [word in the title …]
import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { drawn, nothingDrawn } from '@artlux/ix-graph';
import { readCsv } from '@artlux/ix-contracts';
import type { Drawn, Edit, Folders, Picture, Project, Tables, Value } from '@artlux/ix-contracts';
import { changeProject } from '@artlux/ix-play';
import { Player } from './player.ts';
import { small as living, village } from './living.ts';
import { alone, change, connect, give, visit } from './stage.ts';
import { n } from '../src/make.ts';
import { door, feet, floor, room } from './floor-look.ts';
import { linked, pointed, scaled, sunny, told, roomy } from './yard.ts';

const [folder, ...words] = process.argv.slice(2); if (!folder) throw new Error('Where shall the pictures go?');
const lib = fileURLToPath(new URL('../library/', import.meta.url)), frames = join(folder, 'frames'); mkdirSync(frames, { recursive: true });
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', join(lib, 'film/examples/waves.mp4'), '-vf', 'fps=2', join(frames, '%02d.png')]);
const b64 = (f: string) => readFileSync(f).toString('base64');
const files: Record<string, string> = { 'assets/hills.jpg': b64(join(lib, 'slides/examples/hills.jpg')), 'assets/sea.png': b64(join(lib, 'slides/examples/sea.png')), 'assets/moon.png': b64(join(lib, 'slides/examples/moon.png')), /* Nothing but snow. */ 'assets/snow.png': 'iVBORw0KGgoAAAANSUhEUgAAABAAAAAJCAIAAAC0SDtlAAAAFUlEQVR4nGP49eMDSYhhVMOPwaABAKtUnzDwZjrsAAAAAElFTkSuQmCC', 'assets/before.jpg': b64(join(lib, 'compare/examples/before.jpg')), ...Object.fromEntries(readdirSync(frames).map((f, i) => [`film/${i}`, b64(join(frames, f))])) };
for (const f of ['hills.jpg', 'sea.png', 'moon.png']) files[`assets/three/${f}`] = files[`assets/${f}`]!;

const image = (p: Project, ...list: [file: string, to: string][]): Project => list.reduce((p, [f, to], i) => change(p, [{ do: 'addNode', graph: 'root', id: `file${i}`, node: { ...n(f.endsWith('mp4') ? 'video-file' : 'image-file', {}, { set: { File: `assets/${f}` } }), at: [-300, i * 150] } }, connect(`file${i}.${f.endsWith('mp4') ? 'Film' : 'Picture'}`, to)]), p);
/** A finger on the picture: where, in units from its middle, and what must hear it: the part, and its Which. */
type Touch = [x: number, y: number, hears: string];
interface Shot { title: string; project: Project; play: (p: Player, shoot: (name: string, touches?: Touch[]) => Promise<void>) => Promise<void>; puck?: boolean; tables?: Tables; folders?: Folders }
const at = (...times: number[]): Shot['play'] => async (p, shoot) => { for (const t of times) { p.go(t * 1000 - p.t); await shoot(`${t} s`); } };
const answer: Shot['play'] = async (p, shoot) => { p.go(2500); await shoot('asks'); p.tap('block:four-answers', 0).go(1500); await shoot('wrong answer'); p.tap('block:first-answer'.replace('first-answer', 'four-answers'), 1).go(9000); await shoot('fade to question 2'); };
/** A finger comes down beside the line, pulls it, and lets it go. */
const pulls = async (p: Player, shoot: Parameters<Shot['play']>[1], width: number) => {
  const A = 'block:touch-across', x = (part: number) => (part - 0.5) * width; p.finger(A, 'down', x(0.6)).go(60); await shoot('pulled 1, the finger comes down');
  for (let k = 60; k < 90; k++) p.finger(A, 'move', x(k / 100)).go(20); await shoot('pulled 2, under way'); for (let k = 90; k > 15; k--) p.finger(A, 'move', x(k / 100)).go(20); p.finger(A, 'up', x(0.15)).go(1000); await shoot('pulled 3, let go at the left'); p.finger(A, 'down', x(0.75)).finger(A, 'up', x(0.75), true).go(1500); await shoot('a tap at the right');
};
const quizEnd: Shot['play'] = async (p, shoot) => { for (const k of [1, 0, 2]) { p.go(1500).tap('block:four-answers', k).go(1200); if (k === 2) await shoot('right answer'); p.go(9500); } p.go(3000); await shoot('result'); };
const shots: Shot[] = [false, true].flatMap((tall): Shot[] => { const T = tall ? ' tall' : '', a = (id: string, v: Record<string, Value> = {}) => alone(id, v, tall); return [
  { title: `Attract${T}`, project: a('attract'), play: at(0.7, 3) },
  { title: `Attract, picture${T}`, project: image(a('attract', { Title: 'Venez écouter la forêt', Call: 'Touchez pour commencer', Words: 'Une promenade de cinq minutes' }), ['hills.jpg', 'it.Picture']), play: at(4) },
  { title: `Film${T}`, project: image(a('film', { Title: 'La mer, la nuit', Words: 'Un film de huit secondes', Seconds: 8 }), ['waves.mp4', 'it.Film']), play: at(0.6, 3, 6.5, 7.6) },
  { title: `Film, nothing${T}`, project: a('film', { Title: 'A title' }), play: at(3) },
  { title: `Slides${T}`, project: image(a('slides', { 'Words 1': 'Les collines, tôt le matin', 'Words 2': 'La mer', 'Words 3': 'La lune se lève au-dessus de la plaine', 'How many': 3, Seconds: 4 }), ['hills.jpg', 'it.Picture 1'], ['sea.png', 'it.Picture 2'], ['moon.png', 'it.Picture 3']), play: at(3, 4.45, 7, 11.5) },
  { title: `Object${T}`, project: a('object', { Name: 'Les trois anneaux', Words: 'Chacun tourne à sa façon' }), play: at(3, 9) },
  { title: `Object, a model${T}`, project: change(a('object', { Name: 'La tour', Tilt: 6 }), [{ do: 'addNode', graph: 'root', id: 'model', node: { ...n('box', { 'Size X': 180, 'Size Y': 400, 'Size Z': 180, Round: 24 }), at: [-300, 0] } }, connect('model.Entity', 'it.Model')]), play: at(3) },
  { title: `Quiz${T}`, project: a('quiz'), play: answer },
  { title: `Quiz end${T}`, project: a('quiz'), play: quizEnd },
  { title: `Quiz from a table${T}`, tables: { 'assets/questions.csv': readCsv(readFileSync(join(lib, 'quiz-from-table/examples/questions.csv')), 'questions.csv') }, project: a('quiz-from-table', { Table: 'assets/questions.csv', 'By chance': false, Questions: 4 }), play: async (p, shoot) => {
    const tap = (k: number) => { const run = Object.values(p.now.out.visit.runs).filter(r => r.part === 'block:four-answers').sort((x, y) => y.id - x.id)[0]!.id; p.hands.push({ t: p.t, kind: 'gave', run, node: 'touch', values: { Which: k } }, { t: p.t, kind: 'press', run, node: 'touch', pin: 'Tapped' }); };
    p.go(8000); await shoot('asks'); tap(1); p.go(1500); await shoot('right answer'); p.go(4950); await shoot('fade to question 2'); p.go(1500); tap(2); p.go(1500); await shoot('wrong answer'); p.go(30_000); await shoot('question 4 has two'); p.go(20_000); await shoot('result'); } },
  ...[false, true].map((own): Shot => ({ title: `Pairs${own ? ', pictures' : ''}${T}`, project: a('pairs', own ? { Folder: 'assets/three', Columns: 3, Rows: 2, Words: 'Trouvé !', Turns: '{A} coups' } : {}), ...(own && { folders: { 'assets/three': Object.keys(files).filter(f => f.startsWith('assets/three/')) } }), play: async (p, shoot) => {
    const l = (): number[] => p.of('dealt', p.run('block:pairs-game')).Pair as number[], tap = (k: number, ms = 700) => p.tap('block:touch-a-card', k).go(ms), last = (v: number) => l().lastIndexOf(v), one = (v: number) => l().indexOf(v), most = Math.max(...l()); p.go(2000); await shoot('at the start');
    tap(one(0)); tap(one(1), 60); await shoot('the second one turns'); p.go(640); await shoot('two are open'); p.go(2500); for (let v = 0; v <= most; v++) { tap(one(v)); tap(last(v), 1500); if (v === 1) await shoot('two pairs'); } p.go(3000); await shoot('all found'); } })),
  { title: `Into the right place${T}`, project: a('into-place'), play: async (p, shoot) => {
    const of = (k: string) => p.of(k, p.run('block:into-place-game')) as unknown as Record<string, { x: number; y: number }[]>, pull = (k: number, to: number, y: number, open = false) => { const f = of('drag').Points![k]!, c = of('places').At![to]!; for (let s = 0; s <= 6; s++) { p.fingers = [{ id: 1, x: f.x + (c.x - f.x) * s / 6, y: f.y + (c.y + y - f.y) * s / 6 }]; p.go(40); } if (!open) { p.fingers = []; p.go(400); } };
    p.go(2000); await shoot('at the start'); pull(0, 0, -70); pull(1, 1, -70); pull(4, 1, 60, true); await shoot('one right, one wrong, one held'); p.fingers = []; p.go(300); pull(1, 0, 60); for (const [k, to, y] of [[2, 0, 190], [3, 1, -70], [5, 1, 190], [6, 2, -70], [7, 2, 60], [8, 2, 190]] as const) pull(k, to, y); await shoot('all right'); p.go(4500); await shoot('the end'); } },
  { title: `Into the right place, 24${T}`, project: a('into-place', { Places: 'Sucré, Salé, Amer, Acide', ...Object.fromEntries([1, 2, 3, 4].map(k => [`Things ${k}`, 'Le caramel, Une pomme, Le sel de mer, Café, Endive, Citron'])) }), play: at(3) },
  ...[2, 4].map((many): Shot => ({ title: `Scores, ${many}${T}`, project: change(a('scores', many === 4 ? { 'Name 1': 'Les coccinelles', 'Name 2': 'Les abeilles', 'Name 3': 'Les papillons', 'Name 4': 'Les fourmis' } : {}), [1, 2, 3, 4].flatMap(k => [{ do: 'addNode' as const, graph: 'root', id: `b${k}`, node: { ...n('button', {}), at: [-400, k * 120] as [number, number] } }, connect(`b${k}.Pressed`, `it.Point ${k}`)])), play: async (p, shoot) => {
    const press = (k: number, times: number) => { for (let i = 0; i < times; i++) { p.hands.push({ t: p.t, kind: 'press', run: 0, node: `b${k}`, pin: 'Pressed' }); p.go(60); } }; p.go(1500); await shoot('at the start'); press(1, 3); press(2, 2); press(3, 1); p.go(2500); await shoot('some points'); press(2, 9); press(4, 4); await shoot('one comes past another'); p.go(2500); await shoot('and leads'); } })),
  { title: `Quiz from a table, nothing${T}`, project: a('quiz-from-table'), play: at(3) },
  { title: `Title${T}`, project: a('title'), play: at(0.9, 3, 5.3) },
  { title: `Title, picture${T}`, project: image(a('title', { Title: 'Ce que la mer raconte à ceux qui écoutent', Words: 'Première partie' }), ['hills.jpg', 'it.Picture']), play: at(3) },
  { title: `Story${T}`, project: image(a('story'), ['hills.jpg', 'it.Picture 1'], ['sea.png', 'it.Picture 3'], ['moon.png', 'it.Picture 4']), play: async (p, shoot) => { p.go(2500); await shoot('page 1', [[-100, 0, 'nobody'], [100, 0, 'next']]); for (const k of [2, 3, 4]) { p.tap('block:arrow-button', 0, 'next').go(k === 3 ? 450 : 2500); await shoot(k === 3 ? 'it turns' : `page ${k}`, k === 3 ? [] : [[-100, 0, 'back'], [100, 300, 'next']]); p.go(1500); } } },
  { title: `Find${T}`, project: image(a('find', { 'Name 1': 'La lune', 'Name 2': 'La colline verte' }), ['hills.jpg', 'it.Picture']), play: async (p, shoot) => { p.go(3000); await shoot('seeks', tall ? [[109, -78, 'thing1'], [-177, -19, 'thing2'], [0, 300, 'nobody']] : [[344, -247, 'thing1'], [-520, -20, 'thing2'], [0, -100, 'nobody']]); for (const k of [1, 2]) p.tap('block:thing-to-find', 0, `thing${k}`).go(800); await shoot('two found'); for (const k of [3, 4, 5]) p.tap('block:thing-to-find', 0, `thing${k}`).go(800); p.go(1500); await shoot('all found'); } },
  { title: `Find, on snow${T}`, project: image(a('find', { 'Name 1': 'Ice', 'Name 2': 'The very old wooden bridge over the river', 'Name 3': 'Schneehase', 'Name 4': 'A bear' }), ['snow.png', 'it.Picture']), play: async (p, shoot) => { p.go(1000); for (const k of [1, 2, 3, 4]) p.tap('block:thing-to-find', 0, `thing${k}`).go(700); await shoot('the names'); } },
  { title: `Find, nothing${T}`, project: a('find'), play: at(4) },
  { title: `Long title${T}`, project: image(a('story', { Title: 'What the first people here saw from the hill' }), ['hills.jpg', 'it.Picture 1']), play: async (p, shoot) => { p.go(2500); await shoot('page 1'); } },
  { title: `Compare${T}`, project: image(a('compare', { Title: 'La baie, hier et aujourd’hui', Left: 'Hier', Right: 'Aujourd’hui' }), ['before.jpg', 'it.Before'], ['hills.jpg', 'it.After']), play: async (p, shoot) => { p.go(2500); await shoot('at the start', tall ? [[-275, 0, 'hand'], [275, 0, 'hand']] : [[-880, 0, 'hand'], [-880, 480, 'hand'], [880, -300, 'hand']]); await pulls(p, shoot, tall ? 562.5 : 1777.8); } },
  { title: `Compare, nothing${T}`, project: a('compare'), play: at(3) },
  ...['clouds', 'cells', 'water', 'flow', 'stripes'].map((what, i): Shot => ({ title: `Pattern ${what}${T}`, project: a('pattern', { Pattern: i + 1 }), play: at(4) })),
  { title: `Pattern mirrored${T}`, project: a('pattern', { Pattern: 2, Mirror: 6 }), play: at(4) },
  { title: `Through time${T}`, project: image(a('through-time', { Title: 'La forêt autour du village', 'First year': 1850, 'Last year': 2020, 'Value 1': 82, 'Value 2': 61, 'Value 3': 35, 'Value 4': 28, 'Value 5': 44, Words: 'Exemple' }), ['hills.jpg', 'it.Picture']), play: async (p, shoot) => { p.go(2500); await shoot('in the middle', [[tall ? -222 : -705, 100, 'hand'], [tall ? 222 : 705, 300, 'hand']]); await pulls(p, shoot, 0.8 * (tall ? 562.5 : 1777.8)); } },
  { title: `Through time, nothing${T}`, project: a('through-time'), play: at(3) },
  { title: `Steps on the Floor${T}`, project: room('steps-on-floor', ['Points'], {}, tall), play: async (p, shoot) => { p.people = feet(0, 0); p.go(300); await shoot('empty'); for (let k = 1; k <= 90; k++) { p.people = feet(3, k); p.go(34); if (k % 3 === 0) await shoot('three walk'); } for (let k = 91; k <= 120; k++) { p.people = feet(30, k); p.go(34); if (k % 3 === 0) await shoot('thirty'); } p.people = feet(0, 0); p.go(900); await shoot('they are gone'); } },
  { title: `Somebody at the Door${T}`, project: door(tall), play: async (p, shoot) => { p.people = feet(0, 0); p.go(1500); await shoot('empty'); p.people = floor([[0.15, 0.1], [2.4, 0.9]]); p.go(900); await shoot('somebody'); } },
  { title: `How Many Are Here${T}`, project: room('how-many', ['Count'], {}, tall), play: async (p, shoot) => { for (const [k, name] of [[0, 'nobody'], [2, 'few'], [5, 'some'], [30, 'many']] as const) { p.people = feet(k, 1); p.go(400); await shoot(name); } } },
  { title: `Large Buttons${T}`, project: room('large-buttons', ['Points', 'Ids'], { 'Button 3': 'Maybe' }, tall), play: async (p, shoot) => { p.people = feet(0, 0); p.go(500); await shoot('three'); const a = (p.of('places', p.run('block:large-buttons')).At as { x: number; y: number }[])[1]!; p.people = floor([[a.x * 0.0036, a.y * 0.0036]]); p.go(800); await shoot('somebody stands'); p.go(500); await shoot('pressed'); } },
  { title: `Large Buttons, four${T}`, project: room('large-buttons', ['Points'], { 'Button 1': 'The forest', 'Button 2': 'The sea', 'Button 3': 'The hills', 'Button 4': 'Again, please' }, tall), play: async (p, shoot) => { p.go(500); await shoot('four'); } },
  { title: `Visit${T}`, project: visit(tall), puck: true, play: async (p, shoot) => { p.go(3000).tap('block:attract').go(450); await shoot('Attract to Film'); p.go(7950); await shoot('Film to Quiz'); } },
]; });
/** Other colours, a light ground, long words. */
shots.push({ title: 'Quiz, other colours', project: give(alone('quiz', { Colour: { r: 0.45, g: 0.85, b: 0.8 }, Ground: { r: 0.07, g: 0.05, b: 0.16 }, Answers: 3, 'Question 1': 'Pourquoi les feuilles des arbres changent-elles de couleur à la fin de l’été ?', '1: Answer 1': 'Parce que la lumière diminue', '1: Answer 2': 'Parce qu’il fait plus chaud et plus sec', '1: Answer 3': 'Parce qu’elles dorment' }), 'it', {}), play: answer });

/** Yes to a name that a hand has chosen meanwhile. */
const asks = (p: Player, values: Record<string, Value>): Player => { const q = give(p.project, 'it', values); (p as { project: Project }).project = q; p.now = { ...p.now, play: changeProject(p.now.play, q) }; return p; };
const edit = (p: Player, edits: Edit[]): Player => { const q = change(p.project, edits); (p as { project: Project }).project = q; p.now = { ...p.now, play: changeProject(p.now.play, q) }; return p; };
/** The puck to the next name of the ring. */
const turn = (p: Player): Player => { for (let k = 0; k < 20; k++) { p.angle -= 33 / 20; p.go(20); } return p.go(300); };
shots.push(
  { title: 'Point at it', project: pointed({ Dark: 0.45 }), play: async (p, shoot) => { p.go(1500); await shoot('one'); asks(p, { Thing: 'Bench' }).go(280); await shoot('on the way'); p.go(1500); await shoot('another one'); asks(p, { Thing: '' }).go(250); await shoot('it goes'); } },
  { title: 'Point at it, outside', project: pointed({ Thing: 'Lantern', Words: 'La lanterne du village', 'Puck At': { x: 0, y: 380 } }), play: async (p, shoot) => { (p as { project: Project }).project = give(p.project, 'camera', { Distance: 640, Pitch: 0.02, 'Target X': 500 }); p.now = { ...p.now, play: changeProject(p.now.play, p.project) }; p.go(2500); await shoot('at the edge'); } },
  { title: 'Links', project: linked(), play: async (p, shoot) => { p.go(200); await shoot('it comes'); p.go(6000); await shoot('one sure and one maybe'); (p as { project: Project }).project = give(p.project, 'deals', { Who: '' }); p.now = { ...p.now, play: changeProject(p.now.play, p.project) }; p.go(400); await shoot('it goes'); p.go(2500); await shoot('nobody asks'); } },
  { title: 'Room for the puck', project: roomy({ x: -300, y: -40 }), play: at(0.1, 0.8, 4) },
  { title: 'Words that make room', project: told(), play: async (p, shoot) => { for (const t of [1, 3, 5, 8]) { p.go(t * 1000 - p.t); await shoot(`${t} s`); } asks(p, { Text: 'La lanterne éclaire le banc toute la nuit', Angle: 90 }).go(1500); await shoot('one, turned'); } },
  { title: 'Day and night', project: sunny(), play: async (p, shoot) => { for (const Hour of [6.2, 7.5, 13, 19.3, 20.2, 23, 3]) { asks(p, { Hour }).go(500); await shoot(`${Hour} h`); } } },
  { title: 'Way through scales', project: scaled(), play: async (p, shoot) => { p.go(500); await shoot('stop 0'); for (const Stop of [1, 2, 3]) { asks(p, { Stop }).go(1500); await shoot(`on the way to ${Stop}`); p.go(2500); await shoot(`stop ${Stop}`); } } },
  { title: 'Living scales, stops', project: living().scales!, play: async (p, shoot) => { for (const Stop of [1, 2]) { edit(p, [{ do: 'setInput', graph: 'root', id: 'way', name: 'Stop', input: { value: Stop } }]).go(5000); await shoot(`stop ${Stop}`); } } },
  { title: 'Living clear, off', project: change(living().clear!, [{ do: 'setInput', graph: 'root', id: 'lens', name: 'Blur Clear', input: { value: false } }]), play: at(1) },
  { title: 'Living village, night', project: village().at(-1)!, puck: true, play: async (p, shoot) => { edit(p, [{ do: 'setSetting', graph: 'root', id: 'clock', name: 'Value', value: 22 }]).go(6000); turn(p).go(6000); await shoot('the Miller'); } },
  // Drawn image by image: the particles only live in what is drawn. Nobody, then the Miller asks, then the puck is gone.
  { title: 'Living village, a stream begins', project: village()[4]!, puck: true, play: async (p, shoot) => { p.go(500); await shoot('0 nobody'); turn(p); for (let k = 1; k <= 20; k++) { p.go(200); await shoot(`asked ${k / 5} s`); } p.puck = null; for (let k = 1; k <= 30; k++) { p.go(200); await shoot(`lifted ${k / 5} s`); } } },
  { title: 'Living village, a wrong name', project: change(village().at(-1)!, [{ do: 'setSetting', graph: 'root', id: 'names', name: 'List', value: 'Farmer, Millar, Baker, Smith' }]), puck: true, play: async (p, shoot) => { p.go(500); for (let k = 0; k < 4; k++) turn(p); p.go(6000); await shoot('the Farmer'); } },
  // Every patch of docs/INTERACTIVE-LIVING-SCENES.md, and the village after each step.
  ...Object.entries(living()).filter(([k]) => k !== 'things').map(([k, project]): Shot => ({ title: `Living ${k}`, project, puck: true, play: k === 'actor' ? at(1, 8.5) : k === 'day' ? at(0.2) : at(6) })),
  ...village().map((project, i): Shot => ({ title: `Living village ${i + 1}`, project, puck: true, play: async (p, shoot) => { p.go(500); if (i > 2) { await shoot('nobody asks'); turn(p).go(6000); } await shoot('asked'); } })),
);

const { open } = createRequire(import.meta.url)('../../ix-draw/test/window.cjs'), w = await open('index.html');
let bad = 0; const cells: { title: string; url: string }[] = [], began = Date.now();
try {
  await w.run(async (files: Record<string, string>) => {
    const { ix } = window as any, all: Record<string, any> = {};
    for (const [k, v] of Object.entries(files)) { const im = new Image(); im.src = `data:image/png;base64,${v}`; await im.decode(); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; c.getContext('2d')!.drawImage(im, 0, 0); const t = new ix.THREE.CanvasTexture(c); t.colorSpace = ix.THREE.SRGBColorSpace; all[k] = { texture: t, width: im.width, height: im.height }; }
    const films = Object.keys(files).filter(k => k.startsWith('film/')).length;
    ix.more.leaf = (p: any) => (p.kind === 'film' ? all[`film/${Math.min(films - 1, Math.floor((p.time ?? 0) / 500))}`] : all[p.file]) ?? null;
  }, files);
  for (const s of shots.filter(s => !words.length || words.some(x => s.title.toLowerCase().includes(x.toLowerCase())))) {
    const p = new Player(s.project, { puck: s.puck ?? false, ...(s.tables && { tables: s.tables }), ...(s.folders && { folders: s.folders }) }); let told = nothingDrawn();
    await s.play(p, async (name, touches = []) => {
      const { out } = p.now, from = s.project.root.wires.find(x => x.to[0] === 'wall')!.from, wall = out.values[`0/${from[0]}`]?.[from[1]] as Picture | null, title = `${s.title} · ${name}`;
      if (!wall) { bad++; console.log(`${title}: no picture`); return; }
      const d = drawn(out.values, { values: [wall as unknown as Value], keys: [] }, told, out.visit.now); told = d.state;
      // What the engine does with a mix or a stack is done here by a filter that changes nothing.
      const end: Drawn = { run: 9999, node: 'end', use: 'artlux/colour-fx@1', in: { Picture: wall as unknown as Value, Brightness: 0, Contrast: 1, Saturation: 1, Hue: 0 }, set: {}, since: 0 };
      const r = await w.run(async (list: Drawn[], gone: string[], t: number, at: { x: number; y: number }[]) => {
        const { ix } = window as any, D = ix.drawer, k = '9999/end'; D.tell(list, gone); let m = D.pictures([k], { t, dt: 1000 / 60, seed: 1 });
        for (let i = 0; i < 300 && D.waiting().length; i++) { await ix.wait(10); m = D.pictures([k], { t, dt: 0, seed: 1 }); }
        const said = D.said().problems.map((p: { key: string; text: string }) => `${p.key}: ${p.text}`), q = m.get(k); if (!q) return { said, url: null, heard: [] };
        const heard = at.map(p => { D.said(); D.tap(k, p, 'down', 1); D.tap(k, p, 'up', 1); const s = D.said(); return { taps: s.events.map((e: { key: string; pin: string }) => `${e.key} ${e.pin}`), which: s.outs.filter((o: { pin: string }) => o.pin === 'Which').map((o: { value: unknown }) => o.value) }; });
        const { width, height, data } = ix.pixels(q), c = document.createElement('canvas'); c.width = width; c.height = height; c.getContext('2d')!.putImageData(new ImageData(data, width, height), 0, 0); return { said, heard, url: c.toDataURL('image/png'), size: `${width}x${height}` };
      }, [...d.changed, end], d.gone, p.t, touches.map(([x, y]) => ({ x, y }))) as { said: string[]; heard: { taps: string[]; which: unknown[] }[]; url: string | null; size?: string };
      touches.forEach(([x, y, hears], i) => { const h = r.heard[i]!, got = [...h.taps.map(t => out.visit.runs[Number(t.split('/')[0])]?.node ?? t), ...h.which].join(' ') || 'nobody', ok = got === hears || (hears !== 'nobody' && got.startsWith(`${hears} `)); if (!ok) bad++; console.log(`${title}: a finger at ${x}, ${y}: ${got}${ok ? '' : `, not ${hears}`}`); });
      // The picture of a wrong name is there to show that it is said.
      for (const x of [...r.said, ...p.said]) { if (!(title.includes('a wrong name') && x.endsWith('not in Keys: "Miller"'))) bad++; console.log(`${title}: ${x}`); }
      if (r.url) { w.save(join(folder, `${title.replace(/[^\w ,]+/g, '').replace(/ +/g, '-')}.png`), r.url); cells.push({ title, url: r.url }); } else { bad++; console.log(`${title}: nothing drawn`); }
    });
    await w.run((gone: string[]) => (window as any).ix.drawer.tell([], gone), [...told.all.keys(), '9999/end']);
    console.log(`${((Date.now() - began) / 1000).toFixed(0)} s ${s.title}`);
  }
  for (const [name, tall] of [['sheet', false], ['sheet-tall', true]] as const) {
    const some = cells.filter(c => / tall /.test(c.title) === tall); if (!some.length) continue;
    w.save(join(folder, `${name}.png`), await w.run(async (cells: { title: string; url: string }[], W: number, H: number, across: number) => {
      const B = 24, c = document.createElement('canvas'), g = c.getContext('2d')!; c.width = W * across; c.height = (H + B) * Math.ceil(cells.length / across); g.fillStyle = '#16181c'; g.fillRect(0, 0, c.width, c.height); g.font = '14px sans-serif';
      for (const [i, x] of cells.entries()) { const im = new Image(); im.src = x.url; await im.decode(); const X = i % across * W, Y = Math.floor(i / across) * (H + B); g.imageSmoothingQuality = 'high'; g.drawImage(im, X + 2, Y, W - 4, H); g.fillStyle = '#c8ccd4'; g.fillText(x.title, X + 6, Y + H + 17); }
      return c.toDataURL('image/png');
    }, some, tall ? 270 : 640, tall ? 480 : 360, tall ? 7 : 3));
  }
  for (const e of w.errors.filter((e: string) => !/warning X\d+/.test(e))) { bad++; console.log(e); }
} finally { await w.stop(); }
console.log(`${cells.length} pictures, ${bad} faults`); if (bad) process.exitCode = 1;
