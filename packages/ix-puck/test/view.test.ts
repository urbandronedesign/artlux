// How one looked at the designer is kept on the PC: an older one, or a damaged one, must not stop it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Project } from '@artlux/ix-contracts';
import { hasScene, pageNow, startDesign, trailOf, viewOf } from '../src/view.ts';

test('an older or damaged view opens: what is missing is as on the first day', () => {
  for (const v of [null, undefined, {}]) assert.deepEqual(viewOf(v), startDesign());
  assert.deepEqual(viewOf({ part: 'menu', page: 'Light', zoom: 3, try: false }), { ...startDesign(), part: 'menu', page: 'Light', zoom: 3 });
  assert.deepEqual(viewOf({ locked: 'x', stand: { at: 3 }, zoom: NaN } as never), startDesign()); assert.deepEqual(viewOf({ stand: { at: { x: 1, y: 2 } } } as never).stand, { at: { x: 1, y: 2 }, other: null });
});
test('the page that was asked for has gone: its new name, or the one before it', () => {
  const none = { part: null, state: null, before: [] }, a = trailOf(none, 'menu', 'Menu', 's1'), b = trailOf(a, 'menu', 'Films', 's2');
  assert.deepEqual(b.before, ['Films', 'Menu']); assert.equal(trailOf(b, 'menu', 'Films', 's2'), b, 'nothing new');
  assert.equal(pageNow('Films', ['Films', 'Menu'], {}, b), 'Films'); assert.equal(pageNow('Films', ['Menu', 'Cinema'], { s1: { name: 'Menu' }, s2: { name: 'Cinema' } }, b), 'Cinema');
  assert.equal(pageNow('Films', ['A', 'Menu'], { s1: { name: 'Menu' } }, b), 'Menu'); assert.equal(pageNow('Films', ['A'], {}, b), 'A'); assert.deepEqual(trailOf(b, 'other', 'A', null).before, ['A']);
});
test('the table opens whole when a picture lies under the pucks: what they do happens there', () => {
  const p = (wires: unknown[]) => ({ root: { nodes: { t: { use: 'artlux/table@1' }, r: { use: 'artlux/renderer-2d@1' } }, wires } }) as unknown as Project;
  assert.equal(hasScene(p([])), false); assert.equal(hasScene(p([{ from: ['x', 'Puck UI'], to: ['t', 'Puck UI'] }])), false);
  assert.equal(hasScene(p([{ from: ['r', 'Picture'], to: ['t', 'Background'] }])), true); assert.equal(hasScene(p([{ from: ['c', 'Colour'], to: ['r', 'Background'] }])), false, 'the colour of another node');
});
