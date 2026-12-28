// Running of a live receiver when a piece is tried: each chosen sender runs, and a script may stop one and let it send again.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Edit, Project } from '@artlux/ix-contracts';
import { libraryPins } from '@artlux/ix-contracts';
import { applyEdits } from '@artlux/ix-project';
import { simulate } from '../src/simulate.ts';
import { empty } from './help.ts';

const put = (p: Project, l: Edit[]): Project => { const r = applyEdits(p, l, libraryPins); assert.ok(r.ok, r.ok ? '' : r.reason); return r.project; };
const piece = () => put(empty(), [
  { do: 'addNode', graph: 'root', id: 'cam', node: { use: 'artlux/ndi-receiver@1', set: { Source: 'PC (Cam)' }, at: [0, 0] } },
  { do: 'addNode', graph: 'root', id: 'gate', node: { use: 'artlux/switch@1', at: [300, 0] } },
  { do: 'connect', graph: 'root', from: ['cam', 'Running'], to: ['gate', 'Which'] }]);
const options = () => ({ maxMs: 20_000, now: () => performance.now() });

test('off and on stop and start a sender; a name that no receiver has is told which there are', async () => {
  const look = { look: true, values: ['root/cam'] };
  const r = String(await simulate(piece(), [look, { off: 'PC (Cam)' }, look, { on: 'PC (Cam)' }, look] as never, options()));
  assert.deepEqual([...r.matchAll(/Running["']?\s*[:=]?\s*(true|false|on|off|yes|no)/gi)].map(m => m[1]!.toLowerCase()).slice(0, 3).map(v => ['true', 'on', 'yes'].includes(v)), [true, false, true], r);
  await assert.rejects(async () => simulate(piece(), [{ off: 'other' }] as never, options()), /PC \(Cam\)/);
});
