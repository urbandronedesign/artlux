import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Project } from '@artlux/ix-contracts';
import { modelFile, withLines } from '../src/names.ts';

test('which model, through the wires of things, and a line for each name that has none', () => {
  const n = (use: string, set = {}) => ({ use, at: [0, 0] as [number, number], set }), p = { root: { nodes: { file: n('artlux/model-file@1', { File: 'assets/mill.glb' }), group: n('artlux/group-3d@1'), parts: n('artlux/model-parts@1'), alone: n('artlux/model-parts@1') }, wires: [{ from: ['file', 'Entity'], to: ['group', 'Entities'] }, { from: ['group', 'Entity'], to: ['parts', 'Entities'] }] }, blocks: {}, pucks: {} } as unknown as Project;
  assert.equal(modelFile(p, 'root', 'file'), 'assets/mill.glb'); assert.equal(modelFile(p, 'root', 'parts'), 'assets/mill.glb'); assert.equal(modelFile(p, 'root', 'alone'), '');
  assert.equal(withLines('', ['Roof', 'Door']), 'Roof: \nDoor: '); assert.equal(withLines('roof: Red\n', ['Roof', 'Door']), 'roof: Red\nDoor: '); assert.equal(withLines('Roof: a\nDoor: b', ['Roof', 'Door']), 'Roof: a\nDoor: b');
});
