// ModelParts: a finger and a wire have one word; what the page says late or of another part is not used.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LIBRARY, type NodeCtx, type Value } from '@artlux/ix-contracts';
import { chosenOf, MODEL_PARTS, PARTS_CODE, wordsOf } from '../src/parts.ts';

function node(select = '') {
  const def = PARTS_CODE[MODEL_PARTS]!, k = { select, m: null as any, out: {} as Record<string, any>, fired: [] as string[], n: 0,
    image(gave?: Record<string, Value>, clear = false) { const r = def.update({ run: 0, node: 'p', events: clear ? [{ pin: 'Clear', t: 0 }] : [], ...(gave && { gave }) } as unknown as NodeCtx, { Select: k.select, Enabled: true }, k.m); k.m = JSON.parse(JSON.stringify(r.memory)); k.out = r.out as Record<string, any>; k.fired = (r.fire ?? []).map(f => `${f.pin}${'data' in f ? ` ${f.data}` : ''}`); return k; },
    tap(part: string, which: number, x = 1) { return k.image({ Answer: [part, which, x, 2, 3, 50, 1, ++k.n] }); }, place(part: string, which: number, x: number) { return k.image({ Answer: [part, which, x, 2, 3, 50, 0, ++k.n] }); } };
  return k.image();
}
test('a tap selects a part, with its place in the same moment; beside it clears; the same part again says nothing', () => {
  const k = node(); assert.deepEqual([k.out.Part, k.out.Which, k.fired], ['', -1, []]);
  k.tap('Roof', 2); assert.deepEqual([k.out.Part, k.out.Which, k.out.X, k.out.Size, k.fired], ['Roof', 2, 1, 50, ['Selected Roof']]); assert.deepEqual(chosenOf(k.out), { '#part': 'Roof', '#which': 2 });
  assert.deepEqual(k.tap('Roof', 2).fired, []); assert.deepEqual(k.tap('Roof', 1).fired, ['Selected Roof']); assert.deepEqual(k.tap('', -1).fired, ['Cleared']); assert.equal(k.out.Part, ''); assert.deepEqual(k.tap('', -1).fired, []);
});
test('a wire selects: Selected waits for the place of that part, and a late word of the old one is not used', () => {
  const k = node(); k.tap('Roof', 0); k.select = 'Wheel'; assert.deepEqual([k.image().out.Part, k.out.Which, k.fired], ['Wheel', -1, []]);
  assert.deepEqual(k.place('Roof', 0, 77).fired, []); assert.notEqual(k.out.X, 77); assert.deepEqual([k.place('Wheel', -1, 9).fired, k.out.X], [['Selected Wheel'], 9]);
  // It moves: its place goes on, nothing new is selected.
  assert.deepEqual([k.place('Wheel', -1, 12).fired, k.out.X], [[], 12]);
  // The last word counts: a finger after the wire, and the wire only when it says something new.
  k.tap('Door', 0); assert.equal(k.image().out.Part, 'Door'); k.select = ''; assert.deepEqual([k.image().fired, k.out.Part], [['Cleared'], '']);
});
test('Clear; a part from the start; broken words of a page change nothing', () => {
  const k = node('Door'); assert.equal(k.out.Part, 'Door'); assert.deepEqual(k.place('Door', -1, 4).fired, ['Selected Door']); assert.deepEqual(k.image(undefined, true).fired, ['Cleared']); assert.equal(k.image().out.Part, '');
  for (const Answer of [[], ['Roof'], ['Roof', 0, 1, 2, 3, null, 1, 9], [3, 0, 0, 0, 0, 0, 1, 1], 'Roof'] as Value[]) assert.deepEqual([k.image({ Answer }).out.Part, k.fired], ['', []]);
  k.image({ Parts: ['A', 'B'] }); assert.deepEqual(k.image().out.Parts, ['A', 'B']);
});
test('the words of a part', () => {
  const all = 'Roof: It keeps the rain out: always.\r\n roof top : Another one\nBig Wheel:Turns'; assert.deepEqual(['Roof', 'Roof Top', 'big wheel', 'Wheel', ''].map(p => wordsOf(all, p)), ['It keeps the rain out: always.', 'Another one', 'Turns', '', '']); assert.equal(wordsOf(null, 'Roof'), '');
});
test('its rows: every output of the contract is there', () => { const k = node(); assert.deepEqual(LIBRARY[MODEL_PARTS]!.out.filter(p => p.kind !== 'event').map(p => p.name).filter(p => !(p in k.out)), []); });
