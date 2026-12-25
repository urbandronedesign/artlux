// A block goes from one project through a real folder into another one, and is brought up to date there: ix-project and ix-files together, as the app uses them.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { libraryPins } from '@artlux/ix-contracts';
import type { Edit, Project } from '@artlux/ix-contracts';
import { autumn } from '@artlux/ix-contracts/fixtures';
import { newLibrary, readLibrary, readOldBlock, writeBlock } from '@artlux/ix-files';
import { applyEdits, keepBlock, openBlock, openLibrary, putBack, saveBlock, statusOf, takeBlock, updateBlock } from '@artlux/ix-project';

const dir = mkdtempSync(join(tmpdir(), 'ix-blocks-'));
after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 5 }));
const go = (p: Project, edits: Edit[]): Project => { const r = applyEdits(p, edits, libraryPins); assert.ok(r.ok, JSON.stringify(r)); return r.project; };
const fine = <T extends object>(r: T | { reason: string }): T => { assert.ok(!('reason' in r), JSON.stringify(r)); return r as T; };
const open = async () => openLibrary(await readLibrary(dir), { kind: 'team', canWrite: true });

test('keep, take, keep again, update, put back', async () => {
  await newLibrary(dir, 'team', 'Team');
  let maker: Project = autumn();
  const one = fine(keepBlock(maker, 'quiz', { about: 'A question.', shelf: 'Play', library: 'team' }));
  assert.deepEqual(await writeBlock(dir, one.block.card.id, { files: saveBlock(one.block) }, null), { ok: true });
  maker = go(maker, [{ do: 'setOrigin', as: 'block', id: 'quiz', from: one.origin! }]);
  writeFileSync(join(dir, 'stray.txt'), 'x');
  const lib = await open(); assert.deepEqual(lib.view.broken, []); assert.deepEqual(saveBlock(lib.view.blocks[0]!), saveBlock(one.block)); assert.equal(statusOf(maker, 'quiz', lib.view), 'same');
  const t = fine(takeBlock(autumn(), lib.view.blocks[0]!, lib.view.id, { state: { graph: 'root', node: 'logic' }, at: [0, 400] })), user = go(autumn(), t.edits), id = t.use.slice(6); assert.equal(statusOf(user, id, lib.view), 'same');

  maker = go(maker, [{ do: 'setPins', as: 'block', id: 'quiz', inputs: [{ name: 'Time', kind: 'number', value: 20, min: 1, max: 60 }] }]); assert.equal(statusOf(maker, 'quiz', lib.view), 'changed');
  const two = fine(keepBlock(maker, 'quiz', { library: 'team', was: lib.view.blocks[0]!.card })); assert.deepEqual(await writeBlock(dir, lib.folders.quiz!, { files: saveBlock(two.block) }, 1), { ok: true });
  const now = (await open()).view; assert.equal(statusOf(user, id, now), 'update');
  const u = fine(updateBlock(user, id, now.blocks[0]!, 'team')), next = go(user, u.edits); assert.deepEqual(u.lost, []); assert.equal(statusOf(next, id, now), 'same'); assert.equal(next.blocks[id]!.inputs[0]!.value, 20);
  const old = openBlock((await readOldBlock(dir, 'quiz', 1))!.files); assert.ok(old.ok);
  const changed = go(user, [{ do: 'renameNode', graph: t.use, id: 'square', name: 'X' }]); assert.equal(statusOf(changed, id, now), 'changed and update');
  assert.equal(statusOf(go(changed, fine(putBack(changed, id, old.block, 'team')).edits), id, now), 'update');
});
