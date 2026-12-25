// Finding a node by a plain word, and reading a value.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LIBRARY } from '@artlux/ix-contracts';
import type { Visit } from '@artlux/ix-contracts';
import { autumn } from '@artlux/ix-contracts/fixtures';
import { findNodes } from '../src/search.ts';
import { dragged, inputNow, outputNow, parseNumber, scaleOf, textOf } from '../src/values.ts';
import type { LiveFrame } from '../src/values.ts';

const p = autumn(), find = (text: string, path = 'root') => findNodes(p, path, LIBRARY, text);
test('plain words find the node', () => {
  assert.equal(find('smooth')[0]!.name, 'Damper');
  assert.equal(find('damp')[0]!.name, 'Damper');
  assert.equal(find('states')[0]!.name, 'Automata');
  assert.equal(find('Stones')[0]!.what && 'use' in find('Stones')[0]!.what ? (find('Stones')[0]!.what as { use: string }).use : '', 'block:stones');
  assert.deepEqual(find('zzzz'), []);
});
test('what is new comes before what is there, a film before what plays films', () => {
  for (const [text, name] of [['new', 'New block'], ['block', 'New block'], ['puck', 'New puck UI'], ['channel', 'New channel'], ['film', 'VideoFile']] as const) assert.equal(find(text)[0]!.name, name, text);
  assert.ok(findNodes(p, 'root', LIBRARY, 'channel', () => true).every(f => f.key !== 'new channel'));
});
test('a film that waits is offered a Timeline first', () => assert.equal(findNodes(p, 'root', LIBRARY, '', () => true, 'content')[0]!.name, 'Timeline'));
test('what cannot stand here is told only to who asks for it', () => {
  assert.ok(find('', 'block:quiz').every(f => !f.not));
  const f = find('videofile', 'block:quiz');
  assert.match(f[0]!.not!, /outside/);
  for (const x of ['scenefile', 'imagefile']) assert.match(find(x, 'block:quiz')[0]!.not!, /outside/); assert.equal(find('imagefile')[0]!.not, undefined);
  assert.match(find('puck', 'block:quiz').find(x => x.key === 'new puck')!.not!, /project/);
  assert.ok(!find('quiz', 'block:quiz').some(x => 'use' in x.what && x.what.use === 'block:quiz'));
});
test('only what takes the wire is offered', () => assert.deepEqual(findNodes(p, 'root', LIBRARY, '', w => 'use' in w && w.use === 'artlux/damper@1').map(f => f.name), ['Damper']));
test('values are short', () => {
  assert.deepEqual([null, undefined, '', 3, 0.123, 1234.56, true, 'assets/sea.mp4', { r: 1, g: 0, b: 0 }, { x: 1, y: 0.5 }, [], [1, 2]].map(v => textOf(v)), ['–', '–', '–', '3', '0.12', '1234.6', 'on', 'sea.mp4', '#ff0000', '1, 0.50', '–', '2 items']);
  assert.equal(textOf({ kind: 'mix', a: { kind: 'page', page: 'Menu' }, b: null, amount: 0.9 } as never), 'page Menu');
});
test('an input shows its wire, its channel or its own value', () => {
  const f = { visit: { now: 0, runs: { 0: { id: 0 } }, machines: {}, channels: { hour: 19 }, pucks: {} } as unknown as Visit, values: { '0/logic': { Wall: null, Strip: 0.25 } } } satisfies LiveFrame;
  assert.equal(inputNow(p, f, 'root', 0, 'strip', { name: 'Colour', kind: 'number' }), 0.25);
  assert.equal(inputNow(p, f, 'root', undefined, 'strip', { name: 'Colour', kind: 'number' }), undefined);
  assert.equal(inputNow(p, f, 'root', 0, 'day', { name: 'Time Of Day', kind: 'number' }), 19);
  assert.equal(inputNow(p, null, 'block:water', undefined, 'mul', { name: 'B', kind: 'number', value: 1 }), 1.5);
  assert.equal(outputNow(f, 0, 'toString', 'length'), undefined);
});
test('a number under the hand keeps to its limits and its steps', () => {
  assert.equal(dragged(0, 100, 0, 1, false), 0.5);
  assert.equal(dragged(0, 100, 0, 1, true), 0.05);
  assert.equal(dragged(0.5, 9999, 0, 1, false), 1);
  assert.equal(dragged(0.5, -9999, 0, 1, false), 0);
  assert.equal(dragged(1000, 10, undefined, undefined, false), 1100);
  assert.deepEqual(scaleOf('ms'), { by: 1000, unit: 's' });
});
test('a number as people write it', () => {
  const whole = (t: string) => parseNumber(t, true), part = (t: string, unit?: string) => parseNumber(t, false, unit);
  for (const t of ['1920', '1,920', '1.920', '1 920', '1\u202f920', '1\u00a0920', "1'920", '1920px', '1920 px', '1920.0']) assert.equal(whole(t), 1920, t);
  assert.equal(whole('1,234,567'), 1234567); assert.equal(whole('12,5'), 12.5); assert.equal(whole('0.125'), 0.125); assert.equal(whole('-5'), -5); assert.equal(whole('1e3'), 1000);
  for (const [t, v] of [['0,5', 0.5], ['1,920', 1.92], ['1.920', 1.92], [',5', 0.5], ['1.234,5', 1234.5], ['1,234.5', 1234.5], ['-0,25', -0.25]] as const) assert.equal(part(t), v, t);
  assert.equal(part('2,5 s', 'ms'), 2500); assert.equal(part('2500 ms', 'ms'), 2500); assert.equal(part('2.5', 'ms'), 2500); assert.equal(part('90°', 'degrees'), 90); assert.equal(part('30 mm', 'mm'), 30);
  for (const t of ['abc', '', '-', '1-2', '12 apples', '192 cm', '50%', '1.2.3', '1,2.3,4', '..']) assert.equal(part(t, 'mm'), null, t);
});
test('several wires into one input arrive as one list, in the order of the canvas', () => {
  const q = structuredClone(p), many = { name: 'Puck UI', kind: 'picture', many: true } as const, first = q.root.wires.find(w => w.to[0] === 'table' && w.to[1] === 'Puck UI')!.from, page = (node: string) => ({ kind: 'page', run: 0, page: node, node }) as never;
  q.root.wires.push({ from: ['logic', 'Wall'], to: ['table', 'Puck UI'] }); q.root.nodes[first[0]]!.at = [0, 900]; q.root.nodes.logic!.at = [0, 0];
  const f = (of: object): LiveFrame => ({ visit: { runs: { 0: {} } } as unknown as Visit, values: { [`0/${first[0]}`]: { [first[1]]: [page('a'), page('b')] }, '0/logic': of } } as LiveFrame);
  assert.deepEqual(inputNow(q, f({ Wall: page('w') }), 'root', 0, 'table', many), [page('w'), page('a'), page('b')]); assert.deepEqual(inputNow(q, f({ Wall: null }), 'root', 0, 'table', many), [page('a'), page('b')]);
});
test('the word of a node wins over a filter that can also do it', () => { for (const w of ['multiply', 'add', 'subtract', 'divide']) assert.equal(find(w)[0]!.key, `artlux/${w}@1`); });
