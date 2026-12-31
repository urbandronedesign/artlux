// A room with a floor and a wall: plain words find what belongs there, nothing speaks of a table or a puck that is not there, and write_code takes an output of the room as "to".
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { Project, Room } from '@artlux/ix-contracts';
import { search } from '../src/library.ts';
import { REST_TEXT } from '../src/rest.ts';
import { Desk, empty } from './help.ts';

const ROOM = JSON.parse(readFileSync(new URL('../../../examples/interactive-floor/room.json', import.meta.url), 'utf8')) as Room;
const floor = (): Project => ({ ...empty(), room: structuredClone(ROOM) });
const withTable = (p: Project): Project => { p.room.outputs.table = { kind: 'table', name: 'Table', widthMm: 1660, heightMm: 930 }; return p; };
/** The names of what was found, in order. */
const names = (text: string) => text.split('\n').filter(l => /^\S.*\[[^\]]+\]/.test(l)).map(l => l.slice(0, l.indexOf(']') + 1));

test('plain words for a floor and a wall: the right node or recipe is in the first two', () => {
  const wishes: [string, RegExp][] = [
    ['floor', /TrackingPicture|People|floor/i], ['a place on the floor', /TriggerZone|A place on the floor/], ['somebody stands in a place', /TriggerZone|A place on the floor/],
    ['stay on a spot for two seconds', /TriggerZone/], ['people walk', /People/], ['hands on a wall', /Hands/], ['button for a wall', /Buttons for a Wall/],
    ['un lieu au sol', /TriggerZone|A place on the floor/], ['rester deux secondes au même endroit', /TriggerZone/], ['quelqu\'un marche', /People/], ['mains sur le mur', /Hands/], ['bouton sur le mur', /Buttons for a Wall/],
  ];
  for (const [words, right] of wishes) {
    const first = names(search(floor(), words, 4)).slice(0, 2);
    assert.ok(first.some(n => right.test(n)), `${words}: ${first.join(' | ')}`);
    assert.ok(first.every(n => !/AxisAndGrid|^Round\b|LocalTime/.test(n)), `${words}: ${first.join(' | ')}`);
  }
});

test('find "plan an experience": only what the room has, and all of it for an empty room', async () => {
  const plan = async (p: Project) => new Desk(p).ok('find', { words: 'plan an experience' });
  const parts = (t: string) => ['With a table', 'On a floor', 'At a wall'].filter(h => t.includes(`### ${h}`));
  const none = await plan(floor());
  assert.deepEqual(parts(none), ['On a floor', 'At a wall']); assert.doesNotMatch(none, /\bpucks?\b|\*Table:\*/i);
  const table = await plan(withTable(empty()));
  assert.deepEqual(parts(table), ['With a table']); assert.doesNotMatch(table, /\*(Floor|Wall):\*/); assert.match(table, /\bpuck/i);
  assert.deepEqual(parts(await plan(withTable(floor()))), ['With a table', 'On a floor', 'At a wall']);
  assert.deepEqual(parts(await plan(empty())), ['With a table', 'On a floor', 'At a wall']);
});

test('the way back to rest is said for the room there is', async () => {
  const rest = async (p: Project) => new Desk(p).ok('find', { words: 'makeRest' });
  const t = await rest(floor()); assert.match(t, /"do":"makeRest"/); assert.match(t, /on the floor/); assert.doesNotMatch(t, /\b(table|puck)s?\b/i);
  assert.ok((await rest(withTable(floor()))).startsWith(REST_TEXT)); assert.ok((await rest(empty())).startsWith(REST_TEXT));
});

const SHADER = 'void main() { gl_FragColor = vec4(1.0); }';
const write = (d: Desk, more: object) => d.tools.call('write_code', { name: 'Glow', why: 'x', code: SHADER, ...more });

test('write_code "to" an output of the room makes a Screen on it, and says so', async () => {
  const d = new Desk(floor()), r = await write(d, { to: 'Floor' });
  assert.equal(r.isError, false, r.text); assert.match(r.text, /It goes to a Screen on "Floor"\./);
  const screen = d.now.root.nodes.floor!; assert.equal(screen.use, 'artlux/screen@1'); assert.equal(screen.set!.Output, 'floor');
  assert.ok(d.now.root.wires.some(w => w.from[0] === 'glow' && w.to.join() === 'floor,Picture'));
  // The neighbour: a screen on that output shows something already, under another name, and to replace it and to lay over it could both be meant.
  const two = new Desk(floor()); await two.edit([{ do: 'addNode', id: 'big', use: 'screen', set: { Output: 'floor' } }]); await write(two, { to: 'big' });
  const before = two.now, fed = await write(two, { name: 'Other', to: 'Floor' });
  assert.equal(fed.isError, true, fed.text); assert.match(fed.text, /shows something already.*"to": "big"/); assert.equal(two.now, before);
  // A node of that name wins over the output.
  const e = new Desk(floor()); await e.edit([{ do: 'addNode', id: 'wall', use: 'screen', set: { Output: 'floor' } }]);
  assert.equal((await write(e, { to: 'wall' })).isError, false); assert.equal(e.now.root.nodes.wall!.set!.Output, 'floor'); assert.equal(Object.values(e.now.root.nodes).filter(n => n.use === 'artlux/screen@1').length, 1);
});

test('write_code "to" a node that takes layers: the answer says the way there', async () => {
  const d = new Desk(floor()); await d.edit([{ do: 'addNode', id: 'sheet', use: 'renderer-2d' }]);
  const r = await write(d, { to: 'sheet' });
  assert.equal(r.isError, true, r.text); assert.match(r.text, /takes layers, not a picture.*draw-picture/);
});

test('a channel that is written by neither is refused, and the answer says who writes which', async () => {
  const d = new Desk(floor()), t = await d.noEdit([{ do: 'setChannel', id: 'c', channel: { name: 'a/b', kind: 'number', start: 0, of: 'table', write: 'nodes' } }]);
  assert.match(t, /one of all \(.*\) or logic \(/);
});

test('hands wipe a wall clear: it goes to the wall, a hand is heard, and the visits find no fault', async () => {
  const d = new Desk(floor());
  assert.doesNotMatch(await d.edit([{ do: 'addRecipe', name: 'Hands on a wall wipe a picture clear' }]), /has no table/);
  assert.deepEqual(Object.values(d.now.root.nodes).filter(n => n.use === 'artlux/screen@1').map(n => n.set!.Output), ['wall']);
  assert.match(await d.ok('simulate', { script: [{ person: 'ana', at: [-300, 0], where: 'Wall' }, { wait: 2 }, { look: true }] }), /hands/i);
  assert.match(await d.ok('check', { visits: true }), /no fault found/);
});
