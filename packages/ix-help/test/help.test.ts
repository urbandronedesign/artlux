// What makes a help patch worth opening, for every one of them: it is there, it is small, the check is silent, it runs, and the node it is about does something.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { drawn, lanesIn, nothingDrawn, ON_PAGE, wantedByRoom, wantsOf } from '@artlux/ix-graph';
import { clockLater, foldersOf, FORMAT, layerPins, LIBRARY, libraryPins, MAKES, NOON, readCsv, SHELVES, STARTERS, TALKS, THREE_CODE } from '@artlux/ix-contracts';
import type { Graph, Hand, HelpPatch, Lesson, PlayOut, Project, ShowFacts, Value } from '@artlux/ix-contracts';
import { checkProject, graphs, nodeSize, openProject, pinsOfNode, regionOf, saveProject } from '@artlux/ix-project';
import { handsOf, playFrame, echo, startPlay, TEST_TABLE, testFeet, touchable } from '@artlux/ix-play';
import { HELP, helpOf, LESSONS } from '../src/index.ts';
import { THREE } from '../src/codes.ts';
import { LESSON_DONE } from '../src/own.ts';
import { PUCK_HANDS } from '../src/widgets.ts';
import { FILMS, FILM_MS, hiddenSet, inCode, KITE, KITE_PINS, MIDDLE, pictureRoom, PLANETS } from '../src/make.ts';

const HELPS = Object.values(HELP), ALL: HelpPatch[] = [...HELPS, ...LESSONS], root = new URL('../', import.meta.url), NOTE = 'artlux/note@1', EDGE = ['in', 'out', NOTE];
const isOf = (key: string, use: string) => use === key || helpOf(use) === key || (key === 'foreach' || key === 'repeat') && ALL.some(h => use.startsWith('block:') && h.project.blocks[use.slice(6)]?.region?.kind === (key === 'repeat' ? key : 'each'));
/** Where the idea of a patch is: the graph that opens first. */
const ideaOf = (h: HelpPatch): { path: string; graph: Graph } => graphs(h.project).sort((a, b) => 'rpb'.indexOf(a.path[0]!) - 'rpb'.indexOf(b.path[0]!)).find(g => h.use && Object.values(g.graph.nodes).some(n => isOf(h.use!, n.use))) ?? { path: 'root', graph: h.project.root };

test('every node of the library has its patch, and nothing else has one: a new node without help is stopped here', () => {
  const things = [...Object.keys(LIBRARY), 'automata', 'block', 'puck', 'channel', 'foreach', 'repeat'].sort();
  assert.deepEqual(things.filter(u => !HELP[u]), [], 'these have no help patch: write one in packages/ix-help/src');
  assert.deepEqual(Object.keys(HELP).filter(k => !/^(own|screen|how):/.test(k)).sort(), things);
  // What a person can choose on a shelf opens something, and so does what stands on a canvas.
  for (const u of [...SHELVES.flatMap(s => s.groups.flatMap(g => g.uses)), 'block:intro', 'puck:menu', 'automata']) assert.ok(HELP[helpOf(u)], u);
  assert.deepEqual(Object.keys(LIBRARY).filter(u => !SHELVES.some(s => s.groups.some(g => g.uses.includes(u)))), [], 'these stand on no shelf: nobody finds them');
  for (const [use, h] of Object.entries(HELP)) {
    if (use.startsWith('own:')) assert.ok(isOf(h.use!, h.use === 'block' ? 'block' : THREE_CODE)); else if (use.startsWith('screen:')) assert.equal(h.use, 'artlux/screen@1'); else if (use.startsWith('how:')) { assert.ok(things.includes(h.use!), use); assert.ok(h.words && h.words.split(', ').length >= 3, `${use}: nobody finds it without words`); } else assert.equal(h.use, use);
    if (use === 'channel') assert.ok(Object.keys(h.project.channels).length); else assert.ok(graphs(h.project).some(g => Object.values(g.graph.nodes).some(n => isOf(h.use!, n.use))), `${use}: its patch does not contain it`);
  }
});

test('small, and few words', () => {
  const bad: string[] = [], ok = (is: unknown, what: string) => { if (!is) bad.push(what); };
  for (const h of ALL) {
    const { graph } = ideaOf(h), l = Object.values(graph.nodes), notes = graphs(h.project).flatMap(g => Object.values(g.graph.nodes)).filter(n => n.use === NOTE).map(n => String(n.set!.Text)), here = l.filter(n => n.use === NOTE).length, rest = l.filter(n => !EDGE.includes(n.use)).length;
    ok(rest >= 3 && rest <= (/makes room|who does what|a word on a ball|flight over islands|PdSound: water|the blade that one hears|floor that answers|^Winner/.test(h.title) ? 9 : 8) /* A floor that answers: a zone on each side and one for the whole floor. WorldToScreen: a flat sheet over a 3D scene, so two Renderers; a finger and a puck: each has its own MovePoints, or a lifted puck would go on pushing. Relations: the question and its answers are both seen. A flight: land, water, the way and the camera */, `${h.title}: ${rest} nodes`); ok(here >= 1 && here <= 3, `${h.title}: ${here} notes`);
    const said: [string, number][] = [[h.title, 40], [h.tryThis, 160], ...notes.map((n): [string, number] => [n, 140]), ...((h as Lesson).steps ?? []).map((s): [string, number] => [s, 120])];
    for (const [text, most] of said) { ok(text.trim() && text.length <= most, `${h.title}: ${text.length} letters, ${most} at most: ${text}`); ok(!/[—–;]/.test(text), `${h.title}: a sentence that is two: ${text}`); }
    // Many readers have English as their second or third language.
    for (const [text] of said.slice(1)) for (const s of text.split(/(?<=[.?!:])\s+/)) ok(s.split(/\s+/).length <= 18, `${h.title}: a long sentence: ${s}`);
  }
  assert.deepEqual(bad, []);
  assert.equal(new Set(ALL.map(h => h.title)).size, ALL.length);
  assert.equal(LESSONS.length, 21); assert.equal(new Set(LESSONS.map(l => l.id)).size, 21);
  LESSONS.forEach(l => { assert.ok(!/^\d/.test(l.title), 'its number is its place in the list'); assert.ok(l.steps.length >= 3 && l.steps.length <= 6, l.title); });
});

/** The order of wires in a file means nothing, and saving sorts them. */
const plain = (p: Project): Project => { const q = structuredClone(p); for (const g of graphs(q)) g.graph.wires.sort((a, b) => (JSON.stringify(a) < JSON.stringify(b) ? -1 : 1)); return q; };
test('it opens like any project, and the check has nothing to say, not even a warning', () => {
  const has = (f: string) => existsSync(new URL(f, root));
  for (const h of ALL) {
    assert.deepEqual(checkProject(h.project, libraryPins, has).map(p => p.text), [], h.title);
    const again = openProject(saveProject(h.project)); assert.ok(again.ok, h.title); assert.deepEqual(plain(again.project), plain(h.project), h.title);
    assert.equal(h.project.format, FORMAT);
  }
});

/** All that one may be told to do, one text after the other. */
const orders = (h: HelpPatch) => [h.tryThis, ...((h as Lesson).steps ?? [])];
interface Field { name: string; unit?: string | undefined; min?: number | undefined; max?: number | undefined; choices?: readonly string[] | undefined; now: Value | undefined; /** A wire gives it: the Inspector shows what comes, and no field. */ wired?: boolean }
/** Every field of a patch that has a name and takes a value, as the Inspector shows it. */
function fieldsOf(p: Project): Field[] {
  return graphs(p).flatMap(({ path, graph }) => Object.entries(graph.nodes).flatMap(([id, n]) => {
    const pins = pinsOfNode(p, path, id, libraryPins)!, of = (l: typeof pins.in, now: (name: string) => Value | undefined): Field[] => l.map(s => ({ ...s, now: now(s.name) ?? (s as { value?: Value }).value }));
    const fed = new Set(graph.wires.filter(w => w.to[0] === id).map(w => w.to[1]));
    return [...of(pins.in, k => { const i = n.in?.[k]; return i && 'value' in i ? i.value : undefined; }).map(f => ({ ...f, wired: fed.has(f.name) })), ...of(pins.set ?? [], k => n.set?.[k]),
      ...(n.machine?.arrows ?? []).flatMap(a => [...('after' in a.when ? [{ name: 'Seconds', unit: 'ms', min: 1, now: a.when.after }] : []), { name: 'Fade', unit: 'ms', min: 0, max: 60000, now: a.fade ?? 0 }])];
  }));
}
/** What is stored in ms is shown, and typed, in seconds (scaleOf in ix-canvas). */
const stored = (f: Field, n: number) => (f.unit === 'ms' ? n * 1000 : n);
test('a number in the text is the number that one types: the field is there, in this unit, and it changes something', () => {
  const bad: string[] = []; let told = 0;
  for (const h of ALL) {
    /* Also an input that one of the steps makes. */ const fields = [...fieldsOf(h.project), ...orders(h).flatMap((t): Field[] => [...t.matchAll(/ write (\w+) and press Enter/g)].map(m => ({ name: m[1]!, now: 0 })))], notes = graphs(h.project).flatMap(g => Object.values(g.graph.nodes)).filter(n => n.use === NOTE).map(n => String(n.set!.Text));
    for (const t of [...orders(h), ...notes]) {
      if (/thousandth|millisecond|\d ?ms\b/i.test(t)) bad.push(`${h.title}: nobody sees thousandths: ${t}`);
      // "Length of the Timeline is 8": as it is shown.
      for (const [, name, n] of t.matchAll(/\b([A-Z]\w+)(?: of the \w+)? is (\d+(?:\.\d+)?)\b/g)) { const l = fields.filter(f => f.name === name && f.unit === 'ms'); if (l.length && !l.some(f => f.now === stored(f, +n!))) bad.push(`${h.title}: ${name} is not ${n}`); }
    }
    for (const t of orders(h)) for (const [, name, , to] of t.matchAll(/\b(?:[Ss]et|[Cc]hange) ([A-Z][A-Za-z ]*?)(?: of ((?:the )?[^:,.]+?))? to (-?\d+(?:\.\d+)?|[A-Z]\w+)/g)) {
      told++;
      const l = fields.filter(f => f.name === name), n = Number(to), number = Number.isFinite(n);
      if (!l.length) bad.push(`${h.title}: there is no ${name}`);
      else if (l.every(f => f.wired) && !orders(h).some(o => /\bwire\b/.test(o))) bad.push(`${h.title}: a wire gives ${name}, so there is no field: say that one pulls it off first`);
      else if (!number) { if (!l.some(f => f.choices?.includes(to!) && f.now !== to)) bad.push(`${h.title}: ${name} cannot become ${to}`); }
      // Longer than a minute: nobody waits for that in a help. It is what "4000" for a Length was.
      else if (!l.some(f => stored(f, n) >= (f.min ?? -Infinity) && stored(f, n) <= (f.max ?? Infinity) && (f.unit !== 'ms' || n <= 60) && ((h as Lesson).steps || stored(f, n) !== f.now))) bad.push(`${h.title}: ${name} to ${to}`);
    }
  }
  assert.deepEqual(bad, []);
  assert.ok(told > 25, `only ${told} were found: the search no longer reads the texts`);
});
test('what one is told to click has this name, and a file that one chooses is there', () => {
  const bad: string[] = [], has = readdirSync(new URL('assets', root)); let told = 0;
  for (const h of ALL) {
    const all = graphs(h.project).flatMap(g => Object.values(g.graph.nodes)), kind = (use: string) => LIBRARY[use]?.name ?? (use === 'automata' ? 'Automata' : '');
    // A name of its own stands on the node instead of its kind. The Inspector shows both, but one looks for it on the canvas.
    const names = new Set([...all.map(n => n.name ?? (kind(n.use) || h.project.pucks[n.use.slice(5)]?.name || h.project.blocks[n.use.slice(6)]?.name || '')), ...all.flatMap(n => Object.values(n.machine?.states ?? {}).map(s => s.name)), ...Object.values(h.project.blocks).flatMap(b => [...b.inputs, ...b.outputs].flatMap(p => p.group ?? []))]);
    // A name with the ending of a file lies as soon as another one is chosen.
    for (const n of all) if (n.name && /\.\w{2,4}$/.test(n.name)) bad.push(`${h.title}: a node is called ${n.name}`);
    // The room puts its outputs in the order of their names: "the second strip" would be another one there.
    for (const t of [...orders(h), ...all.filter(n => n.use === NOTE).map(n => String(n.set!.Text))]) if (/\b(?:first|second|third) (?:strip|screen|wall)/i.test(t) && !/a third strip appears/.test(t) || /two strips: the (?:first|second) one/.test(t)) bad.push(`${h.title}: call it by its name: ${t}`);
    for (const t of orders(h)) {
      for (const [, a] of t.matchAll(/\b(?:[Dd]ouble-click|[Cc]lick) (?:the )?(?:node |strip |state )?([A-Z]\w+)/g)) { told++; if (!names.has(a!)) bad.push(`${h.title}: nothing is called ${a}`); }
      for (const [f] of t.matchAll(/\b[\w-]+\.(?:mp4|jpg|png|csv)\b/g)) if (!has.includes(f)) bad.push(`${h.title}: there is no ${f}`);
      if (/choose [\w-]+\.(mp4|jpg|png)/i.test(t) && !/in the list of File/.test(t)) bad.push(`${h.title}: say where a file is chosen: ${t}`);
    }
  }
  assert.deepEqual(bad, []); assert.ok(told > 15, `only ${told}`);
});
test('nothing that one must see or tap lies under puck 1, which is there from the start', () => {
  for (const h of ALL.filter(h => !['outputs', 'mapping', 'people'].includes(h.show))) for (const n of Object.values(h.project.root.nodes)) {
    const v = (k: string) => { const i = n.in?.[k]; return i && 'value' in i ? i.value : undefined; }, at = v('At') as { x: number; y: number } | undefined;
    if (!/transform-[23]d/.test(n.use) || h.project.root.wires.some(w => w.to[1] === 'At' && h.project.root.nodes[w.to[0]] === n && /touches|push-away/.test(h.project.root.nodes[w.from[0]]!.use))) continue;
    const onPuck = h.project.root.wires.some(w => w.to[1] === 'At' && h.project.root.nodes[w.to[0]] === n), x = (onPuck ? MIDDLE.x : at?.x ?? 0) + Number(v('Translate X') ?? 0), y = (onPuck ? MIDDLE.y : at?.y ?? 0) + (n.use.includes('3d') ? 0 : Number(v('Translate Y') ?? 0));
    assert.ok(Math.hypot(x - MIDDLE.x, y - MIDDLE.y) > 200, `${h.title}: at ${x}, ${y}`);
  }
});

test('the code in the help of ThreeJS is the one a new node begins with, and only says more', () => {
  const bare = (s: string) => s.replace(/\s*\/\/.*$/gm, '').trim(); assert.equal(bare(String(THREE.Code)), bare(STARTERS['3D'].code)); assert.ok(LESSON_DONE.Code.includes('open = inputs.Open;') && /^ *out\('Light', open\);$/m.test(LESSON_DONE.Code));
});

const files = (d: string): string[] => readdirSync(new URL(d, root), { withFileTypes: true }).flatMap(e => (e.isDirectory() ? files(`${d}/${e.name}`) : [`${d}/${e.name}`]));
test('its files are there, none is left over, and all are small', () => {
  const text = JSON.stringify(ALL), used = [...new Set([...text.matchAll(/assets\/[\w./-]+/g)].map(m => m[0]))], all = files('assets');
  for (const u of used) assert.ok(existsSync(new URL(u, root)), u);
  // A person may choose any film or picture in the steps: these count as used.
  const chosen = [...Object.values(FILMS), 'assets/arrow.png', 'assets/hills.jpg'];
  assert.deepEqual(all.filter(f => ![...used, ...chosen].some(u => f === u || f.startsWith(`${u}/`))), []);
  assert.ok(all.reduce((n, f) => n + statSync(new URL(f, root)).size, 0) < 3e6);
  const json = JSON.parse(readFileSync(new URL(`${KITE}/scene.json`, root), 'utf8')), pins = layerPins(KITE_PINS);
  assert.equal(pins.wrong, null); assert.deepEqual(JSON.parse(KITE_PINS), { inputs: json.inputs, events: json.events });
  // How long a film is, from its own header (mvhd): Length and Loop in the patches count on it.
  for (const f of Object.values(FILMS)) { const b = readFileSync(new URL(f, root)), i = b.indexOf('mvhd') + 4; assert.equal(b.readUInt32BE(i + 16) / b.readUInt32BE(i + 12) * 1000, FILM_MS, f); }
});

// ── places ──
interface Box { x: number; y: number; w: number; h: number }
/** As ix-canvas/src/geometry.ts draws a Note; its other sizes are taken on the safe side. */
function noteBox(text: string, width: number) {
  const most = Math.max(1, Math.floor((width - 16) / 7)); let lines = 0;
  for (const part of text.split('\n')) { let at = 0; lines++; for (const word of part.split(' ')) { if (at && at + 1 + word.length > most) { lines++; at = 0; } at += (at ? 1 : 0) + word.length; } }
  return { w: width, h: lines * 20 + 8 };
}
function boxes(h: HelpPatch, path: string, g: Graph): (Box & { id: string })[] {
  // The edges of a frame stand around its inside, and a frame is as large as that.
  const inside = regionOf(h.project, path);
  return Object.entries(g.nodes).filter(([, n]) => !inside || n.use !== 'in' && n.use !== 'out').map(([id, n]) => {
    if (regionOf(h.project, n.use)) return { id, x: n.at[0], y: n.at[1], ...nodeSize(h.project, path, g, id) };
    const at = { id, x: n.at[0], y: n.at[1] }, pins = pinsOfNode(h.project, path, id, libraryPins)!, wired = new Set(g.wires.filter(w => w.to[0] === id).map(w => w.to[1]));
    if (n.use === NOTE) return { ...at, ...noteBox(String(n.set!.Text), n.set!.Width as number) };
    if (n.machine) return { ...at, w: Math.max(...Object.values(n.machine.states).map(s => s.at[0] + s.name.length * 8.2 + 62)) + 80, h: 176 + Math.max(...Object.values(n.machine.states).map(s => s.at[1])) };
    // What a page thing looks like is not written on its node: only its file of settings knows, so its rows are not counted here (its own test asks the canvas).
    const set = ON_PAGE.has(n.use) ? 0 : (pins.set ?? []).filter(s => s.kind !== 'content' && s.name !== 'Output' && !inCode(n.use, s.name) && !hiddenSet(n, s, wired) && (s.name !== 'Tracks' || n.set?.Tracks) && !(n.use === 'artlux/led-strip@1')).length;
    return { ...at, w: 168, h: 24 + pictureRoom(n) + 24 * (pins.in.filter(p => !p.optional || wired.has(p.name)).length + pins.out.filter(p => !p.optional).length + set + (n.use === 'in' || n.use === 'out' || n.use.startsWith('block:') ? 1 : 0)) };
  });
}
/** The last nodes, whose picture is seen on themselves: a patch without a screen ends there. */
const ends = (h: HelpPatch): string[] => Object.entries(h.project.root.nodes).filter(([id, n]) => pictureRoom(n) && !h.project.root.wires.some(w => w.from[0] === id)).map(([id]) => id);
test('from left to right, and nothing lies on anything', () => {
  for (const h of ALL) for (const { path, graph } of graphs(h.project)) {
    const all = boxes(h, path, graph);
    all.forEach((a, i) => { for (const b of all.slice(i + 1)) assert.ok(a.x >= b.x + b.w + 8 || b.x >= a.x + a.w + 8 || a.y >= b.y + b.h + 8 || b.y >= a.y + a.h + 8, `${h.title}, ${path}: ${a.id} and ${b.id}`); });
    // What a node gives goes somewhere: a value that nobody takes would explain nothing.
    for (const [id, n] of Object.entries(graph.nodes)) if (!n.machine && n.use !== 'in' && !Object.values(graph.nodes).some(a => Object.values(a.machine?.states ?? {}).some(s => s.play === id)) && !ON_PAGE.has(n.use) && !(/* It writes the channel. */ n.use === 'artlux/channel@1' && graph.wires.some(w => w.to[0] === id)) && !ends(h).includes(id) && TALKS[n.use]?.does !== 'says' && pinsOfNode(h.project, path, id, libraryPins)!.out.length) assert.ok(graph.wires.some(w => w.from[0] === id), `${h.title}, ${path}: nobody takes what ${id} gives`);
    // One wire may go back: the event that comes home to the Layer, and the loop of a FrameDelay. Two would be a knot.
    const x = (id: string) => graph.nodes[id]!.at[0]; assert.ok(graph.wires.filter(w => x(w.to[0]) <= x(w.from[0])).length <= 2, `${h.title}, ${path}`);
  }
  // The node that is explained is in the middle: something before it, or something after it, and for most of them both.
  for (const h of HELPS.filter(h => h.use !== NOTE && h.use !== 'channel')) { const { graph } = ideaOf(h), mine = Object.keys(graph.nodes).filter(id => isOf(h.use!, graph.nodes[id]!.use)); assert.ok(mine.length === 1 || h.use !== 'block' && graph.wires.some(w => mine.includes(w.from[0]) || mine.includes(w.to[0])) || mine.length === 2, h.title); }
});

// ── it runs ──
type Out = PlayOut;
/** The hand of `tryThis`, for what does not move by itself. `tap`: a finger, short. `turn`: the puck. `lift`: the puck away and back. `press`: the first thing that can be touched. */
const NEEDS: Record<string, 'tap' | 'turn' | 'press' | 'pull' | 'kite' | 'thing' | 'place' | 'code' | 'pinch' | 'part' | 'lane' | 'object' | 'disc' | 'key'> = { 'artlux/key-in@1': 'key', 'artlux/drag@1': 'disc', 'artlux/table-object@1': 'object', 'how:touch-each': 'lane', 'how:room': 'turn', 'how:pd-water': 'tap', 'how:pd-turbine': 'tap', 'how:pd-own': 'tap', 'artlux/touch-gesture@1': 'pinch', 'artlux/touch-orbit@1': 'pinch', 'artlux/model-parts@1': 'part', 'own:touch': 'code', 'how:score': 'tap', 'how:chance': 'tap', 'how:colour': 'pull', 'artlux/touch-3d@1': 'thing', 'artlux/touch-2d@1': 'thing', 'artlux/touch-places@1': 'place', automata: 'tap', 'artlux/animator@1': 'tap', 'artlux/show@1': 'tap', 'artlux/osc-sender@1': 'tap', 'artlux/touches@1': 'tap', 'artlux/map-range@1': 'turn', 'artlux/divide@1': 'turn', 'artlux/equal@1': 'turn', ...Object.fromEntries(['and', 'random-item', 'sample-hold', 'counter', 'mono-flop', 'random', 'format-text', 'randomizer', 'relations', 'hit-zone', 'audio-player', 'video-in', 'audio-in', 'engine-sound', 'underwater-sound', 'noise-sound', 'tone-sound', 'sound-place', 'pd-sound'].map(w => [`artlux/${w}@1`, 'tap' as const])), 'artlux/puck@1': 'turn', 'artlux/transform-2d@1': 'turn', 'artlux/layer@1': 'kite', puck: 'press', channel: 'pull',
  ...Object.fromEntries(['button', 'radial-menu', 'button-ring', 'toggle', 'carousel', 'dial', 'arc-slider', 'step-ring', 'time-ring', 'xy-pad'].map(w => [`artlux/${w}@1`, 'press' as const])), ...Object.fromEntries(Object.entries(PUCK_HANDS).map(([use, id]) => [use, id === 'puck' ? 'turn' as const : 'press' as const])) };
/** These only name something, or draw it: what they give never changes, so that is looked for where it is seen. */
const NAMES = ['artlux/random-spread@1', 'artlux/film-info@1', 'artlux/video-file@1', 'artlux/image-file@1', 'artlux/ndi-receiver@1', 'artlux/spout-receiver@1', 'artlux/scene-file@1', /* Gives only an event. */ 'artlux/changed@1', NOTE];
/** Its sound is all it gives: the last test here listens for it. */
const ONLY_HEARD = ['how:pd-own'];
/** Its lamps read the picture, which nobody draws here: the strip is looked at in the app (tests/interactive/floor-blocks.cjs strip). */
const ONLY_SAMPLED = ['how:strip-where'];

/** What the window of the app says of the sound, the camera and the microphone (renderer/av.ts). */
const AV = (f: number) => ({ sounds: { 'assets/bell.wav': { ms: 1600, level: Array.from({ length: 80 }, (_, i) => 1 - i / 80) } }, cameras: { '': { is: 'running' as const, width: 640, height: 480 } }, mics: { '': { is: 'running' as const, level: f % 60 / 60, bass: f % 40 / 40, middle: 0.5, treble: f % 30 / 30 } } });
/** As the app reads it from the project. */
const FOLDERS = foldersOf(readdirSync(new URL('assets/day/', root)).map(f => `assets/day/${f}`));
const TABLES = { [PLANETS]: readCsv(readFileSync(new URL(PLANETS, root)), PLANETS) };
const LONG = Object.fromEntries(Object.values(FILMS).map(f => [f, FILM_MS]));
/** Ten seconds, with a hand between 4 and 6. Every image must be free of faults. Returns what each node gave, and what the room showed. */
function run(h: HelpPatch, hand?: string) {
  /** Its objects stand there; the hand turns them, then takes them away. */ const stands = (s: number) => Object.keys(h.project.room.objects ?? {}).filter(() => s < 5 || s >= 6).map(object => ({ object, at: { x: 415, y: 465 }, angle: s < 4 ? 0 : (s - 4) * 90 }));
  /** A hand on each wall for hands, which moves. */ const walls = (s: number) => Object.fromEntries(Object.values(h.project.room.areas ?? {}).filter(a => a.kind === 'touch').map(a => [a.name, { width: 6, height: 3, heard: true, touch: true as const, people: [{ id: 9, x: Math.sin(s / 3), y: Math.cos(s / 4), speed: 1, direction: 0 }] }]));
  /** Two people, and one more while the hand is there. */ const crowd = (s: number) => h.show === 'people' && { people: { ...walls(s), Floor: { width: 6.4, height: 3.6, heard: true, /* As the simulated floor of the app: it stands for every area. */ all: true as const, people: [1, 2, ...(s >= 4 && s < 6 ? [3] : [])].map(id => ({ id, x: Math.sin(s / 3 + id), y: Math.cos(s / 4 + id), speed: 1, direction: 90 })) } } };
  const puck = !['outputs', 'mapping', 'people'].includes(h.show); let { play, out } = startPlay(h.project, 0, { table: TEST_TABLE, clock: NOON, films: LONG, tables: TABLES, folders: FOLDERS, av: AV(0), objects: stands(0), ...crowd(0) }), angle = 0, touched = 0, told = nothingDrawn(); const last = ends(h).map(id => `0/${id}`);
  const seen = new Map<string, Set<string>>(), note = (o: Out) => { for (const s of o.said ?? []) { const k = `said ${s.device}`; if (!seen.has(k)) seen.set(k, new Set()); seen.get(k)!.add(JSON.stringify([o.visit.now, s])); } for (const [k, v] of [...Object.entries(o.values).map(([k, v]) => [k.slice(k.indexOf('/') + 1), v] as const), ...Object.entries({ ...o.room.screens, ...o.room.strips, ...o.room.sampled, ...o.room.pieces, table: [o.values, /* What stands in a frame is on the table too. */ [...lanesIn(o.values)?.lanes.values() ?? []].map(l => l.values)] }).map(([k, v]) => [`room ${k}`, v] as const), ['channels', o.visit.channels] as const, ['pucks', o.visit.pucks] as const, ['runs', o.visit.runs] as const]) { if (!seen.has(k)) seen.set(k, new Set()); const s = seen.get(k)!; if (s.size < 900) s.add(JSON.stringify(v)); }
    // What the page is told of each thing it draws, for the last picture and for the outputs.
    const d = drawn(o.values, { values: [...wantedByRoom(h.project, o.values), ...last.map(k => o.values[k]?.Picture)], keys: last }, told, o.visit.now); told = d.state; for (const x of d.all.values()) { const k = `drawn ${x.node}`, s = seen.get(k) ?? new Set(); seen.set(k, s); if (s.size < 900) s.add(JSON.stringify(x.in)); } };
  const from = (f: number) => {
    const s = f / 60, hands: Omit<Hand, 't'>[] = [], touch = puck ? testFeet(1, MIDDLE.x, MIDDLE.y, angle) : [];
    if (!hand || s < 4 || s >= 6) return { hands, touch };
    if (hand === 'turn') { angle += 120 / 120; return { hands, touch: testFeet(1, MIDDLE.x, MIDDLE.y, angle) }; }
    // Three taps.
    if (hand === 'tap' && (s - 4) % 0.6 < 0.2 && s < 5.6) touch.push({ id: 7, x: 300, y: 300 });
    // A finger on the third of five: only that run hears it.
    if (hand === 'lane' && f % 40 === 0) hands.push({ kind: 'press', run: lanesIn(out.values)!.frames.get('0/tiles')![2]!, node: 'touch', pin: 'Tapped' } as never);
    // Two fingers that go apart.
    // A finger on the first disc, which then goes to the right.
    if (hand === 'disc') touch.push({ id: 7, x: 307 + (s - 4) * 200, y: 206 });
    if (hand === 'pinch') touch.push({ id: 7, x: 300 - (s - 4) * 40, y: 300 }, { id: 8, x: 380 + (s - 4) * 40, y: 300 });
    // What the page says of a tap: name, which, place, size, and that it was a finger (ix-draw/test/three-d-real.cjs).
    if (hand === 'part' && f === 240) hands.push({ kind: 'gave', run: 0, node: 'parts', values: { Answer: ['Roof', 0, 0, 700, 0, 300, 1] } } as never);
    if (hand === 'thing' && f === 240) hands.push({ kind: 'press', run: 0, node: 'touch', pin: 'Tapped' } as never);
    // What the page says: here nobody draws, so nobody knows the hill (ix-draw/test/crowd-real.cjs).
    if (hand === 'place' && f === 240) hands.push({ kind: 'gave', run: 0, node: 'places', values: { Places: [{ kind: 'transform', m: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 40, 899, 0, 1] }], Count: 1 } } as never);
    // What its code says when a finger comes: here no code runs (tests/interactive/own-nodes.cjs).
    if (hand === 'code' && f === 240) hands.push({ kind: 'press', run: 0, node: 'stones', pin: 'Touched' } as never, { kind: 'gave', run: 0, node: 'stones', values: { Colour: { r: 1, g: 0, b: 0 } } } as never);
    if (hand === 'kite' && f === 240) { const k = Object.keys(out.values).find(k => k.endsWith('/layer'))!; hands.push({ kind: 'press', run: +k.split('/')[0]!, node: 'layer', pin: 'Tapped' } as never); }
    if ((hand === 'press' || hand === 'pull') && f % 30 === 0) {
      const id = PUCK_HANDS[h.use ?? ''], things = touchable(h.project, out.visit, out.values), x = things.find(x => x.node === id) ?? things.find(x => h.project.pucks[Object.keys(h.project.pucks)[0]!]!.graph.nodes[x.node]!.use === h.use) ?? things[0];
      assert.ok(x, `${h.title}: nothing can be touched`); const n = touched++, to: Value = x.kind === 'toggle' ? n % 2 === 0 : x.kind === 'pad' ? { x: 0.2 + n / 5, y: 0.5 } : n + 1, items = x.items ?? [], l = handsOf(h.project, x, x.kind === 'items' ? (x.front ? { to: items[(n + 1) % items.length]! } : { item: items[(n + 1) % items.length]! }) : { to });
      assert.ok(typeof l !== 'string', `${h.title}: ${l}`); hands.push(...l);
    }
    return { hands, touch };
  };
  /** Somebody presses Space twice a second while the hand is there. */
  const pressed = (f: number) => { if (hand !== 'key') return {}; const down = f >= 240 && f < 360 && f % 30 < 10, state = { code: 'Space', char: ' ', down, value: down ? 1 : 0 }; return { keys: { Keyboard: { there: true, now: down ? [state] : [], ...(f >= 240 && f < 360 && (f % 30 === 0 || f % 30 === 10) && { changes: [state] }) } } }; };

  const ok = (o: Out) => { assert.deepEqual(o.problems, [], h.title); assert.deepEqual(o.log.filter(l => l.kind === 'cut'), [], h.title); };
  ok(out);
  // Its patch says what it would do. Here a show plays it, and brings the next project when it is asked.
  // Nothing is sent: what is said to a device comes back from it, as the app does it for a help.
  let talk = echo(h.project.room.devices, undefined);
  let show: ShowFacts | undefined = h.use === 'artlux/show@1' ? { name: 'One', row: 1, left: 60_000, playing: true, there: true, names: ['One', 'Two'] } : undefined, came = 0;
  for (let f = 1; f <= 600; f++) { const t = f * 1000 / 60, { hands, touch } = from(f); if (show && out.show) { show = { ...show, name: 'Two', row: 2, there: false }; came = f + 30; } else if (show && f === came) show = { ...show, there: true }; ({ play, out } = playFrame(play, { t, clock: clockLater(NOON, t), films: LONG, tables: TABLES, folders: FOLDERS, av: AV(f), objects: stands(f / 60), ...crowd(f / 60), ...(show && { show }), ...((talk = echo(h.project.room.devices, talk, out.said)) && { talk }), ...pressed(f), hands: hands.map(x => ({ ...x, t })) as Hand[], touch })); ok(out); note(out); }
  return { seen, moved: (k: string) => (seen.get(k)?.size ?? 0) > 1 };
}
test('ten seconds without a fault, and the node of the patch really does something: by itself, or by the hand that `tryThis` names', () => {
  const still: string[] = [];
  for (const [key, h] of Object.entries(HELP)) {
    const need = NEEDS[key], r = run(h, need), { path, graph } = ideaOf(h), mine = Object.keys(graph.nodes).filter(id => isOf(h.use!, graph.nodes[id]!.use));
    const out = (id: string) => graph.nodes[id]!.set?.Output, any = Object.keys(graph.nodes).some(r.moved) || r.moved('channels'), room = [...r.seen.keys()].some(k => k.startsWith('room ') && r.moved(k)), pictured = [...r.seen.keys()].some(k => k.startsWith('drawn ') && r.moved(k));
    // Something is seen: on an output, or on the page or the table, whose drawing the app makes out of these values.
    assert.ok(room || ends(h).length && pictured || path.startsWith('puck:') && any || Object.keys(graph.nodes).some(id => graph.nodes[id]!.use === 'artlux/layer@1' && r.moved(id)), `${h.title}: nothing changes that anybody sees`);
    // The node itself: what it gives, or what stands on its output. For the things on a page the test of ix-puck looks at each one (tests/interactive/puck-help.test.ts).
    const its = h.use === 'channel' ? r.moved('channels') : NAMES.includes(h.use!) || ON_PAGE.has(h.use!) ? any : mine.some(id => r.moved(id) || r.moved(`room ${out(id)}`) || TALKS[h.use!]?.does === 'says' && r.moved(`said ${graph.nodes[id]!.set?.Device}`) || (r.seen.has(`drawn ${id}`) || /* A block that gives a drawing: its things move inside. */ ['block', 'foreach', 'repeat'].includes(h.use!)) && (pictured || room));
    if (!its && !ONLY_HEARD.includes(key) && !ONLY_SAMPLED.includes(key)) still.push(key);
    // Nobody is told to use a hand where none is needed, and the other way round.
    if (need) { const words = { tap: /\b[Tt]ap\b|finger/, turn: /[Tt]urn/, press: /[Pp]ress|[Ss]witch|[Tt]ap|[Pp]ull|[Tt]urn/, pull: /[Pp]ull/, kite: /[Tt]ap the kite/, thing: /^Tap/, lane: /^Tap/, pinch: /two fingers/i, disc: /^Pull a disc/, key: /press Space/, part: /^Tap/, place: /^Pull/, code: /^Tap/, object: /[Tt]urn/ }[need]; assert.match(h.tryThis, words, h.title); }
  }
  assert.deepEqual(still, [], 'these do nothing');
});
test('the lessons run too: with a finger on what can be touched, where there is a puck', () => {
  for (const l of LESSONS) { const r = run(l, /* It swims on the page: the graph knows only of the finger. */ l.id === 'shoal' ? 'place' : l.show === 'outputs' ? undefined : Object.keys(l.project.pucks).length ? 'press' : 'turn'); assert.ok([...r.seen.keys()].some(k => k.startsWith('room ') && r.moved(k)), l.title); }
});
test('a help that opens makes no noise: what is computed waits for the tap, and then it is heard', () => {
  for (const use of Object.keys(MAKES)) {
    const h = HELP[use]!, base = { table: TEST_TABLE, films: LONG, tables: TABLES, folders: FOLDERS }; let { play, out } = startPlay(h.project, 0, { ...base, clock: NOON }); const early: number[] = [], late: number[] = [];
    // One tap after 3 s.
    for (let f = 0; f <= 480; f++) { if (f) ({ play, out } = playFrame(play, { ...base, t: f * 1000 / 60, clock: clockLater(NOON, f * 1000 / 60), hands: [], touch: [...testFeet(1, MIDDLE.x, MIDDLE.y, 0), ...(f > 180 && f < 192 ? [{ id: 7, x: 300, y: 300 }] : [])] })); for (const [k, m] of wantsOf(out.values, play.frame.memory).made) if (out.values[k]!.Playing === true && m.volume * m.fade > 0) (f <= 180 ? early : late).push(f); }
    assert.deepEqual(early, [], `${h.title}: it sounds by itself`); assert.ok(late.length > 5, `${h.title}: nothing after the tap`);
  }
});
test('the patches of Pure Data wait for the tap too', () => {
  for (const key of ['artlux/pd-sound@1', 'how:pd-water', 'how:pd-turbine', 'how:pd-own']) {
    const h = HELP[key]!, base = { table: TEST_TABLE, films: LONG, tables: TABLES, folders: FOLDERS }; let { play, out } = startPlay(h.project, 0, { ...base, clock: NOON }); let early = 0, late = 0;
    for (let f = 1; f <= 300; f++) { ({ play, out } = playFrame(play, { ...base, t: f * 1000 / 60, clock: clockLater(NOON, f * 1000 / 60), hands: [], touch: [...testFeet(1, MIDDLE.x, MIDDLE.y, 0), ...(f > 120 && f < 132 ? [{ id: 7, x: 300, y: 300 }] : [])] }));
      // One that waits for an event sounds with the event, the others with their volume.
      for (const m of wantsOf(out.values, play.frame.memory).patches.values()) { const loud = key === 'how:pd-own' ? Object.values(m.hits).some(n => n > 0) : m.volume * m.fade > 0; if (loud) f <= 120 ? early++ : late++; } }
    assert.equal(early, 0, `${h.title}: it sounds by itself`); assert.ok(late > 5, `${h.title}: nothing after the tap`);
  }
});
