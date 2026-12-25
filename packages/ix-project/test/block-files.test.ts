import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { LibraryBlock } from '@artlux/ix-contracts';
import { openLibrary, saveBlock } from '../src/index.ts';

const block = (id: string, version: number): LibraryBlock => ({ card: { format: 1, id, name: id, version, sheet: {}, main: { as: 'block', id: 'm' } }, patches: { blocks: { m: { format: 1, id: 'm', name: 'm', inputs: [], outputs: [], graph: { nodes: { in: { use: 'in', at: [0, 0] }, out: { use: 'out', at: [400, 0] } }, wires: [] } } }, pucks: {} }, code: false });
const open = (...l: [folder: string, id: string, version: number][]) => openLibrary({ id: 'l', name: 'L', broken: [], blocks: l.map(([folder, id, v]) => ({ folder, files: saveBlock(block(id, v)) })) }, { kind: 'mine', canWrite: true });

test('two folders with one block: the higher version, then the folder with its name; the other one is told', () => {
  for (const l of [[['a copy', 'quiz', 1], ['quiz', 'quiz', 2]], [['a copy', 'quiz', 3], ['quiz', 'quiz', 2]], [['a copy', 'quiz', 2], ['quiz', 'quiz', 2]], [['a copy', 'quiz', 2], ['Quiz', 'quiz', 2], ['zz', 'quiz', 1]]] as [string, string, number][][]) for (const order of [l, [...l].reverse()]) {
    const { view, folders } = open(...order), best = l[0]![2] === 3 ? l[0]! : l[1]!; assert.deepEqual([view.blocks.map(b => b.card.version), folders], [[best[2]], { quiz: best[0] }]);
    assert.deepEqual(view.broken.map(b => b.folder).sort(), l.filter(x => x !== best).map(x => x[0]).sort()); for (const b of view.broken) assert.match(b.why, new RegExp(`same id as the block in "${best[0]}"`));
  }
  assert.match(open(['a', 'quiz', 1], ['quiz', 'quiz', 2]).view.broken[0]!.why, /newer \(version 2, here 1\)/);
});
test('a library that is read in part, or away, shows what is there; only one that is away cannot be written', () => {
  const disk = { id: 'l', name: 'L', broken: [], blocks: [{ folder: 'quiz', files: saveBlock(block('quiz', 1)) }] }, how = { kind: 'team', canWrite: true } as const;
  const part = openLibrary({ ...disk, reading: { done: 1, all: 9 } }, how).view; assert.deepEqual([part.reading, part.canWrite, part.blocks.length], [{ done: 1, all: 9 }, true, 1]);
  const away = openLibrary({ ...disk, away: 'gone' }, how).view; assert.deepEqual([away.away, away.canWrite, away.blocks.length], ['gone', false, 1]);
});
