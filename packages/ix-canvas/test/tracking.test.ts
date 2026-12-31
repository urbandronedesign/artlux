// The page Controls asks the list of the nodes that hear the sensor, not for People.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HEARS_SENSOR } from '@artlux/ix-contracts';
import type { Project } from '@artlux/ix-contracts';
import { firstControl, touchScreens } from '../src/touch.ts';

// Stands for a node that is to come: no People in the project.
const OTHER = 'artlux/hit-zone@1';
(HEARS_SENSOR as Set<string>).add(OTHER);

test('it opens on People, and Where of such a node is no screen', () => {
  const p = { root: { nodes: { who: { use: OTHER, at: [0, 0], set: { Where: 'wall' } } }, wires: [] }, blocks: {}, pucks: {}, room: { format: 1, outputs: { wall: { kind: 'screen', name: 'Wall', width: 1920, height: 1080 } } } } as unknown as Project;
  assert.equal(firstControl(p), 'people');
  assert.deepEqual(touchScreens(p), []);
});
