// The blocks and the small patches: whole on the disk, silent in the check, and right when they are played.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { FIT, libraryPins } from '@artlux/ix-contracts';
import { drawn, nothingDrawn } from '@artlux/ix-graph';
import type { Edit, Part, Pin, Project, Value } from '@artlux/ix-contracts';
import { readLibrary } from '@artlux/ix-files';
import { checkProject, openLibrary, takeBlock } from '@artlux/ix-project';
import { libraryFiles } from '../bin/files.ts';
import { handsOf, shownPage, touchable } from '@artlux/ix-play';
import { BUILT } from '../src/index.ts';
import { automata, machine, n } from '../src/make.ts';
import { Player } from './player.ts';
import { alone, blockOf, change, connect, empty, give, place, visit } from './stage.ts';

const dir = fileURLToPath(new URL('../library/', import.meta.url)), BIG = BUILT.filter(b => b.card.sheet.shelf !== 'Patches'), ALL = BIG.map(b => b.card.id), PUCKS = BIG.filter(b => b.card.main.as === 'puck').map(b => b.card.id), WALLS = BIG.filter(b => Object.values(b.blocks).some(p => p.id === b.card.id && p.outputs.some(o => o.name === 'Wall'))).map(b => b.card.id);
const mainOf = (id: string): Part => { const { card, patches } = blockOf(id); return (patches.blocks[card.main.id] ?? patches.pucks[card.main.id])!; };
const silent = (p: Project, what: string) => assert.deepEqual(checkProject(p, libraryPins).map(x => x.text), [], what);
const quiet = (p: Player, what: string) => assert.deepEqual([...p.said], [], what);

test('library/ is what the sources say, and the app can read all of it', async () => {
  for (const [path, text] of Object.entries(libraryFiles())) assert.ok(existsSync(dir + path) && readFileSync(dir + path, 'utf8').replaceAll('\r\n', '\n') === text, `${path} is old: node packages/ix-blocks/bin/write.ts`);
  // On a slow PC it answers with what it has read so far, and goes on: ask again, but not for ever.
  let disk = await readLibrary(dir); for (const end = performance.now() + 120_000; disk.reading && performance.now() < end;) disk = await readLibrary(dir);
  assert.equal(disk.reading, undefined, 'all of it is read within two minutes');
  const { view } = openLibrary(disk, { kind: 'artlux', canWrite: false });
  assert.deepEqual(view.broken, []); assert.equal(view.id, 'artlux'); assert.deepEqual(view.blocks.map(b => b.card.id).sort(), BUILT.map(b => b.card.id).sort());
  for (const b of disk.blocks) assert.equal(Object.keys(b.files).length, Object.keys(libraryFiles()).filter(f => f.startsWith(`${b.folder}/`)).length, `${b.folder}: a file that no source writes`);
  for (const b of view.blocks) {
    assert.ok(!b.code, b.card.id);
    for (const [pin, v] of Object.entries(b.card.example ?? {})) { const p = mainOf(b.card.id).inputs.find(p => p.name === pin); assert.ok(p, `${b.card.id}: ${pin}`); if (p.kind === 'content' || p.kind === 'picture') assert.ok(existsSync(`${dir}${b.card.id}/examples/${v}`), String(v)); }
  }
});
test('each can be read: few nodes, few inputs, and a sentence for every pin', () => {
  for (const b of BUILT) for (const p of [...Object.values(b.blocks), ...Object.values(b.pucks)]) {
    const nodes = Object.values(p.graph.nodes).filter(x => x.use !== 'artlux/note@1'); assert.ok(nodes.length <= 15, `${p.id}: ${nodes.length} nodes`);
    for (const pin of [...p.inputs, ...p.outputs]) assert.ok(pin.about?.endsWith('.'), `${p.id}: ${pin.name}`);
    for (const pin of p.inputs) if (pin.kind === 'number') assert.ok(pin.value !== undefined && pin.min !== undefined && pin.max !== undefined, `${p.id}: ${pin.name}`);
  }
  for (const id of ALL) {
    const p = mainOf(id); assert.ok(p.inputs.filter(i => !i.more).length <= 5, id);
    for (const o of p.outputs) if (Object.hasOwn(FIT.gives, o.name)) assert.equal(o.kind, FIT.gives[o.name], `${id}: ${o.name}`);
  }
});
test('each one alone: nothing is wired, and it plays without a word', () => {
  for (const id of ALL) { const p = alone(id); silent(p, id); const r = new Player(p, { puck: PUCKS.includes(id) }).go(12_000); quiet(r, id); if (WALLS.includes(id)) assert.ok(r.of('it').Wall, id); }
});
/** Texts that are written in a form of their own: any other words are told to the author, and that is right. */
const FORMED = ['Table', 'There', 'In Ring', 'Names', 'Thing'];
test('all inputs at both ends, and on an upright screen', () => {
  const ends = (pin: Pin, high: boolean): Value | undefined => (pin.kind === 'number' ? (high ? pin.max : pin.min) : pin.kind === 'text' ? (high ? 'Une très longue ligne avec des accents éèàçœ '.repeat(8) : '') : pin.kind === 'switch' ? high : pin.kind === 'colour' ? (high ? { r: 1, g: 1, b: 1 } : { r: 0, g: 0, b: 0 }) : pin.kind === 'point' ? (high ? { x: 100, y: 100 } : { x: -100, y: -100 }) : undefined);
  for (const id of ALL) for (const high of [false, true]) {
    const values = Object.fromEntries(mainOf(id).inputs.flatMap(p => { const v = FORMED.includes(p.name) ? undefined : ends(p, high); return v === undefined ? [] : [[p.name, v]]; })), r = new Player(give(alone(id), 'it', values), { puck: PUCKS.includes(id) }).go(6000);
    quiet(r, `${id} ${high ? 'high' : 'low'}`); if (WALLS.includes(id)) assert.ok(r.of('it').Wall, id);
  }
  // Nobody says how the screen stands: what is drawn has its shape, in every state of the block.
  for (const id of WALLS) for (const tall of [false, true]) {
    const r = new Player(alone(id, {}, tall)).go(3000); quiet(r, id); assert.ok(!mainOf(id).inputs.some(p => p.name === 'Wide'), id);
    const sides = Object.values(r.now.out.values).flatMap(v => (typeof v.Width === 'number' && v.Height === 1000 ? [Math.round(v.Width)] : [])); assert.ok(sides.length, id); assert.deepEqual([...new Set(sides)], [tall ? 563 : 1778], id);
  }
});
test('all inputs wired', () => {
  const from: Record<string, [word: string, out: string, set?: Record<string, Value>]> = { number: ['add', 'Result'], text: ['format-number', 'Text'], switch: ['threshold', 'Above'], colour: ['from-hsl', 'Colour'], point: ['point-join', 'Point'], picture: ['image-file', 'Picture', { File: 'assets/hills.jpg' }], content: ['video-file', 'Film', { File: 'assets/waves.mp4' }], entity: ['sphere', 'Entity'], transform: ['transform-3d', 'Transform'], camera: ['orbit-camera', 'Camera'], list: ['separate', 'Parts'], event: ['animator', 'Finished', { Seconds: 2.5, Mode: 'Repeat' }] };
  for (const id of ALL) {
    let p = alone(id);
    mainOf(id).inputs.filter(pin => !FORMED.includes(pin.name)).forEach((pin, i) => { const [word, out, set] = from[pin.kind]!; p = change(p, [{ do: 'addNode', graph: 'root', id: `s${i}`, node: { ...n(word, typeof pin.value === 'number' ? { A: pin.value } : {}, set ? { set } : {}), at: [-400, i * 160] } }, connect(`s${i}.${out}`, `it.${pin.name}`)]); });
    silent(p, id); const r = new Player(p, { puck: PUCKS.includes(id) }).go(9000); quiet(r, id); if (WALLS.includes(id)) assert.ok(r.of('it').Wall, id);
  }
});

/** All values inside a block, told without the numbers of its runs. */
function inside(p: Player, node: string): string {
  const { runs } = p.now.out.visit, root = Object.values(runs).filter(r => r.node === node).sort((a, b) => b.id - a.id)[0]!, names = new Map<number, string>([[root.id, 'it']]);
  for (let more = true; more;) { more = false; for (const r of Object.values(runs)) if (r.parent !== null && names.has(r.parent) && !names.has(r.id)) { names.set(r.id, `${names.get(r.parent)}/${r.node}`); more = true; } }
  const all = Object.entries(p.now.out.values).flatMap(([k, v]) => { const i = k.indexOf('/'), name = names.get(Number(k.slice(0, i))); return name ? [[`${name}/${k.slice(i + 1)}`, v] as const] : []; }).sort(([a], [b]) => (a < b ? -1 : 1));
  // Clocks are sums of images: the same up to their last digits.
  return JSON.stringify(all, (k, v) => (k === 'run' ? names.get(v as number) : k === 'player' ? String(v).replace(/^\d+/, x => names.get(Number(x))!) : typeof v === 'number' ? Math.round(v * 1e4) / 1e4 + 0 : v));
}
/** What a hand does in it, in the middle. */
const ACTS: Record<string, (r: Player) => void> = { quiz: r => r.tap('block:four-answers', 1), story: r => r.tap('block:arrow-button', 0, 'next'), find: r => r.tap('block:thing-to-find', 0, 'thing2'), compare: r => r.finger('block:touch-across', 'down', 600).finger('block:touch-across', 'up', 600, true), 'through-time': r => r.finger('block:touch-across', 'down', 300).finger('block:touch-across', 'move', 500).finger('block:touch-across', 'up', 500) };
/** Another order each time: their own tests play a second round. */
const BY_CHANCE = new Set(['pairs', 'into-place']);
test('played twice it is the same: nothing is left from the time before', () => {
  const add = (id: string, use: Edit & { do: 'addNode' }): Edit[] => [{ ...use, id }];
  for (const id of WALLS.filter(id => !BY_CHANCE.has(id))) {
    let p = place(empty(), id, 'it', [0, 0]);
    p = change(p, [...add('logic', { do: 'addNode', graph: 'root', id: '', node: { ...automata('Logic', machine({ a: { name: 'A', play: 'it' }, b: { name: 'B' } }, [['a', 'b', { after: 7000 }], ['b', 'a', { after: 1000 }]])), at: [400, 0] } }), connect('logic.Wall', 'wall.Picture')]);
    const act = (r: Player) => { r.go(2000); ACTS[id]?.(r); r.go(3000); return inside(r, 'it'); }, r = new Player(p, { step: 1000 / 40 }), first = act(r); r.go(3000);
    assert.equal(r.t, 8000); assert.ok(first.length > 500, id); assert.equal(act(r), first, id); quiet(r, id);
  }
});

/** An Automata that counts how often the block says it. */
const heard = (p: Project, pin = 'finished'): Project => change(p, [{ do: 'addNode', graph: 'root', id: 'ear', node: { ...automata('Ear', machine(Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`n${i}`, { name: String(i) }])), Array.from({ length: 8 }, (_, i) => [`n${i}`, `n${i + 1}`, { word: 'Heard' }]))), at: [500, 900] } }, connect(`it.${pin}`, 'ear.Heard')]);
const loud = (r: Player) => Number(r.of('ear').State);
test('Attract: a touch anywhere says Start', () => { const r = new Player(heard(alone('attract'), 'Start')).go(1000).tap('block:attract').go(100); assert.equal(loud(r), 1); });
test('Film: finished at its end, or with Next; then it begins again', () => {
  const p = change(heard(alone('film', { Seconds: 5 })), [{ do: 'addNode', graph: 'root', id: 'key', node: { ...n('threshold', { Value: 0 }), at: [-300, 0] } }, connect('key.Goes Above', 'it.Next')]), r = new Player(p).go(4900);
  assert.equal(loud(r), 0); r.go(200); assert.equal(loud(r), 1); r.go(5000); assert.equal(loud(r), 2);
  r.hands.push({ t: r.t, kind: 'press', run: 0, node: 'key', pin: 'Goes Above' }); r.go(100); assert.equal(loud(r), 3); r.go(4800); assert.equal(loud(r), 3); r.go(300); assert.equal(loud(r), 4);
});
test('Film: with Seconds 0 it is as long as the film; 30 seconds when nobody knows it', () => {
  const p = change(heard(alone('film', {})), [{ do: 'addNode', graph: 'root', id: 'movie', node: { ...n('video-file', {}, { set: { File: 'assets/Sea.mp4' } }), at: [-300, 0] } }, connect('movie.Film', 'it.Film')]), r = new Player(p, { films: { 'assets/sea.mp4': 7000 } }).go(6900);
  assert.equal(loud(r), 0); r.go(200); assert.equal(loud(r), 1); quiet(r, 'film');
  const none = new Player(p).go(29_900); assert.equal(loud(none), 0); none.go(200); assert.equal(loud(none), 1);
});
test('Film: one image of ten seconds at the start does not make it wait for ever', () => {
  const r = new Player(heard(alone('film', { Seconds: 5 })), { step: 10_000 }).go(10_000); r.step = 33; r.go(6000); assert.ok(loud(r) >= 1);
});
const slide = (r: Player) => r.of('logic', r.run('block:slides')).State;
test('Slides: only as many as there are; Next, Back; finished after the last one', () => {
  const r = new Player(heard(alone('slides', { Seconds: 3, 'How many': 2 }))).go(2900); assert.equal(slide(r), 'Slide 1'); r.go(200); assert.equal(slide(r), 'Slide 2'); assert.equal(loud(r), 0);
  r.go(3200); assert.equal(loud(r), 1); assert.equal(slide(r), 'Slide 1');
  const keys = change(heard(alone('slides', { 'By itself': false })), [['a', 0], ['b', 200]].map(([id, y]): Edit => ({ do: 'addNode', graph: 'root', id: String(id), node: { ...n('threshold'), at: [-300, Number(y)] } })).concat([connect('a.Goes Above', 'it.Next'), connect('b.Goes Above', 'it.Back')]));
  const s = new Player(keys).go(50_000), key = (node: string) => { s.hands.push({ t: s.t, kind: 'press', run: 0, node, pin: 'Goes Above' }); s.go(200); return slide(s); };
  assert.equal(slide(s), 'Slide 1'); assert.equal(key('a'), 'Slide 2'); assert.equal(key('a'), 'Slide 3'); assert.equal(key('b'), 'Slide 2'); assert.equal(loud(s), 0); key('a'); key('a'); key('a'); assert.equal(loud(s), 1);
});
test('Title: it comes, goes and says finished; with 0 seconds it stays until Next', () => {
  const there = (r: Player) => r.of('there', r.run('block:title')).Amount as number, r = new Player(heard(alone('title', { Seconds: 5 }))).go(2500);
  assert.equal(there(r), 1); r.go(2400); assert.ok(there(r) < 0.2, 'the words go before the end'); assert.equal(loud(r), 0); r.go(200); assert.equal(loud(r), 1); r.go(2400); assert.equal(there(r), 1, 'and come again');
  const p = change(heard(alone('title', { Seconds: 0 })), [{ do: 'addNode', graph: 'root', id: 'key', node: { ...n('threshold'), at: [-300, 0] } }, connect('key.Goes Above', 'it.Next')]), s = new Player(p, { step: 100 }).go(600_000);
  assert.equal(there(s), 1); assert.equal(loud(s), 0); s.hands.push({ t: s.t, kind: 'press', run: 0, node: 'key', pin: 'Goes Above' }); s.go(200); assert.equal(loud(s), 1);
});
test('Story: a finger turns the pages both ways, the first has none before, and after the last it is finished', () => {
  const r = new Player(heard(alone('story', { 'How many': 3, Wait: 0 }))).go(1500), at = () => r.of('logic', r.run('block:story')).State, turn = (side: 'next' | 'back') => { r.tap('block:arrow-button', 0, side).go(1200); return at(); }, before = () => r.of('first', r.run('block:story-page')).Above;
  assert.equal(at(), 'Page 1'); assert.equal(before(), false); assert.equal(turn('next'), 'Page 2'); assert.equal(before(), true); assert.equal(turn('back'), 'Page 1'); assert.equal(turn('next'), 'Page 2'); assert.equal(turn('next'), 'Page 3'); r.go(100_000); assert.equal(at(), 'Page 3', 'nobody turns it');
  assert.equal(loud(r), 0); assert.equal(turn('next'), 'Page 1'); assert.equal(loud(r), 1); quiet(r, 'story');
  const keys = change(heard(alone('story')), [connect('a.Goes Above', 'it.Next'), connect('b.Goes Above', 'it.Back')].reduce((l: Edit[], e, i) => [...l, { do: 'addNode', graph: 'root', id: 'ab'[i]!, node: { ...n('threshold'), at: [-300, i * 200] } }, e], [])), s = new Player(keys).go(500), key = (node: string) => { s.hands.push({ t: s.t, kind: 'press', run: 0, node, pin: 'Goes Above' }); s.go(1200); return s.of('logic', s.run('block:story')).State; };
  assert.deepEqual(['a', 'a', 'b', 'a', 'a'].map(key), ['Page 2', 'Page 3', 'Page 2', 'Page 3', 'Page 4']); key('a'); assert.equal(loud(s), 1);
});
test('Find: each thing counts once, all of them end it, and the next visitor begins at nothing', () => {
  const r = new Player(heard(alone('find', { 'How many': 3, Wait: 0 }))).go(1000), count = () => Math.round(r.of('things', r.run('block:search')).Found as number), tap = (k: number) => { r.tap('block:thing-to-find', 0, `thing${k}`).go(600); return count(); };
  assert.deepEqual([count(), tap(2), tap(2), tap(1)], [0, 1, 1, 2]); r.go(60_000); assert.equal(count(), 2); assert.equal(loud(r), 0);
  assert.deepEqual([4, 5, 6].map(k => r.of('used', r.run('block:thing-to-find', `thing${k}`)).Above), [false, false, false], 'only three are there');
  assert.equal(tap(3), 3); r.go(5000); assert.equal(loud(r), 0, 'time to read'); r.go(1500); assert.equal(loud(r), 1); r.go(1500); assert.equal(count(), 0); quiet(r, 'find');
  const ear = new Player(heard(alone('find'), 'Found')).go(500); ear.tap('block:thing-to-find', 0, 'thing1').go(300); assert.equal(loud(ear), 1, 'it says Found');
  // Six at once is what the count must stand.
  const six = new Player(heard(alone('find', { 'How many': 6 }))).go(500); for (let k = 1; k <= 6; k++) six.tap('block:thing-to-find', 0, `thing${k}`); six.go(7000); assert.equal(loud(six), 1);
});
test('Things and actions: nothing at first; turned or tapped to a thing, an action gives its partners, and it ends without a hand', () => {
  const HARBOUR = 'Pilot | guides / is guided by | Ferry | sure | day\nPilot | guides / is guided by | Tanker | sure | night\nPilot | greets | Yacht\nTug | pulls / is pulled by | Tanker', p0 = alone('things-and-actions', { Table: HARBOUR, Actions: 'guides = Map\nis guided by = Back\ngreets = Star\npulls = Next\nis pulled by = Heart', When: 'day', Seconds: 5 });
  const r = new Player(p0, { puck: true }).go(500), of = (id: string) => r.of(id, r.run('puck:things-and-actions')), menu = (node: string) => { const { visit, values } = r.now.out; return touchable(p0, visit, values).find(t => t.node === node)!; };
  const tap = (node: string, item: string) => { const h = handsOf(p0, menu(node), { item }); if (typeof h === 'string') return h; for (const x of h) r.hands.push({ ...x, t: r.t } as never); r.go(100); return ''; }, thing = () => of('front').Output, now = () => [of('ring').Chosen, of('answer').Partners, of('answer').Now], turn = (by: number) => { for (let i = 0; i < 20; i++) { r.angle += by / 20; r.go(20); } r.go(300); };
  assert.deepEqual([thing(), menu('ring').items, now()], ['', [], ['', [], []]]); assert.match(tap('ring', 'guides'), /faint/);
  assert.equal(tap('cards', 'Pilot'), ''); assert.equal(thing(), 'Pilot', 'a tap on the one in front is enough'); assert.deepEqual(menu('ring').items, ['guides', 'greets']); assert.deepEqual(of('answer').Partners, [], 'no action yet');
  assert.equal(tap('ring', 'guides'), ''); assert.deepEqual(now(), ['guides', ['Ferry', 'Tanker'], [1, 0]], 'the one that cannot now keeps its place');
  turn(-33); assert.equal(thing(), 'Ferry'); assert.equal(of('ring').Chosen, '', 'a ferry guides nobody'); assert.deepEqual(menu('ring').items, ['is guided by']); assert.equal(tap('ring', 'is guided by'), ''); assert.deepEqual([of('answer').From, of('answer').To], [['Pilot'], ['Ferry']]);
  r.go(3000); turn(4); assert.equal(of('ring').Chosen, 'is guided by'); r.go(3000); assert.equal(of('ring').Chosen, '', 'nobody was there for five seconds'); assert.equal(thing(), 'Ferry'); assert.equal(tap('ring', 'is guided by'), ''); assert.equal(tap('ring', 'is guided by'), ''); assert.equal(of('ring').Chosen, '', 'tapped again');
  assert.equal(of('cards')['Turn Sign'], false, 'who has turned needs no sign');
  quiet(r, 'things-and-actions'); r.puck = null; r.go(3000); r.puck = 1; r.go(1000); assert.equal(thing(), '', 'the next visitor'); assert.equal(of('cards')['Turn Sign'], true);
  const few = new Player(give(p0, 'it', { 'In Ring': 'Tug, Pilot' }), { puck: true }).go(500), ring = Object.entries(few.now.out.values).find(([k]) => k.endsWith('/cards'))![1]; assert.deepEqual(ring.Things, ['Tug', 'Pilot'], 'the others are partners only'); quiet(few, 'a ring of two');
});
test('Dial: the puck turns the number, it stops at the ends, and starts again when it is lifted', () => {
  const r = new Player(alone('dial', { Lowest: -10, Highest: 30 }), { puck: true }).go(500), at = () => r.of('value', r.run('puck:dial')).Output as number, turn = (by: number) => { for (let i = 0; i < 30; i++) { r.angle += by / 30; r.go(1000 / 30); } r.go(500); return Math.round(at()); };
  assert.equal(at(), 10); assert.equal(r.of('ring', r.run('puck:dial')).Value, 50); assert.equal(turn(90), 20); assert.equal(turn(270), 30, 'the end'); assert.equal(turn(-180), 10);
  turn(90); r.puck = null; r.go(3000); assert.throws(() => at()); r.puck = 1; r.go(1000); assert.equal(Math.round(at()), 10, 'the next visitor'); quiet(r, 'dial');
  const ring = new Player(alone('dial', { Name: '', Lowest: -10, Highest: 30, Unit: 'm' }), { puck: true }).go(500), on = ring.of('ring', ring.run('puck:dial')); assert.deepEqual([on.Lowest, on.Highest, on.Unit, on['Show Text']], [-10, 30, 'm', false], 'the ring reads the same number');
  // Two of them in one project: each has a channel of its own.
  const two = place(place(empty(), 'dial', 'a', [0, 0]), 'dial', 'b', [0, 400]), names = Object.values(two.channels).map(c => c.name); assert.equal(new Set(names).size, 2, names.join());
  const set = (id: string) => Object.values(two.pucks[two.root.nodes[id]!.use.slice(5)]!.graph.nodes).find(x => x.use === 'artlux/dial@1')!.set!.Channel; assert.notEqual(set('a'), set('b')); for (const id of ['a', 'b']) assert.ok(two.channels[String(set(id))]);
});
test('Language: a button changes all words at once, the chosen one is lit, and an empty one is not there', () => {
  let p = alone('language', { 'Language 4': '' }); p = place(place(p, 'words-in-a-language', 'title', [400, 0]), 'words-in-a-language', 'more', [400, 300]);
  p = give(change(p, [connect('it.Number', 'title.Number'), connect('it.Number', 'more.Number')]), 'title', { 'Words 1': 'The sea', 'Words 2': 'La mer', 'Words 3': 'Das Meer' }); silent(p, 'language');
  const r = new Player(p, { puck: true }).go(500), says = () => [r.of('title').Words, r.of('more').Words, ...[r.of('it').Name].flat()], lit = () => [1, 2, 3, 4].map(k => r.of('logic', r.run('puck:language'))[`Is ${k}`]), press = (k: number) => { r.press(`button${k}`, 'Pressed', 'puck:language').go(200); };
  assert.deepEqual(says(), ['The sea', 'Words 1', 'English']); assert.deepEqual(lit(), [1, 0, 0, 0]); press(2); assert.deepEqual(says(), ['La mer', 'Words 2', 'Français']); assert.deepEqual(lit(), [0, 1, 0, 0]); press(3); press(3); assert.equal(says()[0], 'Das Meer'); press(1); assert.equal(says()[0], 'The sea');
  assert.deepEqual(touchable(r.project, r.now.out.visit, r.now.out.values).map(f => f.node).sort(), ['button1', 'button2', 'button3']);
  press(2); r.puck = null; r.go(3000); assert.deepEqual(says().slice(0, 2), ['The sea', 'Words 1'], 'lifted: the first language'); r.puck = 1; r.go(1000); assert.deepEqual(says(), ['The sea', 'Words 1', 'English'], 'the next visitor'); quiet(r, 'language');
});
/** A block with a line one moves: a finger puts it, a puck pushes it, it stops at both ends and does not jump when the puck is lifted. */
const slides = (id: string, start: number, width: number) => {
  const part = `block:${id}`, p = change(heard(alone(id, { Wait: 0 })), [{ do: 'addNode', graph: 'root', id: 'puck', node: { ...n('puck', {}, { set: { Which: '1' } }), at: [-300, 0] } }, connect('puck.Turns', 'it.Turn')]), r = new Player(p, { puck: true }).go(1000), at = () => Math.round((r.of('value', r.run(part)).Value as number) * 100) / 100;
  const turn = (by: number) => { for (const end = r.angle + by; Math.abs(end - r.angle) > 0.1;) { r.angle += Math.sign(by) * Math.min(6, Math.abs(end - r.angle)); r.go(1000 / 30); } r.go(1500); return at(); }, A = 'block:touch-across', x = (part: number) => (part - 0.5) * width, tap = (part: number) => { r.finger(A, 'down', x(part)).finger(A, 'up', x(part), true).go(1500); return at(); };
  const near = (a: number, b: number, what: string) => assert.ok(Math.abs(a - b) < 0.03, `${id}, ${what}: ${a}, not ${b}`);
  near(at(), start, 'the start'); near(tap(1), 1, 'right end'); near(tap(0), 0, 'left end'); near(tap(1), 1, 'right end again'); near(turn(90), 1, 'it stops'); near(turn(-90), 0.75, 'and comes back at once'); near(tap(0.5), 0.5, 'a finger'); near(turn(90), 0.75, 'the puck goes on from there'); near(turn(720), 1, 'two turns');
  near(turn(-180), 0.5, 'half'); r.puck = null; near((r.go(3000), at()), 0.5, 'lifted'); r.puck = 1; near((r.go(3000), at()), 0.5, 'put down again');
  // A finger pulls it. Image by image: it glides to the finger, it never jumps there, and then it is under the finger.
  const now = () => r.of('value', r.run(part)).Value as number; let last = now(), most = 0; const go = (ms: number) => { for (let i = 0; i < ms / 20; i++) { r.go(20); most = Math.max(most, Math.abs(now() - last)); last = now(); } return at(); };
  r.finger(A, 'down', x(0.8)); near(go(40), 0.55, 'it begins softly'); near(go(1000), 0.8, 'under the finger'); assert.ok(most < 0.1, `${id}: ${most} of the way in one image is a jump`);
  for (let k = 80; k > 30; k--) { r.finger(A, 'move', x(k / 100)); go(20); } near(now(), 0.34, 'a little behind the hand'); near(go(600), 0.31, 'and then there'); r.finger(A, 'move', x(1.4)); near(go(1000), 1, 'beside the picture: the end'); r.finger(A, 'move', x(0.2)); near(go(1000), 0.2, 'and back'); r.finger(A, 'up', x(0.2)); near(go(1000), 0.2, 'let go: it stays'); near(turn(90), 0.45, 'the puck goes on from there');
  // The second finger has it. When one is lost, nothing moves.
  r.finger(A, 'down', x(0.4)); near(go(800), 0.4, 'the first'); r.finger(A, 'down', x(0.9)); near(go(800), 0.9, 'the second'); r.finger(A, 'lost'); near(go(800), 0.9, 'lost'); quiet(r, id);
};
test('Before and after: a finger puts the line, a puck moves it on, and it stops at both ends', () => slides('compare', 0.5, 16000 / 9));
test('Living pattern: only the chosen shader is told to the drawer, its time never jumps, and it ends when it should', () => {
  for (const [k, word] of [[1, 'noise-fx'], [2, 'cells-fx'], [3, 'water-fx'], [4, 'plasma-fx'], [5, 'stripes-fx']] as const) for (const Mirror of [0, 6]) {
    const r = new Player(alone('pattern', { Pattern: k + 0.3, Mirror })).go(300), { out } = r.now, all = [...drawn(out.values, { values: [r.of('it').Wall!], keys: [] }, nothingDrawn(), out.visit.now).all.values()].map(d => d.use.slice(7, -2)).filter(u => u.endsWith('-fx'));
    assert.deepEqual(all.sort(), [word, ...(Mirror ? ['kaleidoscope-fx'] : [])].sort()); quiet(r, word);
  }
  const r = new Player(alone('pattern', { Speed: 2 }), { step: 100 }), time = () => r.of('clock', r.run('block:pattern')).Time as number; let last = (r.go(100), time()), most = 0; for (let i = 0; i < 4000; i++) { r.go(100); most = Math.max(most, Math.abs(time() - last)); last = time(); } assert.ok(most > 0.1 && most < 0.3, `${most} in a tenth of a second`);
  const e = new Player(heard(alone('pattern', { Seconds: 3 }))).go(2900); assert.equal(loud(e), 0); e.go(200); assert.equal(loud(e), 1);
});
test('Light mood: a list of colours that breathes between its limits; two copies do not disturb each other; the strip gets it from the Logic', () => {
  const L = (c: { r: number; g: number; b: number }) => (Math.max(c.r, c.g, c.b) + Math.min(c.r, c.g, c.b)) / 2, of = (r: Player, id = 'it') => (r.of(id).Light as { r: number; g: number; b: number }[]).map(L);
  const r = new Player(place(alone('light-mood', { Bright: 1, Least: 0.2 }), 'light-mood', 'other', [0, 400])).go(100), seen: number[] = []; for (let i = 0; i < 100; i++) { seen.push(...of(r)); r.go(200); }
  assert.equal(of(r).length, 24); assert.ok(Math.min(...seen) >= 0.0999 && Math.min(...seen) < 0.12 && Math.max(...seen) > 0.48 && Math.max(...seen) <= 0.5001, `${Math.min(...seen)} to ${Math.max(...seen)}`);
  const still = new Player(alone('light-mood', { Waves: 0 })).go(900); assert.equal(new Set(of(still).map(x => x.toFixed(6))).size, 1, 'all together'); assert.ok(of(new Player(alone('light-mood', { Bright: 0 })).go(900)).every(x => x === 0), 'dark');
  // Played, left and played again: the same.
  const bare = empty(); let p = place({ ...bare, room: { ...bare.room, outputs: { ...bare.room.outputs, strip: { kind: 'strip', name: 'Strip', count: 120, host: '127.0.0.1', universe: 0, channel: 1, order: 'rgb', protocol: 'artnet' } } } }, 'light-mood', 'it', [0, 0]); p = change(p, [{ do: 'addNode', graph: 'root', id: 'logic', node: { ...automata('Logic', machine({ a: { name: 'A', play: 'it' }, b: { name: 'B' } }, [['a', 'b', { after: 7000 }], ['b', 'a', { after: 1000 }]])), at: [400, 0] } }, { do: 'addNode', graph: 'root', id: 'strip', node: { ...n('led-strip', {}, { set: { Output: 'strip' } }), at: [900, 0] } }, connect('logic.Light', 'strip.Colour')]);
  const s = new Player(p, { step: 25 }).go(5000), first = inside(s, 'it'); s.go(8000); assert.equal(inside(s, 'it'), first); quiet(s, 'light');
});
test('Through time: a finger and a puck move the point, and the number is right on each value and between them', () => {
  slides('through-time', 0.5, 0.8 * 16000 / 9);
  const now = (Start: number, more: Record<string, Value> = {}) => { const r = new Player(alone('through-time', { 'Value 1': 10, 'Value 2': 30, 'Value 3': -20, 'Value 4': 0, 'Value 5': 100, Lowest: -50, 'First year': 1800, 'Last year': 2000, Start, ...more })).go(2000), run = r.run('block:through-time'); quiet(r, 'years'); return [r.of('text', r.run('block:year-and-value')).Text, r.of('value', r.run('block:year-and-value')).Text, Math.round(r.of('course', run).Now as number)]; };
  assert.deepEqual([0, 0.125, 0.25, 0.5, 0.75, 1].map(s => now(s)), [['1800', '10 %', 10], ['1825', '20 %', 20], ['1850', '30 %', 30], ['1900', '-20 %', -20], ['1950', '0 %', 0], ['2000', '100 %', 100]]);
  for (const tall of [false, true]) for (const k of [0, 1, 2, 3, 4]) { const r = new Player(alone('through-time', { Start: k / 4 }, tall)).go(2000), run = r.run('block:years-curve'), here = r.of('here', run).Point as { x: number; y: number }, p = (r.of('points', run).Point as { x: number; y: number }[])[k]!; assert.ok(Math.hypot(here.x - p.x, here.y - p.y) < 0.5, `the point stands on value ${k + 1}`); }
  assert.deepEqual(now(0, { Decimals: 1, Unit: ' m', 'First year': -500 }), ['-500', '10.0 m', 10]);
});
const quiz = (r: Player, node = 'it', part = 'block:quiz') => { const run = r.run(part, node); return [r.of('logic', run).State, r.of('score', run).State]; };
test('Quiz: the first answer counts, the score is right, unused questions are not asked', () => {
  const r = new Player(heard(alone('quiz'))).go(30_000); assert.deepEqual(quiz(r), ['Question 1', '0'], 'it waits for somebody');
  r.tap('block:four-answers', 0).go(500).tap('block:four-answers', 1).go(500); assert.deepEqual(quiz(r), ['Question 1', '0'], 'the second answer is too late');
  assert.equal(r.of('first', r.run('block:question', 'q1')).Chosen, 1); r.go(9500); assert.deepEqual(quiz(r), ['Question 2', '0']);
  r.tap('block:four-answers', 0).go(300); assert.deepEqual(quiz(r), ['Question 2', '1']); r.go(10_000).tap('block:four-answers', 2).go(300); assert.deepEqual(quiz(r), ['Question 3', '2']);
  r.go(10_000); assert.deepEqual(quiz(r), ['Result', '2']); assert.ok(r.of('logic', r.run('block:quiz')).Wall); r.go(9000); assert.equal(loud(r), 1); assert.deepEqual(quiz(r), ['Question 1', '0'], 'alone it begins again');
  const one = new Player(alone('quiz', { Questions: 1 })).go(500).tap('block:four-answers', 1).go(10_500); assert.deepEqual(quiz(one), ['Result', '1']); quiet(one, 'one question');
});
test('a whole visit with all six, with the puck and with fingers', () => {
  for (const tall of [false, true]) silent(visit(tall), 'visit');
  const r = new Player(visit(), { puck: true }).go(3000), page = (...on: [string, string?][]) => { for (const [node, pin] of on) r.press(node, pin).go(1200); return r.state; };
  assert.equal(r.state, 'Attract'); r.tap('block:attract').go(1000); assert.equal(r.state, 'Film', 'a finger on the wall');
  r.go(7500); assert.equal(r.state, 'Quiz', 'the film was over');
  for (const right of ['2', '1', '3']) { r.go(1500); r.press('quizNext').go(300); page(['answers', right], ['quizNext']); }
  assert.deepEqual(quiz(r, 'quiz'), ['Result', '3']); r.go(9000); assert.equal(r.state, 'Attract');
  assert.equal(page(['start']), 'Menu'); assert.equal(page(['choice2']), 'Slides'); page(['slideNext']); assert.equal(slide(r), 'Slide 2'); page(['slideBack']); assert.equal(slide(r), 'Slide 1'); assert.equal(page(['slideNext'], ['slideNext'], ['slideNext']), 'Menu');
  assert.equal(page(['choice3']), 'Object'); const was = JSON.stringify(r.of('turning', r.run('block:object'))); r.angle = 120; r.go(1500); assert.notEqual(JSON.stringify(r.of('turning', r.run('block:object'))), was); assert.equal(page(['objectBack']), 'Menu');
  assert.equal(page(['choice1']), 'Film'); assert.equal(page(['filmNext']), 'Quiz'); assert.deepEqual(quiz(r, 'quiz'), ['Question 1', '0'], 'the score of the last visitor is gone'); quiet(r, 'visit');
  const next = new Player(visit(true)).go(20_000); quiet(next, 'upright'); assert.equal(next.state, 'Attract');
});
test('a visit with two films and two quizzes: the Menu has the page of each, and all its buttons work', () => {
  let p = visit(); const states = () => p.root.nodes.logic!.machine!.states, at = { graph: 'root', node: 'logic' } as const;
  for (const [i, id] of ['film', 'quiz'].entries()) { const t = takeBlock(p, blockOf(id), 'artlux', { state: at, at: [i * 260, 600] }); if ('reason' in t) throw new Error(t.reason); p = change(p, t.edits); }
  const id = (name: string) => Object.entries(states()).find(([, s]) => s.name === name)![0], plays = (name: string) => states()[id(name)]!.play!, wire = (from: string, to: string) => { const [n, pin] = to.split('.') as [string, string]; return p.root.wires.some(w => w.to[0] === n && w.to[1] === pin) ? [] : [connect(from, to)]; };
  const film2 = plays('Film 2'), quiz2 = plays('Quiz 2'); p = change(p, [...wire('menu.Next', `${film2}.Next`), ...wire('menu.Next', `${quiz2}.Next`), ...[1, 2, 3, 4].flatMap(k => wire(`menu.Answer ${k}`, `${quiz2}.Answer ${k}`))]); p = give(p, film2, { Seconds: 8 });
  // Film, Quiz, Film 2, Quiz 2, and again from the start.
  const logic = p.root.nodes.logic!, m = logic.machine!, ends = { block: 'finished' as const }, arrow = (from: string, to: string) => ({ ...m.arrows.find(a => a.from === id('Film') && a.to === id('Quiz'))!, id: `to${id(from)}${id(to)}`, from: id(from), to: id(to), when: ends });
  const arrows = [...m.arrows.filter(a => !(a.from === id('Quiz') && 'block' in a.when) && !['Film 2', 'Quiz 2'].some(s => a.from === id(s))), arrow('Quiz', 'Film 2'), arrow('Film 2', 'Quiz 2'), arrow('Quiz 2', 'Attract')];
  const with_ = (more: Partial<typeof m>): Project => ({ ...p, root: { ...p.root, nodes: { ...p.root.nodes, logic: { ...logic, machine: { ...m, arrows, ...more } } } } }); p = with_({}); silent(p, 'two and two');
  const sees = (r: Player) => { const o = r.now.out, run = Object.values(o.visit.runs).find(x => x.puck === 1)!; return [r.state, shownPage(r.project, o.visit, o.values, run), touchable(r.project, o.visit, o.values).filter(f => f.run === run.id).map(f => f.node).sort().join(' ')]; };
  const r = new Player(p, { puck: true }).go(2000), quizzes = (name: string) => { for (const right of ['2', '1', '3']) { assert.deepEqual(sees(r), [name, 'Quiz', 'answers quizNext']); r.go(1500).press('quizNext').go(300).press('answers', right).go(1200).press('quizNext').go(1200); } assert.deepEqual(name === 'Quiz' ? quiz(r, 'quiz') : quiz(r, quiz2, p.root.nodes[quiz2]!.use), ['Result', '3'], name); r.go(9000); };
  r.tap('block:attract').go(1500); assert.deepEqual(sees(r), ['Film', 'Film', 'filmBack filmNext']); r.press('filmNext').go(1200); quizzes('Quiz');
  assert.deepEqual(sees(r), ['Film 2', 'Film', 'filmBack filmNext']); r.press('filmNext').go(1200); quizzes('Quiz 2'); assert.equal(r.state, 'Attract'); quiet(r, 'two and two');
  const other = new Player(with_({ first: id('Film 2'), states: { ...states(), [id('Film 2')]: { ...states()[id('Film 2')]!, name: 'A talk' } } }), { puck: true }).go(1500); assert.deepEqual(sees(other), ['A talk', 'Film', 'filmBack filmNext'], 'a name the Menu does not know');
});
test('Menu: a choice without words is not there, and the others still work', () => {
  const r = new Player(give(visit(), 'menu', { 'Choice 1': 'Film', 'Choice 2': '', 'Choice 3': 'Object', 'Choice 4': '' }), { puck: true }).go(1500), can = () => touchable(r.project, r.now.out.visit, r.now.out.values).map(f => f.node).sort();
  r.press('start').go(1500); assert.deepEqual([r.state, can()], ['Menu', ['choice1', 'choice3']]); r.press('choice3').go(1500); assert.equal(r.state, 'Object'); quiet(r, 'two choices');
});
test('Wait: nobody there, and it is finished; each touch or word counts from the beginning; 0 is for ever', () => {
  const over = (id: string, more: Record<string, Value> = {}) => new Player(heard(alone(id, { Wait: 20, ...(id === 'slides' && { 'By itself': false }), ...more }), 'finished'), { step: 50 });
  for (const id of ['slides', 'object', 'quiz', 'story', 'find', 'compare', 'through-time']) { const r = over(id).go(19_000); assert.equal(loud(r), 0, id); r.go(2000); assert.equal(loud(r), 1, id); r.go(20_000); assert.equal(loud(r), 2, `${id} again`); assert.equal(loud(over(id, { Wait: 0 }).go(100_000)), 0, `${id} for ever`); quiet(r, id); }
  assert.equal(loud(over('slides', { 'By itself': true, Seconds: 30 }).go(29_000)), 0, 'slides that go by themselves');
  const q = over('quiz').go(15_000).tap('block:four-answers', 0).go(18_000); assert.equal(loud(q), 0, 'a finger'); q.go(3000); assert.equal(loud(q), 1);
  // A hand on the puck: a tremble is none, a turn is one, and a long turn is not cut.
  const turned = (turn: (t: number) => number, ms: number) => { const p = heard(alone('object', { Wait: 5 }), 'finished'), r = new Player(change(p, [{ do: 'addNode', graph: 'root', id: 'puck', node: { ...n('puck', {}, { set: { Which: '1' } }), at: [-300, 0] } }, connect('puck.Turns', 'it.Turn')]), { puck: true, step: 50 }); for (let t = 0; t < ms; t += 50) { r.angle = turn(t); r.go(50); } return loud(r); };
  assert.equal(turned(t => (t / 50 % 2 ? 0.5 : 0), 9000), 1, 'a tremble'); assert.equal(turned(t => t / 1000 * 40, 14_000), 0, 'a long turn'); assert.equal(turned(t => (t < 4000 ? 0 : 90), 8000), 0, 'one turn');
});
test('Things and actions has no dead button: what is for another time can be tapped, shows its partners and says so', () => {
  const p = alone('things-and-actions', { Table: 'Lamp | lights | Street | sure | night\nLamp | stands on | Street\nCar | drives on | Street', Actions: 'lights = Light\nstands on = Home\ndrives on = Next', When: 'day', 'Other Time': 'Star' }), r = new Player(p, { puck: true }).go(500), of = (id: string) => r.of(id, r.run('puck:things-and-actions'));
  const menu = (node: string) => { const { visit, values } = r.now.out; return touchable(p, visit, values).find(t => t.node === node)!; }, tap = (node: string, item: string) => { const h = handsOf(p, menu(node), { item }); assert.ok(typeof h !== 'string', String(h)); for (const x of h) r.hands.push({ ...x, t: r.t } as never); r.go(100); };
  assert.deepEqual(menu('ring').items, [], 'nobody in front: no buttons'); tap('cards', 'Lamp'); assert.deepEqual([menu('ring').items, menu('ring').faint, of('ring').Later], [['lights', 'stands on'], ['drives on'], ['lights']]);
  tap('ring', 'lights'); const it = r.of('it'); assert.deepEqual([it.Action, it.Partners, it.Now, it['Only When']].map(v => [v].flat(3)), [['lights'], ['Street'], [0], ['night']]); assert.equal(of('ring')['Later Sign'], 'Star'); quiet(r, 'for later');
});
