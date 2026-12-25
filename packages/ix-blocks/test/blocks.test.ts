// The six blocks and the small patches: whole on the disk, silent in the check, and right when they are played.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { FIT, libraryPins } from '@artlux/ix-contracts';
import type { Edit, Part, Pin, Project, Value } from '@artlux/ix-contracts';
import { readLibrary } from '@artlux/ix-files';
import { checkProject, openLibrary, takeBlock } from '@artlux/ix-project';
import { libraryFiles } from '../bin/files.ts';
import { shownPage, touchable } from '@artlux/ix-play';
import { BUILT } from '../src/index.ts';
import { automata, machine, n } from '../src/make.ts';
import { Player } from './player.ts';
import { alone, blockOf, change, connect, empty, give, place, visit } from './stage.ts';

const dir = fileURLToPath(new URL('../library/', import.meta.url)), SIX = ['attract', 'film', 'slides', 'object', 'quiz', 'menu'], WALLS = SIX.slice(0, 5);
const mainOf = (id: string): Part => { const { card, patches } = blockOf(id); return (patches.blocks[card.main.id] ?? patches.pucks[card.main.id])!; };
const silent = (p: Project, what: string) => assert.deepEqual(checkProject(p, libraryPins).map(x => x.text), [], what);
const quiet = (p: Player, what: string) => assert.deepEqual([...p.said], [], what);

test('library/ is what the sources say, and the app can read all of it', async () => {
  for (const [path, text] of Object.entries(libraryFiles())) assert.ok(existsSync(dir + path) && readFileSync(dir + path, 'utf8').replaceAll('\r\n', '\n') === text, `${path} is old: node packages/ix-blocks/bin/write.ts`);
  const disk = await readLibrary(dir), { view } = openLibrary(disk, { kind: 'artlux', canWrite: false });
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
  for (const id of SIX) {
    const p = mainOf(id); assert.ok(p.inputs.filter(i => !i.more).length <= 5, id);
    for (const o of p.outputs) if (Object.hasOwn(FIT.gives, o.name)) assert.equal(o.kind, FIT.gives[o.name], `${id}: ${o.name}`);
  }
});
test('each one alone: nothing is wired, and it plays without a word', () => {
  for (const id of SIX) { const p = alone(id); silent(p, id); const r = new Player(p, { puck: id === 'menu' }).go(12_000); quiet(r, id); if (id !== 'menu') assert.ok(r.of('it').Wall, id); }
});
test('all inputs at both ends, and on an upright screen', () => {
  const ends = (pin: Pin, high: boolean): Value | undefined => (pin.kind === 'number' ? (high ? pin.max : pin.min) : pin.kind === 'text' ? (high ? 'Une très longue ligne avec des accents éèàçœ '.repeat(8) : '') : pin.kind === 'switch' ? high : pin.kind === 'colour' ? (high ? { r: 1, g: 1, b: 1 } : { r: 0, g: 0, b: 0 }) : undefined);
  for (const id of SIX) for (const high of [false, true]) {
    const values = Object.fromEntries(mainOf(id).inputs.flatMap(p => { const v = ends(p, high); return v === undefined ? [] : [[p.name, v]]; })), r = new Player(give(alone(id), 'it', values), { puck: id === 'menu' }).go(6000);
    quiet(r, `${id} ${high ? 'high' : 'low'}`); if (id !== 'menu') assert.ok(r.of('it').Wall, id);
  }
  // Nobody says how the screen stands: what is drawn has its shape, in every state of the block.
  for (const id of WALLS) for (const tall of [false, true]) {
    const r = new Player(alone(id, {}, tall)).go(3000); quiet(r, id); assert.ok(!mainOf(id).inputs.some(p => p.name === 'Wide'), id);
    const sides = Object.values(r.now.out.values).flatMap(v => (typeof v.Width === 'number' && v.Height === 1000 ? [Math.round(v.Width)] : [])); assert.ok(sides.length, id); assert.deepEqual([...new Set(sides)], [tall ? 563 : 1778], id);
  }
});
test('all inputs wired', () => {
  const from: Record<string, [word: string, out: string, set?: Record<string, Value>]> = { number: ['add', 'Result'], text: ['format-number', 'Text'], switch: ['threshold', 'Above'], colour: ['from-hsl', 'Colour'], picture: ['image-file', 'Picture', { File: 'assets/hills.jpg' }], content: ['video-file', 'Film', { File: 'assets/waves.mp4' }], entity: ['sphere', 'Entity'], event: ['animator', 'Finished', { Seconds: 2.5, Mode: 'Repeat' }] };
  for (const id of SIX) {
    let p = alone(id);
    mainOf(id).inputs.forEach((pin, i) => { const [word, out, set] = from[pin.kind]!; p = change(p, [{ do: 'addNode', graph: 'root', id: `s${i}`, node: { ...n(word, typeof pin.value === 'number' ? { A: pin.value } : {}, set ? { set } : {}), at: [-400, i * 160] } }, connect(`s${i}.${out}`, `it.${pin.name}`)]); });
    silent(p, id); const r = new Player(p, { puck: id === 'menu' }).go(9000); quiet(r, id); if (id !== 'menu') assert.ok(r.of('it').Wall, id);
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
test('played twice it is the same: nothing is left from the time before', () => {
  const add = (id: string, use: Edit & { do: 'addNode' }): Edit[] => [{ ...use, id }];
  for (const id of WALLS) {
    let p = place(empty(), id, 'it', [0, 0]);
    p = change(p, [...add('logic', { do: 'addNode', graph: 'root', id: '', node: { ...automata('Logic', machine({ a: { name: 'A', play: 'it' }, b: { name: 'B' } }, [['a', 'b', { after: 7000 }], ['b', 'a', { after: 1000 }]])), at: [400, 0] } }), connect('logic.Wall', 'wall.Picture')]);
    const act = (r: Player) => { r.go(2000); if (id === 'quiz') r.tap('block:four-answers', 1); r.go(3000); return inside(r, 'it'); }, r = new Player(p, { step: 1000 / 40 }), first = act(r); r.go(3000);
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
  for (const id of ['slides', 'object', 'quiz']) { const r = over(id).go(19_000); assert.equal(loud(r), 0, id); r.go(2000); assert.equal(loud(r), 1, id); r.go(20_000); assert.equal(loud(r), 2, `${id} again`); assert.equal(loud(over(id, { Wait: 0 }).go(100_000)), 0, `${id} for ever`); quiet(r, id); }
  assert.equal(loud(over('slides', { 'By itself': true, Seconds: 30 }).go(29_000)), 0, 'slides that go by themselves');
  const q = over('quiz').go(15_000).tap('block:four-answers', 0).go(18_000); assert.equal(loud(q), 0, 'a finger'); q.go(3000); assert.equal(loud(q), 1);
  // A hand on the puck: a tremble is none, a turn is one, and a long turn is not cut.
  const turned = (turn: (t: number) => number, ms: number) => { const p = heard(alone('object', { Wait: 5 }), 'finished'), r = new Player(change(p, [{ do: 'addNode', graph: 'root', id: 'puck', node: { ...n('puck', {}, { set: { Which: '1' } }), at: [-300, 0] } }, connect('puck.Turns', 'it.Turn')]), { puck: true, step: 50 }); for (let t = 0; t < ms; t += 50) { r.angle = turn(t); r.go(50); } return loud(r); };
  assert.equal(turned(t => (t / 50 % 2 ? 0.5 : 0), 9000), 1, 'a tremble'); assert.equal(turned(t => t / 1000 * 40, 14_000), 0, 'a long turn'); assert.equal(turned(t => (t < 4000 ? 0 : 90), 8000), 0, 'one turn');
});
