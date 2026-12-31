// The page Touch: what the fingers did, and where the piece listens to them.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Project, TableEvent } from '@artlux/ix-contracts';
import { agoText, controlKinds, createTouching, firstControl, listeners, touchScreens } from '../src/touch.ts';
import { HELP } from '@artlux/ix-help';
import { helpView } from '../src/helps.ts';

const at = (x: number, y = 0) => ({ x, y });
const e = (id: number, phase: 'down' | 'move' | 'up' | 'cancel', x = 0): TableEvent => ({ kind: 'finger', id, phase, at: at(x) });
const puck = (x: number, turned = 0) => ({ puck: 1 as const, at: at(x), angle: 0, turned, state: 'here' as const });
const go = () => { const w = createTouching(); return { w, f: (t: number, touches: TableEvent[] = [], pucks: ReturnType<typeof puck>[] = []) => { w.push({ visit: { now: t }, pucks, touches }); return w.now()!; } }; };

test('a short press in one place is a tap; a long one, a far one and a lost one are not', () => {
  const { f } = go(); f(0);
  assert.equal(f(100, [e(1, 'down', 50)]).fingers.length, 1); const n = f(300, [e(1, 'up', 55)]); assert.deepEqual(n.tap, { t: 300, at: at(55) }); assert.equal(n.fingers.length, 0);
  f(1000, [e(2, 'down')]); assert.equal(f(1600, [e(2, 'up')]).tap!.t, 300);
  f(2000, [e(3, 'down')]); assert.equal(f(2100, [e(3, 'up', 30)]).tap!.t, 300);
  f(3000, [e(4, 'down')]); assert.equal(f(3100, [e(4, 'cancel')]).tap!.t, 300);
  assert.equal(f(4000, [e(5, 'down', 9), e(5, 'up', 9)]).tap!.t, 4000);
});
test('the idle time starts again with what comes, goes or moves, not with what lies still', () => {
  const { f } = go(); assert.equal(f(1000, [], [puck(100)]).used, 1000);
  assert.equal(f(5000, [], [puck(102)]).used, 1000); assert.equal(f(6000, [], [puck(104)]).used, 6000); assert.equal(f(7000, [], [puck(104, 5)]).used, 7000); assert.equal(f(8000).used, 8000);
  f(9000, [e(1, 'down')]); assert.equal(f(9500, [e(1, 'move', 2)]).used, 9000); assert.equal(f(9600, [e(1, 'move', 4)]).used, 9600); assert.equal(f(20000).used, 9600);
});
test('a new piece begins again', () => { const { w, f } = go(); f(5000, [e(1, 'down')]); const n = f(10); assert.deepEqual([n.fingers.length, n.tap, n.used], [0, null, 10]); w.push(null); assert.equal(w.now(), null); });
test('where the piece listens, also in a block that is not used', () => {
  const node = (use: string, set?: Record<string, number>) => ({ use, at: [0, 0] as [number, number], ...(set && { set }) }), graph = (nodes: object) => ({ nodes, wires: [] });
  const block = (nodes: object) => ({ name: 'Stones', inputs: [], outputs: [], graph: graph(nodes) });
  const p = { format: 1, name: 'P', channels: {}, pucks: {}, room: { format: 1, outputs: {} }, blocks: { a: block({ t: node('artlux/touches@1') }), b: block({ t: node('artlux/touches@1') }) }, root: graph({ i: node('artlux/idle@1', { Seconds: 20 }), x: node('block:a') }) } as unknown as Project;
  assert.deepEqual(listeners(p).map(l => [l.path, l.place, l.seconds, l.apart]).sort(), [['block:a', 'Stones', undefined, undefined], ['block:b', 'Stones', undefined, true], ['root', '', 20, undefined]]);
});
test('the words for a time', () => { assert.equal(agoText(59900), '59 s'); assert.equal(agoText(61000), '1 min 1 s'); });
test('the kinds of Controls follow the room: pucks and fingers only with a table, or a screen that is heard', () => {
  const node = (use: string, set?: Record<string, string>) => ({ use, at: [0, 0] as [number, number], ...(set && { set }) }), screen = { kind: 'screen' as const, name: 'S', width: 1920, height: 1080 };
  const p = (outputs: object, nodes: object) => ({ format: 1, name: 'P', channels: {}, pucks: {}, blocks: {}, room: { format: 1, outputs }, root: { nodes, wires: [] } }) as unknown as Project, who = { w: node('artlux/people@1') };
  const is = (x: Project) => [controlKinds(x).join(), firstControl(x)];
  assert.deepEqual(is(p({ t: { kind: 'table', name: 'T', widthMm: 1660, heightMm: 930 } }, who)), ['pucks,touch,people', 'pucks']);
  assert.deepEqual(is(p({ a: screen, b: screen }, who)), ['people', 'people']); assert.deepEqual(is(p({ a: screen }, {})), ['people', null], 'nothing to play with');
  const heard = p({ a: screen, b: screen }, { f: node('artlux/touches@1', { Where: 'b' }) }); assert.deepEqual(is(heard), ['touch,people', 'touch']); assert.deepEqual(touchScreens(heard).map(([id]) => id), ['b']);
  assert.deepEqual(touchScreens(p({ a: screen, b: screen }, { f: node('artlux/touch-gesture@1', { Where: 'All' }) })).map(([id]) => id), ['a', 'b']);
  // A wall that a sensor watches is a glass to play on, also when only buttons of a drawing listen.
  const walled = p({ a: screen, b: screen }, {}); walled.room.areas = { w: { name: 'Wall', from: 'MUR', kind: 'touch', screens: ['b'], place: { by: 'numbers', width: 4, height: 2, x: 0, y: 0, turn: 0, mirror: false } } };
  assert.deepEqual(is(walled), ['touch,people', 'touch']); assert.deepEqual(touchScreens(walled).map(([id]) => id), ['b']);
  assert.deepEqual(is(p({ a: screen }, { f: node('artlux/touches@1', { Where: 'b' }), ...who })), ['people', 'people'], 'a screen that is gone is no glass');
});
test('a piece that asks only for hands opens on Touch, where a hand is played on the wall; so does the help of Hands', () => {
  const help = HELP['artlux/hands@1']!.project;
  assert.equal(firstControl(help), 'touch'); assert.deepEqual(touchScreens(help).map(([id]) => id), ['wall']); assert.equal(helpView(HELP['artlux/hands@1']!).control, 'touch');
  assert.equal(helpView(HELP['how:arrow-walks']!).control, 'people');
  const both = { ...help, root: { ...help.root, nodes: { ...help.root.nodes, who: { use: 'artlux/people@1', at: [0, 0] as [number, number] } } } };
  assert.equal(firstControl(both), 'people');
  assert.equal(firstControl({ ...help, room: { ...help.room, areas: {} } }), 'people', 'no wall: nothing to press on');
});
