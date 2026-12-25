// The blocks as pictures, for one's own eyes: drawn by ix-draw in a hidden window, on the processor. It fails on what a drawer says.
//   node packages/ix-blocks/test/look.mts <folder> [word in the title …]
import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { drawn, nothingDrawn } from '@artlux/ix-graph';
import type { Drawn, Picture, Project, Value } from '@artlux/ix-contracts';
import { Player } from './player.ts';
import { alone, change, connect, give, visit } from './stage.ts';
import { n } from '../src/make.ts';

const [folder, ...words] = process.argv.slice(2); if (!folder) throw new Error('Where shall the pictures go?');
const lib = fileURLToPath(new URL('../library/', import.meta.url)), frames = join(folder, 'frames'); mkdirSync(frames, { recursive: true });
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', join(lib, 'film/examples/waves.mp4'), '-vf', 'fps=2', join(frames, '%02d.png')]);
const b64 = (f: string) => readFileSync(f).toString('base64');
const files: Record<string, string> = { 'assets/hills.jpg': b64(join(lib, 'slides/examples/hills.jpg')), 'assets/sea.png': b64(join(lib, 'slides/examples/sea.png')), 'assets/moon.png': b64(join(lib, 'slides/examples/moon.png')), ...Object.fromEntries(readdirSync(frames).map((f, i) => [`film/${i}`, b64(join(frames, f))])) };

const image = (p: Project, ...list: [file: string, to: string][]): Project => list.reduce((p, [f, to], i) => change(p, [{ do: 'addNode', graph: 'root', id: `file${i}`, node: { ...n(f.endsWith('mp4') ? 'video-file' : 'image-file', {}, { set: { File: `assets/${f}` } }), at: [-300, i * 150] } }, connect(`file${i}.${f.endsWith('mp4') ? 'Film' : 'Picture'}`, to)]), p);
interface Shot { title: string; project: Project; play: (p: Player, shoot: (name: string) => Promise<void>) => Promise<void>; puck?: boolean }
const at = (...times: number[]): Shot['play'] => async (p, shoot) => { for (const t of times) { p.go(t * 1000 - p.t); await shoot(`${t} s`); } };
const answer: Shot['play'] = async (p, shoot) => { p.go(2500); await shoot('asks'); p.tap('block:four-answers', 0).go(1500); await shoot('wrong answer'); p.tap('block:first-answer'.replace('first-answer', 'four-answers'), 1).go(9000); await shoot('fade to question 2'); };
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
  { title: `Visit${T}`, project: visit(tall), puck: true, play: async (p, shoot) => { p.go(3000).tap('block:attract').go(450); await shoot('Attract to Film'); p.go(7950); await shoot('Film to Quiz'); } },
]; });
/** Other colours, a light ground, long words. */
shots.push({ title: 'Quiz, other colours', project: give(alone('quiz', { Colour: { r: 0.45, g: 0.85, b: 0.8 }, Ground: { r: 0.07, g: 0.05, b: 0.16 }, Answers: 3, 'Question 1': 'Pourquoi les feuilles des arbres changent-elles de couleur à la fin de l’été ?', '1: Answer 1': 'Parce que la lumière diminue', '1: Answer 2': 'Parce qu’il fait plus chaud et plus sec', '1: Answer 3': 'Parce qu’elles dorment' }), 'it', {}), play: answer });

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
    const p = new Player(s.project, { puck: s.puck ?? false }); let told = nothingDrawn();
    await s.play(p, async name => {
      const { out } = p.now, from = s.project.root.wires.find(x => x.to[0] === 'wall')!.from, wall = out.values[`0/${from[0]}`]?.[from[1]] as Picture | null, title = `${s.title} · ${name}`;
      if (!wall) { bad++; console.log(`${title}: no picture`); return; }
      const d = drawn(out.values, { values: [wall as unknown as Value], keys: [] }, told, out.visit.now); told = d.state;
      // What the engine does with a mix or a stack is done here by a filter that changes nothing.
      const end: Drawn = { run: 9999, node: 'end', use: 'artlux/colour-fx@1', in: { Picture: wall as unknown as Value, Brightness: 0, Contrast: 1, Saturation: 1, Hue: 0 }, set: {}, since: 0 };
      const r = await w.run(async (list: Drawn[], gone: string[], t: number) => {
        const { ix } = window as any, D = ix.drawer, k = '9999/end'; D.tell(list, gone); let m = D.pictures([k], { t, dt: 1000 / 60, seed: 1 });
        for (let i = 0; i < 300 && D.waiting().length; i++) { await ix.wait(10); m = D.pictures([k], { t, dt: 0, seed: 1 }); }
        const said = D.said().problems.map((p: { key: string; text: string }) => `${p.key}: ${p.text}`), q = m.get(k); if (!q) return { said, url: null };
        const { width, height, data } = ix.pixels(q), c = document.createElement('canvas'); c.width = width; c.height = height; c.getContext('2d')!.putImageData(new ImageData(data, width, height), 0, 0); return { said, url: c.toDataURL('image/png'), size: `${width}x${height}` };
      }, [...d.changed, end], d.gone, p.t) as { said: string[]; url: string | null; size?: string };
      for (const x of [...r.said, ...p.said]) { bad++; console.log(`${title}: ${x}`); }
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
