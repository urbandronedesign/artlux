// Claude and the Timeline: read as plain lines, written as plain objects.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readTracks } from '@artlux/ix-contracts';
import type { Project } from '@artlux/ix-contracts';
import { Desk, empty } from './help.ts';

const TRACKS = [{ name: 'Films', kind: 'pictures', clips: [{ in: 'Sea', start: 0, length: 3000 }, { in: 'Wood', start: 3000, length: 2000, fadeIn: 500 }] }, { name: 'Light', kind: 'value', keys: [{ t: 0, v: 0 }, { t: 5000, v: 1 }] }, { name: 'Bell', kind: 'events', marks: [1000, { t: 2000 }] }];
const SEA = 'assets/sea.mp4', make = [{ do: 'addNode', graph: 'root', id: 'sea', node: { use: 'artlux/video-file@1', set: { File: SEA } } }, { do: 'addNode', graph: 'root', id: 'tl', node: { use: 'artlux/timeline@1', set: { Length: 5000 } } }, { do: 'setTracks', graph: 'root', id: 'tl', tracks: TRACKS },
  { do: 'connect', graph: 'root', from: ['sea', 'Film'], to: ['tl', 'Sea'] }, { do: 'addNode', graph: 'root', id: 'soft', node: { use: 'artlux/damper@1' } }, { do: 'connect', graph: 'root', from: ['tl', 'Light'], to: ['soft', 'Input'] }];
const tracks = (p: Project) => readTracks(p.root.nodes.tl!.set!.Tracks).tracks!;

test('made in one call: ids and inputs are found, and the wires of the same call reach them', async () => {
  const d = new Desk(empty()), said = await d.edit(make), t = tracks(d.now);
  assert.match(said, /^Done: 6 edits/); assert.deepEqual(t.inputs, ['Sea', 'Wood']);
  assert.deepEqual(t.tracks.map(x => [x.id, x.name]), [['track1', 'Films'], ['track2', 'Light'], ['track3', 'Bell']]);
  assert.deepEqual((t.tracks[2] as { marks: object[] }).marks, [{ id: 'mark1', t: 1000 }, { id: 'mark2', t: 2000 }]);
  assert.equal(d.now.root.wires.length, 2);
});
test('read without one escaped quote, and what is read can be written again', async () => {
  const d = new Desk(empty()); await d.edit(make);
  const at = await d.ok('look', { at: ['root/tl'] }), all = await d.ok('look');
  assert.match(at, /tracks, the first in front; times in ms; setTracks writes them all again: inputs \["Sea","Wood"\]/); assert.match(at, /\{"name":"Films","kind":"pictures"|"name":"Films"/); assert.ok(!at.includes('\\"') && !at.includes('u0022'), at);
  assert.match(all, /Tracks=3 \(look at the node\)/);
  const lines = at.split('\n').filter(l => l.startsWith('  {"')).map(l => JSON.parse(l));
  assert.equal(lines.length, 3);
  assert.match(await d.edit([{ do: 'setTracks', graph: 'root', id: 'tl', tracks: lines }]), /change nothing/);
});
test('written again without ids, a clip at the same place stays the same one; a new name keeps its wires, and no wire is said to be lost', async () => {
  const d = new Desk(empty()); await d.edit(make); const was = tracks(d.now);
  await d.edit([{ do: 'setTracks', graph: 'root', id: 'tl', tracks: [{ ...TRACKS[0], clips: [{ in: 'Sea', start: 0, length: 2500 }, { in: 'Sea', start: 2500, length: 100 }] }, TRACKS[1]] }]);
  const now = tracks(d.now); assert.equal((now.tracks[0] as { clips: { id: string }[] }).clips[0]!.id, (was.tracks[0] as { clips: { id: string }[] }).clips[0]!.id); assert.equal(now.tracks[1]!.id, was.tracks[1]!.id);
  const said = await d.edit([{ do: 'setTracks', graph: 'root', id: 'tl', inputs: ['Water', 'Wood'], tracks: [{ name: 'Films', kind: 'pictures', clips: [{ in: 'Water', start: 0, length: 5000 }] }, { ...now.tracks[1], name: 'Sun' }] }]);
  assert.ok(!said.includes('gone'), said);
  assert.deepEqual(d.now.root.wires.map(w => [...w.from, ...w.to].join(' ')).sort(), ['sea Film tl Water', 'tl Sun soft Input']);
  // Without tracks the two inputs are Film 1 and Film 2 again: the first one is still the first one.
  assert.match(await d.edit([{ do: 'setTracks', graph: 'root', id: 'tl', tracks: null }]), /gone with it: root: tl.Sun > soft.Input\./);
  assert.deepEqual(d.now.root.wires.map(w => [...w.from, ...w.to].join(' ')), ['sea Film tl Film 1']);
});
test('what is wrong is said with an example', async () => {
  const d = new Desk(empty()); await d.edit(make);
  const no = await d.noEdit([{ do: 'setTracks', graph: 'root', id: 'tl', tracks: [{ name: 'A', kind: 'pictures', clips: [{ in: 'Sea', start: 0, length: 3000 }, { in: 'Sea', start: 2000, length: 3000 }] }] }]);
  assert.match(no, /Edit 1 of 1 \(setTracks\).*lie over each other/); assert.match(no, /Example: \{"do":"setTracks"/);
  for (const bad of [{ tracks: 5 }, { tracks: [5] }, { tracks: [{ kind: 'x', name: 'A' }] }, { tracks: [{ kind: 'events', name: 'A', marks: 'x' }], inputs: [3] }, {}]) if (Object.keys(bad).length) assert.match(await d.noEdit([{ do: 'setTracks', graph: 'root', id: 'tl', ...bad }]), /cannot be used/);
  assert.match(await d.noEdit([{ do: 'setTracks', graph: 'root', id: 'sea', tracks: TRACKS }]), /has no setting "Tracks"/);
  assert.match(await d.noEdit([{ do: 'setTracks', graph: 'nowhere', id: 'tl', tracks: TRACKS }]), /no graph/);
});
test('a visit says what the stack holds', async () => {
  const d = new Desk(empty()); await d.edit([...make, { do: 'setOutput', id: 'wall', output: { kind: 'screen', name: 'Wall', width: 1920, height: 1080 } }, { do: 'addNode', graph: 'root', id: 'w', node: { use: 'artlux/screen@1', set: { Output: 'wall' } } }, { do: 'connect', graph: 'root', from: ['tl', 'Picture'], to: ['w', 'Picture'] }]);
  assert.match(await d.ok('simulate', { script: [{ wait: 1 }, { look: true }] }), /film "assets\/sea.mp4" at 1\.033 s/);
});
