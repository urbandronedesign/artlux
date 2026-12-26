// SamplePath and Path read one text: what stands at a Part is where the drawn line ends at that Part.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registry } from '@artlux/ix-graph';
import { flatten, part, svg } from '../../packages/ix-draw/src/two-d/shape.ts';

test('SamplePath stands on the tip of the line that Path draws', t => {
  let most = 0;
  for (const path of ['M0 0 L300 0 L300 200', 'M-750 250 C-450 -650 -150 -450 0 0 S500 650 750 -250', 'M100 0 A100 60 20 1 1 0 100', 'M0 0 Q200 300 400 0 T800 0 M0 500 L90 500', 'M0 0 H200 V200 H0 Z'])
    for (const u of [0.05, 0.2, 0.37, 0.5, 0.71, 0.9, 1]) {
      const p = ((registry as any)['artlux/sample-path@1']).update({ set: {} }, { 'SVG Path': path, Part: u, Loop: true, Closed: false, Transform: null }, undefined).out.Points, end = flatten(part(svg(path).outline, u).at(-1)!).slice(-2);
      most = Math.max(most, Math.hypot(p.x - end[0]!, p.y - end[1]!));
    }
  t.diagnostic(`the largest distance is ${most.toFixed(2)} units`); assert.ok(most < 2, `${most}`);
});
