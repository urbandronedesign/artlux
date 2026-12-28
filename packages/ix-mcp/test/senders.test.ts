// A sender of the room and an assistant: it wires pictures into one that is there. It never adds, changes or removes one, for whoever looks at it stands outside.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Edit, Output, Project } from '@artlux/ix-contracts';
import { libraryPins } from '@artlux/ix-contracts';
import { applyEdits, checkProject } from '@artlux/ix-project';
import { sending } from '../src/border.ts';
import { rehearseDrawn } from '../src/drawn.ts';
import { prepare } from '../src/edit.ts';
import { eyeOf } from '../src/eyes.ts';
import { search } from '../src/library.ts';
import { loose } from '../src/loose.ts';
import { detail, overview } from '../src/outline.ts';
import { simulate } from '../src/simulate.ts';
import { empty } from './help.ts';

const put = (p: Project, l: Edit[]): Project => { const r = applyEdits(p, l, libraryPins); assert.ok(r.ok, r.ok ? '' : r.reason); return r.project; };
const STREAM: Output = { kind: 'sender', name: 'Hall to OBS', by: 'ndi', width: 1280, height: 720 }, FEED: Output = { kind: 'sender', name: 'Feed', by: 'spout', width: 640, height: 480 }, WALL: Output = { kind: 'screen', name: 'Wall', width: 1920, height: 1080 };
const room = (outputs: Record<string, Output> = { stream: STREAM, wall: WALL }) => put(empty(), Object.entries(outputs).map(([id, output]) => ({ do: 'setOutput', id, output })));
const NDI = 'artlux/ndi-sender@1', SPOUT = 'artlux/spout-sender@1', red = { do: 'addNode', id: 'red', use: 'artlux/fill@1', in: { Colour: { value: { r: 1, g: 0, b: 0 } } } };

test('it adds, changes and removes no sender, and turns nothing into one or back: the result is looked at, whatever the edits were', () => {
  const p = room(), to = (outputs: Record<string, Output>) => sending(p, { ...p, room: { ...p.room, outputs } });
  assert.equal(to({ ...p.room.outputs }), null); assert.equal(to({ wall: WALL, stream: { height: 720, width: 1280, by: 'ndi', name: 'Hall to OBS', kind: 'sender' } }), null, 'the order of the fields is no change');
  for (const more of [{ name: 'Hall' }, { by: 'spout' }, { width: 1920 }, { height: 1080 }]) assert.match(to({ wall: WALL, stream: { ...STREAM, ...more } as Output })!, /"stream" gives its picture to other programs.*Only the author changes that/, JSON.stringify(more));
  assert.match(to({ wall: WALL })!, /"stream" gives its picture to other programs, and would be removed\. Only the author removes it, in Outputs/);
  assert.match(to({ ...p.room.outputs, feed: FEED })!, /"feed" would be a new sender\. Only the author adds a sender, on the page Outputs with the button \+ Sender/);
  assert.match(to({ stream: STREAM, wall: { ...STREAM, name: 'Wall' } })!, /"wall" is a screen, and stays one\. Only the author adds a sender/);
  assert.match(to({ wall: WALL, stream: { ...WALL, name: 'Hall to OBS' } })!, /"stream" is a sender, and stays one/);
});
test('the same said to edit is refused in plain words, and nothing is changed', () => {
  const p = room();
  for (const [e, says] of [
    [{ do: 'setOutput', id: 'feed', output: FEED }, /Only the author adds a sender.*Nothing was changed/], [{ do: 'setOutput', output: FEED }, /Only the author adds a sender/],
    [{ do: 'setOutput', id: 'wall', output: { ...STREAM, name: 'Wall' } }, /"wall" is a screen, and stays one\. Only the author adds a sender/], [{ do: 'setOutput', id: 'stream', output: WALL }, /"stream" is a sender, and stays one/],
    [{ do: 'setOutput', id: 'stream', output: { width: 1920 } }, /gives its picture to other programs/], [{ do: 'setOutput', id: 'stream', output: { by: 'spout' } }, /gives its picture to other programs/],
    [{ do: 'renameOutput', id: 'stream', name: 'Hall' }, /gives its picture to other programs/], [{ do: 'removeOutput', id: 'stream' }, /Only the author removes it/],
  ] as const) assert.throws(() => prepare(p, [e]), (x: Error) => says.test(x.message), JSON.stringify(e));
});
test('it wires a picture into one that is there: found alone, by its way, by its name, or as the output itself', () => {
  const p = room({ stream: STREAM, feed: FEED, wall: WALL }), node = (q: Project, id: string) => q.root.nodes[id]!;
  const a = prepare(p, [red, { do: 'addNode', id: 'out', use: NDI }, { do: 'addNode', id: 'here', use: SPOUT }, { do: 'connect', from: 'red.Picture', to: 'out.Picture' }]).project;
  assert.deepEqual([node(a, 'out').set!.Output, node(a, 'here').set!.Output], ['stream', 'feed']); assert.deepEqual(a.room, p.room); assert.ok(a.root.wires.some(w => w.to[0] === 'out')); assert.equal(sending(p, a), null);
  assert.equal(node(prepare(p, [{ do: 'addNode', id: 'out', use: NDI, set: { Output: 'Hall to OBS' } }]).project, 'out').set!.Output, 'stream');
  // A wire to the output, as models write it: its node is made, and it is the right one of the two.
  const c = prepare(p, [red, { do: 'connect', from: 'red.Picture', to: 'feed.Picture' }]).project; assert.equal(node(c, 'feed').use, SPOUT); assert.equal(node(c, 'feed').set!.Output, 'feed');
  assert.deepEqual(checkProject(c, libraryPins).filter(x => x.level === 'error'), []);
});
test('where there is none, none is made: the answer says who adds it', () => {
  for (const [use, way] of [[NDI, 'NDI'], [SPOUT, 'Spout']] as const) {
    // One for the other way does not count.
    const other = room(use === NDI ? { feed: FEED } : { stream: STREAM }), r = prepare(other, [{ do: 'addNode', id: 'out', use }]);
    assert.deepEqual(r.project.room, other.room); assert.equal(r.project.root.nodes.out!.set?.Output, undefined);
    assert.match(JSON.stringify(r), new RegExp(`the room has no ${way} sender\\. Only the author adds a sender`));
    assert.match(search(other, use === NDI ? 'NDISender' : 'SpoutSender', 1), new RegExp(`The room has no ${way} sender yet\\. Only the author adds a sender`));
  }
  assert.match(search(room(), 'send a picture to obs', 3), /NDISender[^]*Output is one of: "stream" \(Hall to OBS\)/);
});
test('a sender is told in few words, in the room and in a tried visit', async () => {
  const p = prepare(room(), [red, { do: 'addNode', id: 'out', use: NDI }, { do: 'connect', from: 'red.Picture', to: 'out.Picture' }]).project;
  for (const l of [overview(p, []), detail(p, 'room', null)]) assert.match(l.join('\n'), /stream "Hall to OBS": NDI sender, a picture for other programs, 1280 x 720/);
  const text = await simulate(p, [{ wait: 0.2 }, { look: true }] as never, { maxMs: 10_000, now: () => performance.now() });
  assert.match(text, /stream \(NDI sender\): colour \{"r":1,"g":0,"b":0\}/); assert.match(text, /wall \(screen\): black/);
  assert.doesNotMatch([...loose(p).values()].join('\n'), /nobody sees|renameOutput/);
});
test('it is looked at as a screen is: when it is named, or when nothing else is there', () => {
  const eye = (p: Project, a: object) => eyeOf(p, a, [], []);
  assert.equal(eye(room(), { width: 800 })!.output, 'wall', 'the wall, for a sender is mostly a second way to the same picture'); assert.equal(eye(room({ stream: STREAM }), { width: 800 })!.output, 'stream');
  const close = eye(room(), { output: 'Hall to OBS', part: { x: 0, y: 0, width: 400 } })!; assert.equal(close.output, 'stream'); assert.equal(close.part!.height, 225);
  assert.throws(() => eye(room({ stream: STREAM, feed: FEED }), { width: 800 }), /which one\? .*feed.*stream/);
});
test('a rehearsal says when a sender that is wired stays black, and is silent when it is not', async () => {
  const p = prepare(room({ stream: STREAM }), [red, { do: 'addNode', id: 'out', use: NDI }, { do: 'connect', from: 'red.Picture', to: 'out.Picture' }]).project;
  const go = (says: string) => rehearseDrawn(p, (async () => ({ text: '', says: [`Hall to OBS, 2.0 s: ${says}`], problems: [] })) as never, {});
  assert.match((await go('NOTHING TO SEE')).hints.join(), /The sender "Hall to OBS" showed nothing/); const fine = await go('red all over'); assert.deepEqual(fine.hints, []); assert.ok(fine.tried.length);
});
