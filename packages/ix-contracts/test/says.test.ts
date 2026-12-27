import { test } from 'node:test';
import assert from 'node:assert/strict';
import { libraryPins, LIBRARY, THREE_CODE, TIMELINE, writeTracks, type Value } from '@artlux/ix-contracts';
import { unheard } from '../src/says.ts';

const good = (where: string, s: string | undefined, longest: number) => {
  assert.ok(s, `${where} says nothing: write its sentence in src/says.ts`);
  assert.match(s, /^\S.*[.!?]$/, `${where}: "${s}" is no sentence`); assert.ok(s.length <= longest, `${where}: ${s.length} letters are too many`);
};
const pins = (use: string, set: Record<string, Value> = {}) => { const p = libraryPins(use, set)!; for (const [side, l] of Object.entries({ in: p.in, out: p.out, set: p.set ?? [] })) for (const x of l) good(`${use} ${side} ${x.name}`, x.about, 125); };
test('each node of the library, and each of its pins, says in a sentence what it does', () => {
  for (const [use, l] of Object.entries(LIBRARY)) { good(use, l.about, 260); pins(use); }
  assert.deepEqual(unheard(LIBRARY), [], 'a sentence without a pin');
});
test('so do the pins that settings make', () => {
  for (const use of ['radial-menu', 'button-ring', 'carousel']) pins(`artlux/${use}@1`, { Items: 'Tea\nCoffee\nWater' });
  for (const Kind of ['Number', 'Switch', 'Colour', 'Point', 'Text']) { pins('artlux/get-slice@1', { Kind }); pins('artlux/transition@1', { Kind }); }
  pins('artlux/get-slice@1', { Kind: 'Transform' });
  for (const Space of ['3D', '2D', 'Table']) pins(THREE_CODE, { Space });
  const Tracks = writeTracks({ inputs: ['Sea'], tracks: [{ id: 'a', name: 'Light', kind: 'value', min: 0, max: 1, keys: [] }, { id: 'b', name: 'Tint', kind: 'colour', keys: [] }, { id: 'c', name: 'Bell', kind: 'events', marks: [] }] as never });
  assert.ok(libraryPins(TIMELINE, { Tracks })!.out.some(p => p.name === 'Bell')); pins(TIMELINE, { Tracks });
});
test('a sentence changes nothing else: one word may mean two things on two nodes', () => {
  const of = (use: string, pin: string) => libraryPins(`artlux/${use}@1`, {})!.in.find(p => p.name === pin)!;
  assert.notEqual(of('box', 'Transform'), of('sphere', 'Transform')); assert.equal(of('box', 'Transform').about, of('sphere', 'Transform').about);
  assert.notEqual(of('transform-2d', 'Translate Y').about, of('transform-3d', 'Translate Y').about);
});
