// The package works alone: run by Node as it is, without an app, a window or a build. What it calculates is tested in
// scripts/test-projector-optics.cjs and scripts/test-projection-plan.cjs (npm run verify:projectors).
import test from 'node:test';
import assert from 'node:assert/strict';
import { SHIPPED_PROJECTORS, bestRoom, reportRig, resolveProjector, widthAt, type PlacedProjector, type SceneItem } from '../src/index.ts';

test('the library is complete: every model has a maker, a chip and a lens, and its own id', () => {
  assert.ok(SHIPPED_PROJECTORS.length >= 52); assert.equal(new Set(SHIPPED_PROJECTORS.map((m) => m.id)).size, SHIPPED_PROJECTORS.length);
  for (const m of SHIPPED_PROJECTORS) assert.ok(m.maker && m.name && m.chip[0] > 0 && m.lenses.length, m.id);
});
test('one projector on one screen of any app: how large, how bright', () => {
  const model = SHIPPED_PROJECTORS.find((m) => m.name === 'DU7299Z')!, lens = model.lenses[0]!;
  const p: PlacedProjector = { id: 'p', name: 'P', modelId: model.id, lensId: lens.id, position: { x: 0, y: 2, z: 5 }, rotation: { x: 0, y: 0, z: 0 }, zoom: 0, shift: [0, 0], mount: 'table', throwDist: 5, visible: true };
  const screen: SceneItem = { id: 's', name: 'S', kind: 'plane', position: { x: 0, y: 2, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: 1 };
  assert.ok(resolveProjector([model], p)); const r = reportRig([screen], { projectors: [p], models: [model] });
  assert.ok(Math.abs(r.machines[0]!.picture[0] - widthAt(lens, 0, 5)) < 0.01); assert.equal(r.screens[0]!.covered, 1); assert.ok(r.screens[0]!.lux.min > 500);
});
test('a room is planned', () => {
  const r = bestRoom(SHIPPED_PROJECTORS, { width: 10, depth: 10, height: 4 }, 4.25)!;
  assert.deepEqual([r.total, r.faults], [14, []]); assert.ok(r.report.screens.every((s) => s.covered === 1));
});
