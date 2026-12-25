import { test } from 'node:test';
import assert from 'node:assert/strict';
import { autumn } from '@artlux/ix-contracts/fixtures';
import { big } from './big.ts';
import { Desk } from './help.ts';

const run = (script: object[], p = autumn()) => new Desk(p).ok('simulate', { script });
const has = (t: string, ...list: string[]) => { for (const s of list) assert.ok(t.includes(s), `${s}\n${t}`); };

test('a visit: states with their time, the room when asked, and what each arrow waits for', async () => {
  const t = await run([{ place: 1 }, { press: 'puck:menu/start' }, { wait: 6 }, { look: true, values: ['block:stones/tl'] }, { until: 'root/logic/quiz', within: 10 }, { press: 'block:quiz/square' }, { wait: 3 }]);
  has(t, '0.23 enter Logic: Day', 'wall (screen): film "assets/sea.mp4"', 'block:stones/tl: Picture = ', '10.23 enter Logic: Quiz', 'set game/score = 1', '## at the end', 'root/logic is in quiz "Quiz"', 'a5 -> rest: block finished [not finished yet]', 'block:quiz/au/ok is in p2 "Page 2"', 'r2 -> end: after 2 s [0.9', 'block:quiz runs, to touch in the 3D scene: block:quiz/circle, block:quiz/square', 'channels that changed: score = 1');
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
test('a script is read whole before it starts', async () => {
  const d = new Desk(autumn());
  for (const [move, re] of [[{}, /Move 2: it needs one of wait/], [{ wait: 1, press: 'puck:menu/start' }, /two moves/], [{ wait: 1, puck: 1 }, /"puck" does not go with wait/], [{ press: 'puck:menu/hour' }, /is not a button or an item of a menu\. Use \{"turn".*Here: puck:menu\/back/], [{ press: 'puck:menu/strat' }, /Do you mean start/], [{ turn: 'puck:menu/hour' }, /say the new value/], [{ turn: 'puck:menu/start', to: 1 }, /is not a thing that is turned or set\. Here: puck:menu\/hour/], [{ until: 'root/logic' }, /is not a state/], [{ go: 'root/logic/Quizz' }, /Do you mean quiz/], [{ set: 'houre', to: 1 }, /Do you mean hour/], [{ look: true, values: ['root'] }, /is a graph/], [{ wait: 600 }, /600 s at most/]] as const)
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
