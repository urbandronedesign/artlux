import assert from 'node:assert/strict';
import { test } from 'node:test';
import { groupPins, groupsOf, joinPins, partPins, type Pin, type PinSpec } from '../src/index.ts';

const pin = (name: string, group?: string, kind: PinSpec['kind'] = 'number'): PinSpec => ({ name, kind, ...(group !== undefined && { group }) });
const same = (into: PinSpec, from: string) => into.kind === from;

test('a group comes from the pin of a part to its node, but not on the edge of a frame', () => {
  assert.equal(partPins('block:a', 'in', [{ name: 'X', kind: 'number', group: 'Camera' }])[0]!.group, 'Camera');
  assert.ok(!('group' in partPins('block:a', 'in', [{ name: 'X', kind: 'number', group: 'Camera', edge: 'split' }])[0]!));
  assert.ok(!('group' in partPins('block:a', 'in', [{ name: 'X', kind: 'number' }])[0]!));
});
test('groups stand where their first pin does, their pins in order', () => {
  assert.deepEqual(groupsOf([pin('a'), pin('b', 'G'), pin('c', 'H'), pin('d', 'G')]).map(g => [g.name, g.pins.map(p => p.name)]), [['G', ['b', 'd']], ['H', ['c']]]);
});
test('two groups join by name and kind, never by order', () => {
  assert.deepEqual(joinPins([pin('X', 'Camera'), pin('Y', 'Camera'), pin('On', 'Camera', 'switch'), pin('Turn', 'Camera')], [pin('Y', 'Camera'), pin('Camera X', 'Camera'), pin('On', 'Camera'), pin('Zoom', 'Camera')], same),
    { pairs: [['X', 'Camera X'], ['Y', 'Y']], outs: ['On', 'Turn'], ins: ['On', 'Zoom'] });
});
test('of two that fit, the one in the group of the same name; the very same name before one that is only alike', () => {
  assert.deepEqual(joinPins([pin('X', 'B')], [pin('x'), pin('B X', 'B')], same).pairs, [['X', 'B X']]);
  assert.deepEqual(joinPins([pin('x'), pin('X')], [pin('X')], same), { pairs: [['X', 'X']], outs: ['x'], ins: [] });
});
test('a new patch: three from one node, or two from one group', () => {
  const p = (name: string): Pin => ({ name, kind: 'number' }), from: Record<string, { node: string; name: string; group?: string }> = { a: { node: 'n', name: 'Hands' }, b: { node: 'm', name: 'Sky' }, c: { node: 'n', name: 'Hands' }, d: { node: 'n', name: 'Hands' }, e: { node: 'm', name: 'Sky' }, f: { node: 'm', name: 'Sky', group: 'Hands' }, g: { node: 'm', name: 'Sky', group: 'Hands' } };
  assert.deepEqual(groupPins([...'abcdefg'].map(p), x => from[x.name]!).map(x => [x.name, x.group]), [['a', 'Hands'], ['b', undefined], ['c', 'Hands'], ['d', 'Hands'], ['e', undefined], ['f', 'Hands 2'], ['g', 'Hands 2']]);
  const kept: Pin[] = [{ name: 'a', kind: 'number', group: 'Mine' }]; assert.equal(groupPins(kept, () => from.a!)[0], kept[0]);
});
