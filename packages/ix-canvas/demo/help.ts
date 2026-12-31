// Help for the demo: those of @artlux/ix-help when they are there (`?help=all`), and a few of its own that the walk knows by heart.
import { dateText, foldersOf, pucksOf, readCsv } from '@artlux/ix-contracts';
import type { GraphNode, Hand, HelpPatch, Lesson, Project } from '@artlux/ix-contracts';
import { changeProject, playFrame, startPlay, testTable } from '@artlux/ix-play';
import { createFeed, createSim } from '@artlux/ix-puck';
import { createElement } from 'react';
import { createLive } from '../src/index.ts';
import { contentOfFiles } from './reel.ts';
import { looksOf } from './looks.ts';
import type { FilesSide, HelpRun, HelpSide } from '../src/index.ts';

/** With an editor of the corners, as the app gives one. */ const MAPS = new URLSearchParams(location.search).get('help') === 'own';
/** What the clock of this PC says, for *LocalTime*. */
export const wall = () => { const d = new Date(), day = new Date(d).setHours(0, 0, 0, 0); return { ms: d.getTime() - day, day: d.getDay() || 7, date: dateText(d.getFullYear(), d.getMonth() + 1, d.getDate()) }; };
const piece = (name: string, nodes: Record<string, GraphNode>, wires: Project['root']['wires']): Project => ({ format: 1, name, channels: {}, pucks: {}, blocks: {}, room: { format: 1, outputs: { table: { kind: 'table', name: 'Table', widthMm: 1660, heightMm: 930 } } }, root: { nodes, wires } });
const note = (Text: string, x: number): GraphNode => ({ use: 'artlux/note@1', at: [x, -90], set: { Text } });
const damper: HelpPatch = { use: 'artlux/damper@1', title: 'A soft follower', tryThis: 'Pull Time of Damper: it gets lazy.', show: 'table', project: piece('Damper', {
  note: note('LFO goes up and down.\nDamper follows it, softly.', 0), lfo: { use: 'artlux/lfo@1', at: [0, 0] }, damper: { use: 'artlux/damper@1', at: [240, 0] } }, [{ from: ['lfo', 'Wave'], to: ['damper', 'Input'] }]) };
const own: Record<string, HelpPatch> = { 'artlux/damper@1': damper,
  'artlux/lfo@1': { use: 'artlux/lfo@1', title: 'Up and down by itself', tryThis: 'Change Speed.', show: 'table', project: piece('LFO', { note: note('A wave that never stops.', 0), lfo: { use: 'artlux/lfo@1', at: [0, 0] } }, []) },
  automata: { title: 'States and arrows', tryThis: 'Watch the state that is lit.', show: 'table', project: piece('Automata', { note: note('One state is lit at a time.', 0), logic: { use: 'automata', name: 'Logic', at: [0, 0], machine: { first: 'one', states: { one: { name: 'One', at: [0, 0] }, two: { name: 'Two', at: [208, 0] } }, arrows: [{ id: 'a1', from: 'one', to: 'two', when: { after: 2000 } }, { id: 'a2', from: 'two', to: 'one', when: { after: 2000 } }] } } }, []) } };
const onWall = (title: string): HelpPatch => { const p = piece('Wall', { note: note('A colour on a screen.', 0), fill: { use: 'artlux/fill@1', at: [0, 0] }, wall: { use: 'artlux/screen@1', name: 'Wall', at: [240, 0], set: { Output: 'wall' } } }, [{ from: ['fill', 'Picture'], to: ['wall', 'Picture'] }]); return { use: 'artlux/screen@1', title, tryThis: 'Pull a corner.', show: 'mapping', project: { ...p, room: { format: 1, outputs: { wall: { kind: 'screen', name: 'Wall', width: 1920, height: 1080 } } } } }; };
/** `?help=own`: with more patches about the node that one writes oneself, for the row that goes from one to the next. */
const three = (title: string, use = 'artlux/three@1'): HelpPatch => ({ use, title, tryThis: 'Open the code.', show: 'outputs', project: piece('Yours', { note: note('Code of your own.', 0), mine: { use: 'artlux/three@1', at: [0, 0] } }, []) });
const yours: Record<string, HelpPatch> = { ...own, 'artlux/three@1': three('ThreeJS: a picture made by code'), 'own:drawing': three('A drawing: lines that move'), 'own:touch': three('Touch: it follows the hand'), 'own:film': three('A film: pictures through code'), 'own:many': three('Many: a hundred at once'), 'own:block': { ...damper, use: 'block', title: 'A block: the code, ready to use again' }, 'artlux/screen@1': onWall('Screen: a picture on a wall'), 'screen:slices': onWall('Slices: one picture in parts') };
const ownLessons: Lesson[] = [
  { id: 'soft', title: 'Make a light softer', tryThis: 'A wave, a follower, and a wire between them.', show: 'table', steps: ['Look at the numbers of LFO: they never stop.', 'Pull Time of Damper to the right.', 'Press Tab, write "add", press Enter.'], project: damper.project },
  { id: 'states', title: 'Two states', tryThis: 'What the piece does, and when.', show: 'table', steps: ['Open Logic with a double click.'], project: own.automata!.project } ];

const theirs = Object.values(import.meta.glob<{ HELP?: Record<string, HelpPatch>; LESSONS?: Lesson[] }>('../../ix-help/src/index.ts', { eager: true }))[0];
/** The tables of the help. In the app the main process reads them. */
const tables = Object.fromEntries(Object.entries(import.meta.glob<string>('../../ix-help/assets/*.csv', { query: '?raw', import: 'default', eager: true })).map(([f, text]) => { const file = f.replace(/^.*\/assets\//, 'assets/'); return [file, readCsv(new TextEncoder().encode(text), file)]; }));
const folders = foldersOf(Object.keys(import.meta.glob('../../ix-help/assets/**/*', { query: '?url' })).map(f => f.replace(/^.*\/assets\//, 'assets/')));
/** As the app plays the piece itself, only smaller: a table, a visit and a picture of its own. */
function play(project: Project): HelpRun {
  const t = Object.values(project.room.outputs).find(o => o.kind === 'table'), feed = createFeed(), sim = createSim({ feed, table: t?.kind === 'table' ? { w: t.widthMm, h: t.heightMm } : { w: 1660, h: 930 }, objects: project.room.objects, pucks: pucksOf(project) }), live = createLive(), from = performance.now();
  let { play: run, out } = startPlay(project, 0, { table: testTable(project), clock: wall(), tables, folders }), hands: Hand[] = [], on = true;
  const image = () => {
    if (!on) return;
    const now = performance.now() - from, frames = [...sim.frames()], mine = hands; hands = [];
    for (const f of frames) mine.push(...(f.hands ?? []).map(h => ({ ...h, t: now })));
    const r = playFrame(run, { t: now, hands: mine, touch: [...(frames.at(-1)?.touch ?? [])], clock: wall(), tables, folders, ...(frames.at(-1)?.people && { people: frames.at(-1)!.people! }) });
    run = r.play; out = r.out; feed.push(r.out); live.push({ room: r.out.room, visit: run.visit, values: r.out.values, log: r.out.log, fired: r.out.fired });
    requestAnimationFrame(image);
  };
  image(); (window as unknown as { helps: number }).helps = ((window as unknown as { helps?: number }).helps ?? 0) + 1;
  const looks = looksOf(() => out, () => run.project); Object.assign(window, { helpLooks: looks });
  return { live, looks, ...(MAPS && { outputs: { map: (id: string) => createElement('div', { className: 'help-map' }, `The corners of ${id}`) } }), puck: { feed, sim }, hand: h => { hands.push({ ...h, t: performance.now() - from } as Hand); }, change: p => { run = changeProject(run, p); }, stop: () => { on = false; (window as unknown as { helps: number }).helps--; } };
}
/** The files of the help, and for the piece those that its nodes name. `?bring`: one more can come from this PC, slowly. */
const HELP_FILES = Object.keys(import.meta.glob('../../ix-help/assets/**/*', { query: '?url' })).map(f => f.replace(/^.*\/assets\//, 'assets/')), OF = { film: /\.(mp4|mov|webm)$/, image: /\.(png|jpe?g)$/, drawing: /\.svg$/, sky: /\.hdr$/, model: /\.gl(b|tf)$/, scene: /\/scene\.json$/, font: /\.(ttf|otf|ttc|woff2?)$/, sound: /\.(wav|mp3|ogg|m4a|flac)$/, table: /\.(csv|tsv)$/, folder: /\/[^/]+\/[^/]*\.(png|jpe?g)$/ };
const picks = (all: () => readonly string[]): FilesSide => ({ list: async kind => [...new Set(all().filter(f => OF[kind].test(f)).map(f => (kind === 'scene' || kind === 'folder' ? f.replace(/\/[^/]*$/, '') : f)))].sort().map((file, i) => ({ file, size: 2e5 * (i + 1) ** 3 })) });
export function filesOf(has: string[], bring: boolean): FilesSide & { has: string[] } {
  const told = new Set<() => void>(), side = { has, ...picks(() => side.has), onChange: (f: () => void) => { told.add(f); return () => { told.delete(f); }; } } as FilesSide & { has: string[] };
  if (bring) side.bring = async (kind, o) => {
    for (let i = 0; i <= 10; i++) { if (o.signal.aborted) return { ok: false, reason: '' }; o.progress(i, 10); await new Promise(r => setTimeout(r, 40)); }
    if (kind !== 'film') return { ok: false, reason: 'This file cannot be read' };
    side.has = [...side.has, 'assets/new.mp4']; for (const f of told) f(); return { ok: true, file: 'assets/new.mp4' };
  };
  return side;
}
export const helpOf = (params: URLSearchParams): HelpSide => ({ patches: params.get('help') === 'all' && theirs?.HELP ? theirs.HELP : params.get('help') === 'own' ? yours : own, lessons: params.get('help') === 'all' && theirs?.LESSONS ? theirs.LESSONS : ownLessons, play, files: picks(() => HELP_FILES), content: contentOfFiles(picks(() => HELP_FILES), true, tables) });
