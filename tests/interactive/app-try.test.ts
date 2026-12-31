// *Try* in the Library: each block that comes with the app can be tried, as the panel does it, and nothing goes wrong while it plays.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { BUILT } from '../../packages/ix-blocks/src/index.ts';
import { Player } from '../../packages/ix-blocks/test/player.ts';
import { tryBlock } from '../../packages/ix-canvas/src/try-block.ts';
import { libraryPins, readCsv } from '@artlux/ix-contracts';
import { checkProject } from '@artlux/ix-project';

for (const b of BUILT) test(`${b.card.name} can be tried`, () => {
  const t = tryBlock({ card: b.card, code: false, patches: { blocks: b.blocks, pucks: b.pucks } }, 'artlux', libraryPins); assert.ok(!('reason' in t), JSON.stringify(t));
  assert.deepEqual(checkProject(t.project, libraryPins).filter(x => x.level === 'error'), []); assert.ok(t.see !== 'values' || t.reads.length > 0 || t.press.length > 0, 'nothing to see');
  const p = new Player(t.project, { puck: t.see === 'puck' }).go(1500); assert.deepEqual([...p.said], []);
});
test('Try of a block with a table plays the example of the block', () => {
  const b = BUILT.find(b => b.card.id === 'quiz-from-table')!, t = tryBlock({ card: b.card, code: false, patches: { blocks: b.blocks, pucks: b.pucks } }, 'artlux', libraryPins); assert.ok(!('reason' in t));
  const file = 'assets/questions.csv', p = new Player(t.project, { tables: { [file]: readCsv(readFileSync(new URL('../../packages/ix-blocks/library/quiz-from-table/examples/questions.csv', import.meta.url)), file) } }).go(2000); assert.deepEqual([...p.said], []); assert.equal(p.of('logic', p.run('block:quiz-from-table')).State, 'Question');
  assert.ok(!Object.values(t.project.root.nodes).some(n => n.use === 'artlux/image-file@1'));
});
