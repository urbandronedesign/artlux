import { test } from 'node:test';
import assert from 'node:assert/strict';
import { autumn } from '@artlux/ix-contracts/fixtures';
import { big } from './big.ts';
import { Desk, empty } from './help.ts';

const run = (script: object[], p = autumn()) => new Desk(p).ok('simulate', { script });
const has = (t: string, ...list: string[]) => { for (const s of list) assert.ok(t.includes(s), `${s}\n${t}`); };

test('a visit: states with their time, the room when asked, and what each arrow waits for', async () => {
  const t = await run([{ place: 1 }, { press: 'puck:menu/start' }, { wait: 6 }, { look: true, values: ['block:stones/tl'] }, { until: 'root/logic/quiz', within: 10 }, { press: 'block:quiz/square' }, { wait: 3 }]);
  has(t, '0.23 enter Logic: Day', 'wall (screen): film "assets/sea.mp4"', 'block:stones/tl: Level = 0, Picture = ', '10.23 enter Logic: Quiz', 'set game/score = 1', '## at the end', 'root/logic is in quiz "Quiz"', 'a5 -> rest: block finished [not finished yet]', 'block:quiz/au/ok is in p2 "Page 2"', 'r2 -> end: after 2 s [0.9', 'block:quiz runs, to touch on the table: block:quiz/circle, block:quiz/square', 'channels that changed: score = 1');
});
test('what a visitor cannot do is not done, and says why', async () => {
  has(await run([{ press: 'puck:menu/start' }]), 'NOT POSSIBLE: puck:menu is not running. No puck is on the table');
  has(await run([{ place: 1 }, { press: 'puck:menu/back' }]), 'NOT POSSIBLE: it stands on page "Light", the puck shows "Menu"');
  has(await run([{ press: 'block:quiz/square' }]), 'NOT POSSIBLE: block:quiz is not running: no active state plays it');
  has(await run([{ until: 'root/logic/quiz', within: 2 }]), 'NOT REACHED in 2 s', 'a1 -> eve: word start if hour above 17 [FALSE now: hour is 10.9]');
  has(await run([{ lift: 1 }]), 'it was not on the table');
  has(await run([{ place: 1 }, { press: 'puck:menu/light' }, { turn: 'puck:menu/hour', to: 99 }]), 'CLAMPED', 'hour = 24');
  has(await run([{ set: 'score', to: 7 }, { go: 'root/logic/eve' }, { newVisit: true }]), 'game/score = 7', 'enter Logic: Evening', 'a new visit', 'is in rest "Rest"', 'channels that changed: none');
  has(await run([{ go: 'block:quiz/au/ok' }]), 'NOT POSSIBLE: block:quiz is not running');
});
test('two pucks: each has its page; a hand on one is not heard by the other', async () => {
  const t = await run([{ place: 1 }, { place: 2 }, { press: 'puck:menu/light', puck: 2 }, { look: true }, { press: 'puck:menu/light' }, { lift: 2 }]);
  has(t, 'puck 1: puck:menu shows page "Menu"', 'puck 2: puck:menu shows page "Light"', '2 copies are running, this is the one of puck 1');
  assert.ok(!/## at the end[\s\S]*puck 2:/.test(t), t);
});
test('several fingers live side by side, each with its name; a press is a finger too, so Idle does not say that nobody is there', async () => {
  const p = empty(); p.root.nodes = { touches: { use: 'artlux/touches@1', at: [0, 0] }, idle: { use: 'artlux/idle@1', at: [0, 0], set: { Seconds: 60 } } } as never; p.room.outputs = { table: { kind: 'table', name: 'Table', widthMm: 1660, heightMm: 930 } } as never;
  const d = new Desk(p), run = (script: object[]) => d.ok('simulate', { script });
  const t = await run([{ down: 'ana', at: [300, 300] }, { tap: [900, 300], hold: 2, who: 'ben' }, { wait: 1 }, { look: true }, { move: 'ana', at: [400, 500], within: 1 }, { wait: 1 }, { look: true }, { up: 'ana' }, { wait: 0.2 }, { look: true }]);
  has(t, 'the finger of ana comes down at 300, 300', 'the finger of ben at 900, 300', 'fingers on the table: ana at 300, 300, one at 900, 300', 'fingers on the table: ana at 400, 500\n'); assert.equal(t.match(/fingers on the table/g)!.length, 2, t);
  assert.match(await d.no('simulate', { script: [{ up: 'ana' }] }), /no finger "ana" is down/); assert.match(await d.no('simulate', { script: [{ down: 'ana' }] }), /say where/);
  await d.edit([{ do: 'makePuck', name: 'Lamp', things: [{ use: 'button', name: 'Hello' }] }]);
  const b = Object.keys(d.now.pucks)[0]!, node = Object.keys(d.now.pucks[b]!.graph.nodes).find(k => d.now.pucks[b]!.graph.nodes[k]!.use === 'artlux/button@1')!, idle = async (moves: object[]) => /Active = false/.test(await run([{ place: 1 }, ...moves, { look: true, values: ['root/idle'] }]));
  assert.equal(await idle([{ wait: 70 }]), true); assert.equal(await idle(Array.from({ length: 8 }, () => [{ wait: 10 }, { press: `puck:${b}/${node}` }]).flat()), false);
});
test('a script is read whole before it starts', async () => {
  const d = new Desk(autumn());
  for (const [move, re] of [[{}, /Move 2: it needs one of wait/], [{ set: 'hour', turn: 'puck:menu/hour', to: 1 }, /two moves/], [{ wait: 1, puck: 1 }, /"puck" does not go with wait/], [{ press: 'puck:menu/hour' }, /is not a button or an item of a menu\. Use \{"turn".*Here: puck:menu\/back/], [{ press: 'puck:menu/strat' }, /Do you mean start/], [{ turn: 'puck:menu/hour' }, /say the new value/], [{ turn: 'puck:menu/start', to: 1 }, /is not a thing that is turned or set\. Here: puck:menu\/hour/], [{ until: 'root/logic' }, /is not a state/], [{ go: 'root/logic/Quizz' }, /Do you mean quiz/], [{ set: 'houre', to: 1 }, /Do you mean hour/], [{ look: true, values: ['root'] }, /is a graph/], [{ wait: 600 }, /600 s at most/]] as const)
    assert.match(await d.no('simulate', { script: [{ wait: 1 }, move] }), re);
});
test('edits can be tried without being made; a wrong one teaches as in edit', async () => {
  const d = new Desk(autumn()), before = d.now, edits = [{ do: 'changeArrow', machine: { graph: 'root', node: 'logic' }, id: 'a1', change: { if: null } }];
  has(await d.ok('simulate', { edits, script: [{ place: 1 }, { press: 'puck:menu/start' }] }), 'enter Logic: Evening'); assert.equal(d.now, before); assert.equal(d.calls.length, 0);
  assert.match(await d.no('simulate', { edits: [{ ...edits[0], id: 'a11' }] }), /Do you mean a1/);
});
test('time and size are bounded, the app is let through, and a call can be cancelled', async () => {
  const ring = autumn(), m = ring.root.nodes.logic!.machine!; m.arrows.unshift({ id: 'x', from: 'rest', to: 'day', when: { after: 1 } }, { id: 'y', from: 'day', to: 'rest', when: { after: 1 } });
  const t = await run([{ wait: 30 }], ring); assert.ok(t.length < 12_000); has(t, 'lines left out', '## at the end');
  has(await new Desk(big(10), {}, { maxMs: 50 }).ok('simulate', { script: [{ wait: 600 }] }), 'STOPPED: it took more than');
  let turns = 0; const beat = setInterval(() => turns++, 5), d = new Desk(big(10)); await d.ok('simulate', { script: [{ wait: 300 }] }); clearInterval(beat); assert.ok(turns >= 3, `${turns}`);
  const stop = new AbortController(), cut = d.tools.call('simulate', { script: [{ wait: 600 }] }, stop.signal); setTimeout(() => stop.abort(), 60); assert.match((await cut).text, /STOPPED: cancelled/);
  const before = d.now, late = new AbortController(), first = d.tools.call('simulate', { script: [{ wait: 100 }] }), rev = /rev (\w+)/.exec(await d.ok('check'))![1], edit = d.tools.call('edit', { rev, why: 'x', edits: [{ do: 'removeNode', graph: 'root', id: 'side' }] }, late.signal); late.abort(); await first; assert.match((await edit).text, /Cancelled/); assert.equal(d.now, before);
  // Also when it comes while the edit is being tried.
  const mid = new AbortController(), slow = new Desk(autumn(), { has: async () => { mid.abort(); return true; } }); assert.match((await slow.tools.call('edit', { rev: await slow.rev(), why: 'x', edits: [{ do: 'renameNode', graph: 'root', id: 'sea', name: 'x' }] }, mid.signal)).text, /Cancelled/); assert.equal(slow.calls.length, 0);
});
test('the recipe of a story: the words follow the answers, points are counted, and it begins again at zero', async () => {
  const d = new Desk(empty()); await d.edit([{ do: 'addRecipe', name: 'A story with answers and points' }, { do: 'addRecipe', name: 'A value that changes in steps' }]);
  const press = (x: string) => ({ press: `puck:answers/ring/${x}` }), t = await d.ok('simulate', { script: [{ place: 1 }, press('Start'), press('B'), { wait: 0.3 }, press('A'), { wait: 0.3 }, { look: true, values: ['root/number'] }, { wait: 11 }, { look: true, values: ['root/number'] }] });
  assert.match(t, /enter Plot: Result[^]*Points: 2[^]*enter Plot: Welcome[^]*Points: 0/); assert.match(t, /set lamp\/colour|lampcolour/); assert.match(await d.ok('check'), /\n0 errors|No problem/);
});
test('the recipe for two people: it waits for both pucks, and a puck that is gone for 10 s ends the game wherever it was; loose words are understood', async () => {
  const d = new Desk(empty()); await d.edit([{ do: 'addRecipe', name: 'Two people: it waits until both pucks are there' }, { do: 'addNode', id: 'count', use: 'artlux/format-number@1' }, { do: 'setChannel', id: 'n', channel: { name: 'game/n', kind: 'number', start: 3 } }, { do: 'connect', from: 'game/n', to: 'count.Value' }, { do: 'setInput', id: 'sheet', name: 'Background colour', input: { value: { r: 1, g: 0, b: 0 } } }]);
  assert.deepEqual(d.now.root.nodes.count!.in!.Value, { channel: 'n' }); assert.ok(d.now.root.nodes.sheet!.in!.Background);
  const t = await d.ok('simulate', { script: [{ place: 1 }, { wait: 1 }, { place: 2 }, { wait: 4 }, { lift: 1 }, { wait: 5 }, { place: 1 }, { wait: 1 }, { lift: 1 }, { wait: 11 }] }); assert.match(t, /message = "Ready\?"[^]*message = "Go!"[^]*message = "Try it alone[^"]*"/); assert.equal(t.match(/"Go!"/g)!.length, 1, 'one who picks it up to look at it does not end the game');
});
test('own code: a finger on the table, its events fired by hand, and the puck itself turned', async () => {
  const d = new Desk(empty()); await d.edit([{ do: 'addRecipe', name: 'A light that follows a puck' }]);
  assert.match(await d.ok('simulate', { script: [{ place: 1 }, { turn: 'puck', puck: 1, to: 180 }, { wait: 1 }, { look: true, values: ['root/range'] }] }), /Output = 0\.5/);
  assert.match(await d.ok('simulate', { script: [{ tap: [300, 300] }] }), /a finger at 300, 300/);
});
test('a wave from 0 to 1 into degrees is told, for nobody sees it turn', async () => {
  const add = (use: string, id: string) => ({ do: 'addNode', id, use }), base = [add('artlux/lfo@1', 'wave'), add('artlux/transform-3d@1', 'place')];
  const t = await new Desk(empty()).edit([...base, { do: 'connect', from: 'wave.Phase', to: 'place.Rotate Y' }]);
  has(t, 'it turns by 1 degree only', 'round1.Output');
  const right = await new Desk(empty()).edit([...base, { do: 'addNode', id: 'round1', use: 'artlux/map-range@1', in: { 'Out Max': 360 } }, { do: 'connect', from: 'wave.Phase', to: 'round1.Input' }, { do: 'connect', from: 'round1.Output', to: 'place.Rotate Y' }]);
  assert.doesNotMatch(right, /1 degree only/);
});
test('the first thing on a screen says what the screen is called, once, and how it gets the name of the author', async () => {
  const d = new Desk(autumn()), id = Object.entries(d.now.room.outputs).find(([, o]) => o.kind === 'screen')![0], had = d.now.room.outputs[id]!, e = new Desk({ ...empty(), room: { ...d.now.room } });
  const t = await e.edit([{ do: 'addNode', id: 'mur', use: 'artlux/screen@1', set: { Output: id } }]); has(t, `is called "${had.name}"`, '"do":"renameOutput"');
  const again = await e.edit([{ do: 'setOutput', id, output: { ...had, name: 'Mur' } }]); assert.equal(e.now.room.outputs[id]!.name, 'Mur'); assert.deepEqual({ ...e.now.room.outputs[id], name: had.name }, had); void again;
  assert.doesNotMatch(await e.edit([{ do: 'addNode', id: 'wave', use: 'artlux/lfo@1' }]), /is called "/);
});
test('a light that is wired to the table is told, for the table has its own', async () => {
  const t = await new Desk(empty()).edit([{ do: 'addNode', id: 'sun', use: 'artlux/directional-light@1' }, { do: 'addNode', id: 'table', use: 'artlux/table@1' }, { do: 'connect', from: 'sun.Entity', to: 'table.3D Scene' }]); has(t, 'The light sun does nothing on the table', '"do":"removeNode"');
});
