// Two people on one thing: each keeps what they changed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { libraryPins } from '@artlux/ix-contracts';
import type { Channel, Edit, Output, Project } from '@artlux/ix-contracts';
import { autumn } from '@artlux/ix-contracts/fixtures';
import { applyEdits } from '@artlux/ix-project';
import { merged, rebased, same } from '../src/merge.ts';

const ok = (p: Project, ...edits: Edit[]): Project => { const r = applyEdits(p, edits, libraryPins); assert.ok(r.ok, r.ok ? '' : r.reason); return r.project; };
const at = { graph: 'root', node: 'logic', inside: [] }, logic = (p: Project) => p.root.nodes.logic!.machine!;
/** `mine` was made from `p`, and arrives after `theirs`. */
const both = (p: Project, theirs: Edit[], mine: Edit) => { const now = ok(p, ...theirs); return ok(now, ...rebased(p, [mine], now)); };

test('an output: my width, their name; and back again', () => {
  const p = autumn(), wall = p.room.outputs.wall!, wide = { ...wall, width: 2000 } as Output;
  assert.deepEqual(both(p, [{ do: 'setOutput', id: 'wall', output: { ...wall, name: 'Back' } }], { do: 'setOutput', id: 'wall', output: wide }).room.outputs.wall, { ...wide, name: 'Back' });
  assert.deepEqual(both(p, [{ do: 'setOutput', id: 'wall', output: { ...wall, width: 1 } as Output }], { do: 'setOutput', id: 'wall', output: wide }).room.outputs.wall, wide, 'the same field: the last one');
  assert.equal(rebased(p, [], p).length, 0);
});
test('what was removed meanwhile does not come back', () => {
  const p = autumn(), { wall, ...others } = p.room.outputs, now = { ...p, room: { ...p.room, outputs: others } };
  assert.deepEqual(rebased(p, [{ do: 'setOutput', id: 'wall', output: { ...wall!, name: 'X' } }], now), []);
  assert.equal(rebased(p, [{ do: 'setOutput', id: 'new', output: wall! }], now).length, 1, 'a new one is new');
});
test('a channel: a limit that I took away, a unit that they gave', () => {
  const p = autumn(), id = Object.keys(p.channels).find(c => p.channels[c]!.max !== undefined)!, c = p.channels[id]!, { max: _, ...open } = c;
  const r = both(p, [{ do: 'setChannel', id, channel: { ...c, unit: 'xx' } }], { do: 'setChannel', id, channel: open as Channel }).channels[id]!;
  assert.equal(r.unit, 'xx'); assert.ok(!('max' in r));
});
test('the lines of a state: mine is changed, theirs is added, a removed one stays away', () => {
  const p0 = autumn(), [c, d] = Object.keys(p0.channels).filter(k => p0.channels[k]!.kind === 'number') as [string, string], line = (channel: string, to: number) => ({ channel, to });
  const p = ok(p0, { do: 'changeState', machine: at, id: 'rest', change: { sets: [line(c, 1), line(d, 2)] } }), sets = (theirs: ReturnType<typeof line>[], mine: ReturnType<typeof line>[]) => logic(both(p, [{ do: 'changeState', machine: at, id: 'rest', change: { sets: theirs } }], { do: 'changeState', machine: at, id: 'rest', change: { sets: mine } })).states.rest!.sets;
  assert.deepEqual(sets([line(c, 1), line(d, 2), line(c, 3)], [line(c, 9), line(d, 2)]), [line(c, 9), line(d, 2), line(c, 3)]);
  assert.deepEqual(sets([line(d, 2)], [line(c, 9), line(d, 2)]), [line(d, 2)]);
  assert.deepEqual(sets([line(c, 1), line(d, 7)], [line(d, 2)]), [line(d, 7)], 'I removed the first one');
  assert.deepEqual(sets([line(c, 5), line(d, 2)], [line(c, 1), line(d, 2), line(c, 8)]), [line(c, 5), line(d, 2), line(c, 8)]);
});
test('an arrow has one reason, never a mix of two', () => {
  const p = ok(autumn(), { do: 'changeArrow', machine: at, id: 'a1', change: { when: { after: 1000 } } }), when = (theirs: object, mine: object) => logic(both(p, [{ do: 'changeArrow', machine: at, id: 'a1', change: theirs } as Edit], { do: 'changeArrow', machine: at, id: 'a1', change: mine } as Edit)).arrows.find(a => a.id === 'a1')!;
  assert.deepEqual(when({ when: { word: 'go' } }, { when: { after: 5000 } }).when, { word: 'go' });
  assert.deepEqual(when({ when: { after: 7 } }, { when: { word: 'go' } }).when, { word: 'go' });
  const a = when({ fade: 300 }, { when: { after: 5000 } }); assert.deepEqual([a.when, a.fade], [{ after: 5000 }, 300]);
});
test('same, and merged, of plain values', () => {
  assert.ok(same({ a: 1, b: undefined }, { a: 1 })); assert.ok(same(null, undefined)); assert.ok(!same([1], [1, 2])); assert.ok(!same({ a: 1 }, { a: 1, b: 2 })); assert.ok(!same(0, null));
  assert.deepEqual(merged({ x: 1, y: 1 }, { x: 2, y: 1 }, { x: 1, y: 5 }), { x: 2, y: 5 }); assert.equal(merged(1, 2, 3), 2); assert.equal(merged(1, 1, 3), 3);
});
