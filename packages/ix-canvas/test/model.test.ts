// What the canvas reads out of a project, on the shared one.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NEW_FADE, libraryPins } from '@artlux/ix-contracts';
import type { Arrow, Edit, Project, Visit } from '@artlux/ix-contracts';
import { autumn } from '@artlux/ix-contracts/fixtures';
import { applyEdits } from '@artlux/ix-project';
import { note } from '../src/live.ts';
import { arrowKey, channelUses, channelValue, freeOutput, freePin, freshId, freshName, freshState, heard, likelyWhen, machineAt, mayConnect, newChannel, newLine, newMachine, placeOf, playedBy, remaining, removal, resolve, runOf, signs, stateKey, stateLine, trailTo, up, usersOf, whenText, otherPages, keyText } from '../src/model.ts';

const ok = (p: Project, ...edits: Edit[]): Project => { const r = applyEdits(p, edits, libraryPins); assert.ok(r.ok, r.ok ? '' : r.reason); return r.project; };
const visit = (more: Partial<Visit>) => ({ now: 5000, runs: {}, machines: {}, channels: {}, pucks: {}, ...more }) as unknown as Visit;

test('a place is followed through copies and states, and up leads back', () => {
  const p = autumn(), eve = resolve(p, { at: 'graph', trail: ['eve'] });
  assert.equal(eve.path, 'block:stones');
  const deep = resolve(p, { at: 'graph', trail: ['quiz'], machine: { node: 'au', inside: ['ok'] } });
  assert.deepEqual(Object.keys(deep.machine!.machine.states), ['p1', 'p2', 'end']);
  const a = up(placeOf(deep)), b = up(a), c = up(b);
  assert.deepEqual([a, b, c], [{ at: 'graph', trail: ['quiz'], machine: { node: 'au', inside: [] } }, { at: 'graph', trail: ['quiz'] }, { at: 'graph', trail: [] }]);
});
test('what is gone is left one step at a time', () => {
  const p = autumn();
  assert.deepEqual(resolve(p, { at: 'graph', trail: ['day', 'nothing'] }).trail, ['day']);
  assert.deepEqual(resolve(p, { at: 'graph', trail: ['toString'] }).trail, []);
  assert.deepEqual(resolve(p, { at: 'graph', trail: ['quiz'], machine: { node: 'au', inside: ['ok', 'gone'] } }).machine!.at.inside, ['ok']);
  assert.equal(resolve(p, { at: 'graph', trail: [], machine: { node: 'dunes', inside: [] } }).machine, undefined);
});
test('the logic is written in words', () => {
  const p = autumn(), m = p.root.nodes.logic!.machine!, says = (id: string) => whenText(p, m.arrows.find(a => a.id === id)!);
  assert.deepEqual([says('a1'), says('a2'), says('a3')], ['Start · hour > 17 h', 'Start', 'finished']);
  assert.equal(whenText(p, { id: 'x', from: 'a', to: 'b', when: { after: 2500 } }), 'after 2.5 s');
  assert.equal(whenText(p, { id: 'x', from: 'a', to: 'b', when: { value: { any: [{ channel: 'hour', op: 'below', value: 6 }, { channel: 'gone', op: 'is', value: true }] } } }), 'hour < 6 h or ? = on');
  assert.equal(stateLine(p, p.root, m.states.eve!), '▣ StonesEvening');
  assert.equal(stateLine(p, p.blocks.quiz!.graph, machineAt(p, { graph: 'block:quiz', node: 'au' })!.states.ok!), 'score +1');
});
test('who plays, who uses, who reads and writes', () => {
  const p = autumn();
  assert.deepEqual(playedBy(p.root).get('eve')!.map(x => x.name), ['Evening']);
  assert.deepEqual(usersOf(p, 'block:stones').map(u => u.node), ['day', 'eve']);
  const hour = channelUses(p, 'hour');
  assert.deepEqual(hour.filter(u => u.writes).map(u => u.name), ['PuckUI › Hour']);
  assert.equal(hour.filter(u => !u.writes).length, 3);
  assert.deepEqual(channelUses(p, 'score').map(u => [u.state, u.writes]), [['ok', true]]);
  assert.deepEqual([trailTo(p, 'block:stones'), trailTo(p, 'block:nobody'), trailTo(p, 'root')], [['day'], null, []]);
});
test('the run that is shown is the one that started last', () => {
  const v = visit({ runs: { 0: { id: 0, since: 0 }, 3: { id: 3, parent: 0, node: 'day', since: 100 }, 7: { id: 7, parent: 0, node: 'day', since: 900 } } as unknown as Visit['runs'] });
  assert.deepEqual([runOf(v, []), runOf(v, ['day']), runOf(v, ['eve']), runOf(undefined, [])], [0, 7, undefined, undefined]);
});
test('an event is seen on its way out of a part, and into another one', () => {
  const p = autumn(), v = visit({ runs: { 0: { id: 0, part: 'root', node: null, parent: null, since: 0 }, 3: { id: 3, part: 'puck:menu', node: 'puck', parent: 0, since: 0 } } });
  assert.deepEqual(heard(p, v, { run: 3, node: 'start', pin: 'Pressed' }).includes('0/puck.Start'), true);
  assert.deepEqual(heard(p, v, { run: 9, node: 'x', pin: 'y' }), ['9/x.y']);
  const list = new Map<string, number>();
  for (let i = 0; i < 1200; i++) note(list, `k${i}`, i);
  assert.equal(list.size, 500); assert.ok(list.has('k1199') && !list.has('k0'));
});
test('a new screen takes an output that is free, a new pin a name that is free', () => {
  const p = autumn();
  assert.equal(freeOutput(p, 'artlux/screen@1'), undefined);
  assert.ok(freeOutput(ok(p, { do: 'removeNode', graph: 'root', id: 'side' }), 'artlux/screen@1'));
  assert.equal(freePin([{ name: 'Film' }], 'Film'), 'Film 2'); assert.equal(freePin([], 'finished'), 'finished 2');
});
test('time left on an arrow: only from the active state, from its edit when it is newer', () => {
  const a: Arrow = { id: 'm3', from: 'l', to: 'm', when: { after: 20000 } }, at = (m: object) => visit({ machines: { '1/pages': { at: 'l', since: 1000, was: {}, ...m } } as unknown as Visit['machines'] });
  assert.deepEqual([remaining(at({}), '1/pages', a), remaining(at({ added: { m3: 4000 } }), '1/pages', a), remaining(at({ at: 'm' }), '1/pages', a), remaining(at({}), '2/pages', a)], [16000, 19000, null, null]);
});
test('a channel gives its first value until it is known', () => {
  const p = autumn();
  assert.equal(channelValue(p, undefined, 'hour'), 10.9);
  assert.equal(channelValue(p, visit({ channels: { hour: 20 } }), 'hour'), 20);
  assert.equal(channelValue(p, undefined, 'gone'), null);
});
test('a problem shows on its thing and on every part around it', () => {
  const p = autumn(), s = signs(p, [{ level: 'warning', text: 'A', part: 'block:quiz', node: 'au', arrow: 'q1' }, { level: 'error', text: 'B', part: 'block:quiz', node: 'au', state: 'ask' }, { level: 'warning', text: 'C', channel: 'hour' }]);
  assert.equal(s.node('block:quiz', 'au')!.level, 'error');
  assert.deepEqual(s.node('block:quiz', 'au')!.texts, ['A', 'B']);
  assert.equal(s.of(arrowKey('block:quiz', 'au', 'q1'))!.level, 'warning');
  assert.equal(s.of(stateKey('block:quiz', 'au', 'ask'))!.level, 'error');
  assert.equal(s.node('root', 'quiz')!.level, 'error');
  assert.equal(s.node('root', 'day'), undefined);
  assert.deepEqual(s.of('c hour')!.texts, ['C']);
});
test('new names never meet old ones', () => {
  assert.equal(freshId({ Damper: 1, damper2: 1 }, 'Damper'), 'damper3');
  assert.equal(freshId({}, '1 é?'), 'n');
  assert.notEqual(freshId({}, 'constructor'), 'constructor');
  assert.equal(freshName(['State', 'State 2'], 'State'), 'State 3');
  const m = newMachine(), { id, state } = freshState(m, 8, 16);
  assert.ok(!m.states[id]); assert.deepEqual(state.at, [8, 16]); assert.equal(state.name, 'State 3');
  assert.equal(freshState({ ...m, states: {} }, 0, 0).state.name, 'State 1');
});
test('what the canvas makes is accepted by the document', () => {
  let p = autumn();
  p = ok(p, { do: 'addNode', graph: 'root', id: 'more', node: { use: 'automata', at: [0, 900], machine: newMachine() } });
  const c = newChannel(p);
  p = ok(p, { do: 'setChannel', id: c.id, channel: c.channel });
  assert.equal(newChannel(p).channel.name, 'new/value 2');
  p = ok(p, { do: 'changeArrow', machine: { graph: 'root', node: 'more' }, id: 'a1', change: { if: { all: [newLine(p, c.id, 0.9)] } } });
  assert.deepEqual(p.root.nodes.more!.machine!.arrows[0]!.if, { all: [{ channel: c.id, op: 'below', value: 0.5 }] });
});
test('a new arrow fades', () => {
  assert.deepEqual(newMachine().arrows.map(a => a.fade), [NEW_FADE, NEW_FADE]);
});
test('a new arrow waits for what its state makes likely', () => {
  const p = autumn(), m = p.root.nodes.logic!.machine!, q = p.blocks.quiz!.graph.nodes.au!.machine!;
  assert.deepEqual(likelyWhen(m, 'rest'), { block: 'finished' });
  assert.deepEqual(likelyWhen(m, 'day'), { word: 'go' });
  assert.deepEqual(likelyWhen({ ...q, arrows: [] }, 'ok'), { states: 'finished' });
});
test('a refusal comes from the document, in words', () => {
  const p = autumn(), no = (a: ReturnType<typeof mayConnect>) => { assert.equal(a.ok, false); if (!a.ok) assert.match(a.reason, /^\S.{8,}/); };
  assert.equal(mayConnect(p, 'root', ['puck', 'Start'], ['logic', 'start']).ok, true);
  no(mayConnect(p, 'root', ['puck', 'Start'], ['wall', 'Picture']));
  no(mayConnect(p, 'root', ['switch', 'Left'], ['switch', 'In']));
});
test('an Automata goes before the blocks it plays', () => {
  const p = autumn(), edits = removal(p.root, 'root', ['day', 'logic', 'gone', 'water']);
  assert.deepEqual(edits.map(e => (e.do === 'removeNode' ? e.id : '')), ['logic', 'day', 'water']);
  assert.ok(!ok(p, ...edits).root.nodes.day);
});
test('Otherwise of a PuckPage: no page first, then the pages of that puck UI', () => {
  const g = { nodes: { a: { use: 'artlux/button@1', at: [0, 0], set: { 'On Page': 'Menu' } }, b: { use: 'artlux/button@1', at: [0, 0], set: { 'On Page': '' } }, m: { use: 'automata', at: [0, 0], machine: { start: 's', states: { s: { name: 'Film', at: [0, 0] } }, arrows: {} } } }, wires: [] };
  assert.deepEqual(otherPages(g as unknown as Parameters<typeof otherPages>[0]), [['', 'nothing'], ['Film', 'Film'], ['Menu', 'Menu']]); assert.deepEqual(otherPages(undefined), [['', 'nothing']]);
});
test('keys are named as on this computer', () => { assert.deepEqual(['Undo (Ctrl+Z)', 'Redo (Ctrl+Y)', 'Ctrl+D', 'Fit'].map(s => keyText(s, true)), ['Undo (⌘Z)', 'Redo (⇧⌘Z)', '⌘D', 'Fit']); assert.equal(keyText('Redo (Ctrl+Y)', false), 'Redo (Ctrl+Y)'); });
