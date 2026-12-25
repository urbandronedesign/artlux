// The seams: the order inside one image, a new visit, clocks that misbehave, edits, saves.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { autumn } from '@artlux/ix-contracts/fixtures';
import type { Arrow, GraphNode, NodeDef, Project, Registry, Value } from '@artlux/ix-contracts';
import { registry } from '@artlux/ix-graph';
import { changeProject, playFrame, restorePlay, savePlay, startPlay } from '../src/index.ts';
import { Stage, TABLE, feet, freeze, json, runOf } from './help.ts';

const at: [number, number] = [0, 0], st = (name: string, more = {}) => ({ name, at, ...more }), ar = (id: string, from: string, to: string, when: Arrow['when'], more = {}): Arrow => ({ id, from, to, when, ...more });
const small = (nodes: Record<string, GraphNode>, wires: Project['root']['wires'] = [], more: Partial<Project> = {}): Project => ({ format: 1, name: 'S', root: { nodes, wires }, blocks: {}, pucks: {}, channels: { n: { name: 'n', kind: 'number', start: 0, of: 'table', write: 'all' }, k: { name: 'k', kind: 'number', start: 0, of: 'table', write: 'all', keep: true } }, room: { format: 1, outputs: {} }, ...more });
/** Writes n and k at every image, and fires `P` when the project asks for it. */
const talker: NodeDef = { use: 'test/talker@1', name: 'Talker', category: 'Test', about: '', tags: [], in: [], out: [{ name: 'P', kind: 'event' }], update: ctx => ({ out: {}, write: [{ channel: 'n', value: 5 }, { channel: 'k', value: 5 }], fire: [{ pin: 'P' }] }) };
const reg: Registry = { ...registry, 'test/talker@1': talker };
const loop = (ms: number) => ({ use: 'automata', at, machine: { first: 'a', states: { a: st('A'), b: st('B') }, arrows: [ar('1', 'a', 'b', { after: ms }), ar('2', 'b', 'a', { after: ms })] } });

test('a hand wins over a node on the same channel for the whole image, and is heard at its own moment', () => {
  const p = freeze(small({ w: { use: 'test/talker@1', at } }, [])); let { play } = startPlay(p, 0, { registry: reg });
  assert.equal(play.visit.channels.n, 5);
  const r = playFrame(play, { t: 2000, touch: [], hands: [{ t: 1010, kind: 'turn', channel: 'n', value: 9 }] }); play = r.play;
  assert.equal(play.visit.channels.n, 9); assert.deepEqual(r.out.log.filter(l => l.kind === 'set').map(l => l.t), [1010]);
  ({ play } = playFrame(play, { t: 2032, touch: [], hands: [{ t: 2020, kind: 'set', channel: 'n', value: 1 }, { t: 2021, kind: 'turn', channel: 'n', value: 2 }] })); assert.equal(play.visit.channels.n, 2, 'the last one');
  ({ play } = playFrame(play, { t: 2048, touch: [], hands: [{ t: 2040, kind: 'turn', channel: 'k', value: 2 }] })); assert.equal(play.visit.channels.n, 5, 'another channel is not held'); assert.equal(play.visit.channels.k, 2);
});

test('a hand on the channel of one puck does not hold back the node of the other', () => {
  const wr: NodeDef = { ...talker, use: 'test/wr@1', out: [], update: () => ({ out: {}, write: [{ channel: 'v', value: 5 }] }) }, g = { nodes: { w: { use: 'test/wr@1', at } }, wires: [] };
  const p = small({ u: { use: 'puck:ui', at } }, [], { pucks: { ui: { format: 1, id: 'ui', name: 'UI', inputs: [], outputs: [], graph: g } }, channels: { v: { name: 'v', kind: 'number', start: 0, of: 'puck', write: 'all' } } });
  let { play } = startPlay(p, 0, { registry: { ...reg, 'test/wr@1': wr }, table: TABLE }); const touch = [...feet(1, 300, 300), ...feet(2, 900, 500)];
  for (const t of [16, 140]) play = playFrame(play, { t, touch, hands: [] }).play; play = playFrame(play, { t: 156, touch, hands: [{ t: 144, kind: 'turn', channel: 'v', value: 9, puck: 1 }] }).play;
  assert.equal(play.visit.pucks[1]!.channels.v, 9); assert.equal(play.visit.pucks[2]!.channels.v, 5);
});

test('a hand on something else changes nothing, however long the image', () => {
  const at100 = (other: boolean) => {
    const s = new Stage(autumn()); s.touch = feet(1, 300, 300); s.wait(500); if (other) s.hands.push({ t: s.t + 10, kind: 'turn', channel: 'speed', value: 1 });
    s.press('puck:menu', 'start', 1, s.t + 100).turn(18, s.t + 250).frame(300); return s.at();
  };
  assert.equal(at100(false), 'day', 'pressed before it was turned'); assert.equal(at100(true), 'day');
  // A node writes 5 at every image, a state writes 0 on the way: the node speaks at the end of the image, hand or not.
  const p = freeze(small({ w: { use: 'test/talker@1', at }, a: { use: 'automata', at, machine: { first: 'a', states: { a: st('A'), b: st('B', { sets: [{ channel: 'n', to: 0 }] }) }, arrows: [ar('1', 'a', 'b', { after: 100 })] } } }));
  for (const hands of [[], [{ t: 97, kind: 'turn', channel: 'k', value: 1 } as const]]) { const { play } = startPlay(p, 96, { registry: reg }); assert.equal(playFrame(play, { t: 212, touch: [], hands }).play.visit.channels.n, 5); }
});

test('values in the log: one line a second for each channel, and always the last', () => {
  const s = new Stage(autumn()), said = () => s.said('set').map(l => l.text.replace(/ \(.*/, ''));
  for (const v of [20, 3, 20]) { s.turn(v); s.wait(200); } assert.deepEqual(said(), ['light/hour = 20']); const last = s.t - 200;
  s.wait(1000); assert.deepEqual(said(), ['light/hour = 20', 'light/hour = 20']); assert.ok(Math.abs(s.said('set')[1]!.t - last) < 20, 'with its own time');
  s.wait(2000); assert.equal(s.play.said.values.size, 0);
  const n = s.log.length; for (let i = 0; i < 600; i++) { s.turn(i / 100); if (i % 2) s.hands.push({ t: s.t, kind: 'turn', channel: 'speed', value: 1 + i / 1000 }); s.frame(); }
  assert.ok(s.log.length - n <= 21, `${s.log.length - n} lines in 10 s`); s.wait(1100); assert.equal(said().filter(x => x.startsWith('light')).at(-1), 'light/hour = 5.99'); assert.equal(said().filter(x => x.startsWith('sea')).at(-1), 'sea/speed = 1.599');
  s.wait(2000); s.turn(7).frame(); s.turn(8).frame(); s.hands.push({ t: s.t + 5, kind: 'newVisit' }); s.frame(); const from = s.log.findIndex(l => l.text === 'Logic: Rest' && l.t === s.play.visit.runs[0]!.since);
  s.wait(1500); assert.ok(from > 0); const old = s.log.findIndex(l => l.text.startsWith('light/hour = 8')); assert.ok(old > 0 && old < from, `an old value is said before the new visit: ${old}, ${from}`);
});

test('the visit given out is the one of the values', () => {
  const s = new Stage(autumn()); s.touch = feet(1, 300, 300); s.wait(200); s.press('puck:menu', 'start', 1).frame();
  assert.equal(s.at(), 'day'); assert.equal(s.out.visit.machines['0/logic']!.at, 'rest'); assert.equal(s.out.values['0/logic']!.State, 'Rest');
  const p = autumn(); p.root.nodes.logic!.machine!.states.day!.play = 'quiz'; s.edit(p).frame();
  assert.ok(runOf(s.out.visit, 'block:quiz'), 'with the edit already in it'); for (const k of Object.keys(s.out.values)) assert.ok(s.out.visit.runs[k.split('/')[0]!]);
});

test('a step that says more than one call can take', () => {
  const wide = Object.fromEntries(Array.from({ length: 200 }, (_, i) => [`m${i}`, loop(10)])), s = new Stage(small(wide));
s.frame(9_999); let lines = s.out.log.length; for (let i = 0; i < 100 && s.play.visit.now < s.t; i++) { s.hands.push(...[1, 2, 3].map(value => ({ t: s.t, kind: 'turn' as const, channel: 'n', value }))); s.frame(1); lines = Math.max(lines, s.out.log.length); }
  assert.ok(lines > 10_000, `${lines}`); assert.deepEqual(s.out.problems, []); assert.equal(s.play.visit.now, s.t, 'it catches up');
});

test('what fails is said, and the piece goes on', () => {
  const s = new Stage(autumn()); s.touch = feet(1, 300, 300); s.wait(200);
  s.hands.push({ t: s.t, kind: 'go', machine: undefined as never, state: 'x' }); s.press('puck:menu', 'light', 1).frame(); assert.match(s.out.problems[0]!.text, /input go failed/); assert.equal(s.said('enter', /Light/).length, 1, 'the others are heard');
  // The graph fails for a while, just when a film should start: it starts afterwards.
  let broken = false; const bad = new Proxy(registry, { getOwnPropertyDescriptor(o, k) { if (broken) throw new Error('broken'); return Reflect.getOwnPropertyDescriptor(o, k); } });
  let { play, out } = startPlay(autumn(), 0, { registry: bad }); play = playFrame(play, { t: 16, touch: [], hands: [{ t: 9, kind: 'go', machine: '0/logic', state: 'day' }] }).play; broken = true;
  const strip = out.room.strips.strip; for (let t = 32; t < 200; t += 16) { ({ play, out } = playFrame(changeProject(play, autumn()), { t, touch: [], hands: [] })); assert.match(out.problems[0]!.text, /graph failed: broken/); assert.equal(out.room.strips.strip!.length, strip!.length); }
  broken = false; ({ play, out } = playFrame(changeProject(play, autumn()), { t: 216, touch: [], hands: [] })); assert.deepEqual(out.problems, []); assert.equal(out.room.screens.wall![0]!.picture.kind, 'film');
});

test('a new visit: what the nodes of the old one still gave is thrown away and said', () => {
  const p = freeze(small({ w: { use: 'test/talker@1', at }, a: { use: 'automata', at, machine: { first: 'a', states: { a: st('A'), b: st('B') }, arrows: [ar('1', 'a', 'b', { word: 'go' })] } } }, [{ from: ['w', 'P'], to: ['a', 'go'] }]));
  let { play, out } = startPlay(p, 0, { registry: reg }); assert.equal(play.visit.machines['0/a']!.at, 'b');
  for (const t of [12, 16]) {
    const r = playFrame(play, { t: 16, touch: [], hands: [{ t: 5, kind: 'set', channel: 'k', value: 7 }, { t: 5, kind: 'set', channel: 'n', value: 7 }, { t, kind: 'newVisit' }] });
    assert.equal(r.play.visit.visit, 2); assert.equal(r.play.visit.machines['0/a']!.at, 'a'); assert.equal(r.play.visit.channels.n, 0); assert.equal(r.play.visit.channels.k, 7, 'the hand came before; the node did not write');
    assert.equal(r.out.log.filter(l => l.kind === 'late').length, 3); assert.equal(r.play.orders[0]!.kind, 'newVisit');
  }
  ({ play, out } = playFrame(play, { t: 16, touch: [], hands: [{ t: 9, kind: 'newVisit' }, { t: 9, kind: 'set', channel: 'n', value: 3 }, { t: 9, kind: 'press', run: 0, node: 'w', pin: 'P' }] }));
  assert.equal(play.visit.channels.n, 3, 'what a hand did after it belongs to the new visit'); assert.equal(play.visit.machines['0/a']!.at, 'b');
});

test('a late tap from the old visit does nothing', () => {
  const s = new Stage(autumn()); s.touch = feet(1, 300, 300); s.wait(200);
  s.hands.push({ t: s.t + 1, kind: 'newVisit' }); s.press('puck:menu', 'start', 1, s.t + 2).frame().frame();
  assert.equal(s.at(), 'rest'); assert.equal(s.said('late').length, 1); assert.ok(runOf(s.play.visit, 'puck:menu', 1), 'the puck stays, with a new run');
});

test('hands in any order of the list, older than the visit, later than the image, or without a time', () => {
  const s = new Stage(autumn()); s.touch = feet(1, 300, 300); s.wait(500);
  s.press('puck:menu', 'start', 1, s.t + 8).turn(18, s.t + 4).frame(); assert.equal(s.at(), 'eve');
  for (const t of [-1e9, NaN, Infinity, s.t + 1e6]) { s.turn(3, t).frame(); assert.equal(s.play.visit.channels.hour, 3); s.turn(4).frame(); assert.ok(s.play.visit.now <= s.t); }
  s.turn(NaN).frame(); assert.equal(s.play.visit.channels.hour, 4); assert.equal(s.said('refused').length, 1);
});

test('two old taps at different moments are heard as they came', () => {
  const s = new Stage(autumn()); s.touch = feet(1, 300, 300); s.wait(500);
  s.press('puck:menu', 'light', 1, s.t - 5).press('puck:menu', 'back', 1, s.t - 3).frame(); const ui = runOf(s.play.visit, 'puck:menu')!.id;
  assert.equal(s.at(`${ui}/pages`), 'm'); assert.equal(s.said('enter', /Light/).length, 1);
});

test('the clock goes back, stands still, or is not a number: time waits, nothing is lived twice, a hand is still heard', () => {
  const s = new Stage(autumn()); s.touch = feet(1, 300, 300); s.wait(1000); const wave = s.out.values, t = s.t, r = runOf(s.play.visit, 'block:water')!.id;
  for (const bad of [t - 500, 0, NaN, -Infinity, Infinity]) {
    s.t = 0; s.frame(bad); assert.equal(s.play.t, t); assert.equal(s.out.problems.length, 1); assert.deepEqual(s.out.values[`${r}/lfo`], wave[`${r}/lfo`]);
  }
  s.t = t; s.press('puck:menu', 'light', 1).frame(0).frame(0); assert.deepEqual(s.out.problems, []); assert.equal(s.said('enter', /Light/).length, 1);
  const other = new Stage(autumn()); other.touch = feet(1, 300, 300); other.wait(1000); other.press('puck:menu', 'light', 1).frame(0).frame(0);
  assert.deepEqual(s.frame().out.values, other.frame().out.values);
});

test('the PC sleeps for eight hours in the middle of a film', () => {
  const s = new Stage(autumn()); s.touch = feet(1, 300, 300); s.wait(200); s.press('puck:menu', 'light', 1).frame(); s.press('puck:menu', 'start', 1).wait(500); assert.equal(s.at(), 'day');
  const since = runOf(s.play.visit, 'block:stones')!.since; s.frame(8 * 3600e3);
  assert.equal(s.at(), 'quiz'); assert.ok(Math.abs(runOf(s.play.visit, 'block:quiz')!.since - since - 10000) < 1e-6, 'at its own time'); assert.equal(s.play.visit.now, s.t);
  assert.equal(s.at(`${runOf(s.play.visit, 'puck:menu')!.id}/pages`), 'm', 'the page went back after 20 s');
});

test('a chain of more than 1,000 timers is played over several images, and the visit catches up', () => {
  const s = new Stage(small({ a: loop(10) })); s.frame(35_004);
  assert.ok(s.play.visit.now < s.t); assert.equal(s.said('cut').length, 1); assert.equal(s.play.t, s.t);
  s.hands.push({ t: s.t, kind: 'set', channel: 'n', value: 1 }); s.frame(1); assert.equal(s.play.visit.channels.n, 1, 'heard, though the visit is behind');
  for (let i = 0; i < 5; i++) s.frame(1);
  assert.equal(s.play.visit.now, s.t); assert.equal(s.log.filter(l => l.kind === 'enter').length, 1 + 3501);
});

test('an edit is heard once, at the next image, and shown in it', () => {
  const s = new Stage(autumn()); s.touch = feet(1, 300, 300); s.wait(200); s.press('puck:menu', 'start', 1).wait(500); assert.equal(s.at(), 'day'); const run = runOf(s.play.visit, 'block:stones')!.id;
  const p = autumn(); p.blocks.stones!.graph.nodes.tl!.set = { Length: 20000 }; p.root.nodes.dunes!.set = { File: 'assets/new.mp4' }; delete p.pucks.menu!.graph.nodes.back;
  s.edit(p).frame(); assert.equal(runOf(s.play.visit, 'block:stones')!.id, run); assert.deepEqual(s.layers('wall'), [[`film:${run}/tl/1`, 'assets/new.mp4', 1]], 'the film goes on');
  assert.equal(s.play.edited, false); s.wait(12000); assert.equal(s.at(), 'day'); s.wait(8000); assert.equal(s.at(), 'quiz');
  const q = autumn(), m = q.root.nodes.logic!.machine!; delete m.states.quiz; m.arrows = m.arrows.filter(a => a.from !== 'quiz' && a.to !== 'quiz');
  s.edit(q).frame(); assert.equal(s.at(), 'rest'); assert.equal(s.said('edited').length > 0, true); assert.deepEqual(s.out.problems, []);
  const w = runOf(s.play.visit, 'block:water')!; assert.ok(s.out.values[`${w.id}/lfo`], 'the new block is already in this image');
  assert.equal(changeProject(s.play, q), s.play);
});

test('a save of another format, or a damaged one, is refused', () => {
  const s = new Stage(autumn()).wait(100), save = json(savePlay(s.play)), no = (x: unknown, re: RegExp) => { const r = restorePlay(autumn(), x as never); assert.ok(!r.ok); assert.match(r.reason, re); };
  no({ ...save, format: 2 }, /format 2/); no({ ...save, visit: { ...save.visit, format: 0 } }, /format 0/); no(null, /format/); no({}, /format/);
  no({ ...save, frame: undefined }, /damaged/); no({ ...save, frame: { ...save.frame, memory: null } }, /damaged/); no({ ...save, visit: { ...save.visit, runs: {} } }, /damaged/); no({ ...save, orders: 3 }, /damaged/); no({ ...save, visit: { ...save.visit, machines: null, now: null } }, /damaged/);
  assert.ok(restorePlay(autumn(), save).ok);
});

test('a restore is no event; a project that changed meanwhile is an edit', () => {
  const s = new Stage(autumn()); s.touch = feet(1, 300, 300); s.wait(200); s.press('puck:menu', 'start', 1).wait(3000);
  const go = (p: Project) => { const r = restorePlay(freeze(p), freeze(json(savePlay(s.play)))); assert.ok(r.ok); return playFrame(r.play, { t: r.play.t + 16, touch: [], hands: [] }); };
  const plainly = go(autumn()); assert.deepEqual(plainly.out.log, []); assert.deepEqual(plainly.out.room, playFrame(s.play, { t: s.t + 16, touch: [], hands: [] }).out.room);
  const p = autumn(), m = p.root.nodes.logic!.machine!; delete m.states.day; m.arrows = m.arrows.filter(a => a.from !== 'day' && a.to !== 'day');
  const other = go(p); assert.equal(other.play.visit.machines['0/logic']!.at, 'rest'); assert.ok(other.out.log.some(l => l.kind === 'edited'));
});

test('a puck after a restore: seen, nothing happened; not seen, lifted after keepMs of images', () => {
  const s = new Stage(autumn()); s.touch = [...feet(1, 300, 300), ...feet(2, 900, 500)]; s.wait(500); const run = (p: 1 | 2) => runOf(s.play.visit, 'puck:menu', p)?.id, one = run(1), two = run(2), before = s.log.length;
  s.restore(); s.t += 3600e3; s.touch = feet(1, 700, 100, 77); s.wait(900);
  assert.equal(run(1), one); assert.equal(run(2), two); assert.deepEqual(s.log.slice(before), []);
  s.wait(120); assert.equal(run(1), one); assert.equal(run(2), undefined); assert.equal(s.play.visit.pucks[2]!.here, false);
  s.touch = []; s.wait(1100); assert.equal(run(1), undefined); assert.deepEqual(s.said('refused'), []);
  s.touch = feet(2, 900, 500); s.wait(200); assert.ok(run(2)! > two!, 'placed again: a new run');
  s.restore(); s.touch = []; s.wait(500); s.touch = feet(2, 900, 500); s.wait(1000); assert.ok(run(2), 'came in time');
});

test('nothing that comes in or goes out is shared', () => {
  const s = new Stage(small({}, [], { channels: { c: { name: 'c', kind: 'colour', start: { r: 0, g: 0, b: 0 }, of: 'table', write: 'all' } } }));
  const c = { r: 1, g: 0, b: 0 }, touch = feet(1, 300, 300), r = playFrame(s.play, { t: 10, touch, hands: [{ t: 9, kind: 'turn', channel: 'c', value: c as Value }] });
  c.r = 0.5; touch[0]!.x = 0; assert.deepEqual(r.play.visit.channels.c, { r: 1, g: 0, b: 0 });
  assert.deepEqual(playFrame(s.play, { t: 10, touch: [], hands: [] }), playFrame(s.play, { t: 10, touch: [], hands: [] }));
  const a = new Stage(autumn()).frame(); assert.throws(() => { a.out.values['0/dunes']!.Film = 'x'; });
  assert.equal(TABLE.pucks.length, 2);
});

test('what repeats in every image is said once, until it has stopped for a second; states always are', () => {
  const s = new Stage(small({ a: loop(100) }, [], { channels: { l: { name: 'locked', kind: 'number', start: 0, of: 'table', write: 'logic' } } }));
  const hold = (ms: number) => { for (const end = s.t + ms; s.t < end;) { s.hands.push({ t: s.t, kind: 'turn', channel: 'l', value: 1 }, { t: s.t, kind: 'turn', channel: 'l', value: 2 }); s.frame(); } };
  const said = () => s.said('refused').length;
  hold(5000); assert.equal(said(), 1); assert.ok(s.said('enter').length >= 49, 'a machine that goes round is seen each time');
  s.wait(900); hold(50); assert.equal(said(), 1, 'not yet a second'); s.wait(1100); assert.equal(s.play.said.lines.size, 0, 'forgotten'); hold(50); assert.equal(said(), 2);
  s.restore(); hold(50); assert.equal(said(), 3, 'not saved');
  for (let i = 0; i < 3000; i++) { s.hands.push({ t: s.t, kind: 'turn', channel: `gone${i}`, value: 1 }); if (i % 100 === 0) hold(10); s.frame(0.1); }
  assert.equal(s.play.said.lines.size, 500, 'bounded'); assert.equal(said(), 3 + 3000, 'and the one that goes on is not the one forgotten');
});

test('an edit that starts a film shows it in the same image; what cannot start is not said again by a restore', () => {
  const p = autumn(); p.root.nodes.logic!.machine!.states.rest!.play = 'day'; p.root.nodes.bad = { use: 'block:gone', at };
  const s = new Stage(autumn()).wait(100); s.edit(p).frame(); assert.deepEqual(s.layers('wall').map(l => l[1]), ['assets/dunes.mp4']); assert.ok(s.said('refused', /gone/).length);
  s.wait(500); const n = s.log.length; s.restore().wait(100); assert.equal(s.log.length, n);
});

test('a node sees the pucks where they are in this image', () => {
  const see: NodeDef = { use: 'test/see@1', name: 'See', category: 'Test', about: '', tags: [], in: [], out: [{ name: 'X', kind: 'number' }], update: ctx => ({ out: { X: ctx.pucks[0]?.at.x ?? -1 } }) };
  let { play, out } = startPlay(small({ s: { use: 'test/see@1', at } }), 0, { registry: { ...registry, 'test/see@1': see }, table: TABLE }); assert.equal(out.values['0/s']!.X, -1);
  let x = 0;      // the table calms the pose, so it is not where the feet are, but it has moved in this very image
  for (const [t, to] of [[300, 300], [430, 300], [470, 340]] as const) {
    ({ play, out } = playFrame(play, { t, touch: feet(1, to, 200), hands: [] })); if (t === 300) continue;
    assert.equal(out.values['0/s']!.X, out.pucks[0]!.at.x); assert.ok(out.pucks[0]!.at.x > x + 5 && out.pucks[0]!.at.x < to + 0.01); assert.ok(play.visit.pucks[1]!.here); x = out.pucks[0]!.at.x;
  }
});

test('what is older than the visit is all of one moment: writes come before events', () => {
  const s = new Stage(autumn()); s.touch = feet(1, 300, 300); s.wait(500);
  s.press('puck:menu', 'start', 1, s.t - 5).turn(18, s.t - 3).frame(); assert.equal(s.at(), 'eve');
});
