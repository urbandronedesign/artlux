// The check says it when a TriggerZone lies where no part of the picture is.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { libraryPins } from '@artlux/ix-contracts';
import { checkProject } from '../src/index.ts';
import { project } from './help.ts';

const said = (values: Record<string, unknown>, set: Record<string, unknown> = {}) => {
  const p = structuredClone(project()) as any;
  p.root.nodes.z = { use: 'artlux/trigger-zone@1', at: [0, 0], set, in: Object.fromEntries(Object.entries(values).map(([k, value]) => [k, { value }])) };
  return checkProject(p, libraryPins).filter(x => x.node === 'z' && x.text.includes('outside of the picture')).map(x => x.level);
};
test('wholly outside of the picture is a warning; a part inside is not', () => {
  assert.deepEqual(said({}), []);
  assert.deepEqual(said({ At: { x: 0, y: 700 } }), ['warning']); assert.deepEqual(said({ At: { x: 0, y: 699 } }), []);
  assert.deepEqual(said({ At: { x: -1200, y: 0 } }), ['warning']); assert.deepEqual(said({ At: { x: -1000, y: 0 } }), []);
  // A circle does not reach a corner that a square reaches.
  assert.deepEqual(said({ At: { x: 1050, y: 650 } }), []); assert.deepEqual(said({ At: { x: 1050, y: 650 } }, { Shape: 'Circle' }), ['warning']);
});
