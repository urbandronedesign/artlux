// ArtLux Show must give the numbers of before the move to this package, bit by bit. numbers.ts says how to look closer.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { REFERENCE, differences, numbers, takesOfTheRepo, today } from './numbers.ts';

// An ARM processor may round Math.exp and Math.atan2 differently in the last bit; there `numbers.ts --old` compares both ages on the same machine.
test('Show makes the same numbers as before the shared package', { skip: process.arch !== 'x64' && 'the kept numbers are of an x64 processor' }, async () => {
  const kept = JSON.parse(fs.readFileSync(REFERENCE, 'utf8')), now = await numbers(await today(), takesOfTheRepo());
  assert.ok(Object.keys(now).length > 70);
  assert.deepEqual(differences(kept, now), []);
});
test('one number that differs in its last bit is found', async () => {
  const code = await today(), gate = /POS_GAIN = 0\.6;/; assert.match(code, gate);
  const a = await numbers(code, takesOfTheRepo(), false), b = await numbers(code.replace(gate, 'POS_GAIN = 0.6000000000000001;'), takesOfTheRepo(), false);
  assert.ok(differences(a, b).some(d => d.includes('| merged: people'))); assert.ok(!differences(a, b).some(d => d.includes('as at first')));
});
test('two trackers and two filters do not share anything', async () => {
  const t = await import('../src/index.ts'), one = t.newPeopleState(), two = t.newPeopleState(), snap = { surfaces: [{ surface: 'A', scaleX: 4, scaleY: 3, blobs: [{ slot: 0, id: 1, tx: 0, ty: 0, u: 0.5, v: 0.5, updatedAt: 0 }] }] };
  for (let i = 0; i < 4; i++) t.clusterAndTrack(one, snap, 0.8, i * 16);
  assert.equal(t.clusterAndTrack(one, snap, 0.8, 80).surfaces[0]!.blobs.length, 1); assert.equal(t.clusterAndTrack(two, snap, 0.8, 80).surfaces[0]!.blobs.length, 0);
  const f = t.newMotionState(), g = t.newMotionState(); t.configureMotion(f, { smoothing: 0 }); t.ingestMotion(f, [{ surface: 'A', blob: snap.surfaces[0]!.blobs[0]! }], 0);
  assert.equal(t.tickMotion(f, 1).length, 1); assert.equal(t.tickMotion(g, 1).length, 0); assert.equal(g.cfg.smoothing, 0.6);
});
