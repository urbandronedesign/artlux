// The items of a menu: the words that one reads for them, and which one the logic means.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { itemFor, itemWords, libraryPins } from '../src/index.ts';

const L = ['Fish', 'Wind', '3'];
test('other words, one for each item; where nothing stands, the item itself', () => {
  assert.deepEqual(itemWords(L, undefined), L); assert.deepEqual(itemWords(L, ' \n '), L); assert.deepEqual(itemWords(L, 'Poisson\nVent\nTrois\nQuatre'), ['Poisson', 'Vent', 'Trois']); assert.deepEqual(itemWords(L, 'Poisson\r\n\r\nTrois'), ['Poisson', 'Wind', 'Trois']); assert.deepEqual(itemWords(L, ['Poisson', 'Vent']), ['Poisson', 'Vent', '3']); assert.deepEqual(itemWords(L, { x: 1, y: 2 }), L);
});
test('which item is meant: its name, before its place', () => {
  for (const [v, is] of [['Wind', 'Wind'], ['wind ', 'Wind'], [2, 'Wind'], ['2', 'Wind'], ['3', '3'], [0, ''], ['', ''], ['Moon', ''], [9, ''], [-1, ''], [undefined, ''], [true, '']] as const) assert.equal(itemFor(L, v as never), is, String(v));
});
test('an item that has the name of a newer output keeps it, once', () => { const o = libraryPins('artlux/button-ring@1', { Items: 'Changed\nChosen Number\nC' })!.out.map(p => p.name); assert.deepEqual(o, ['Changed', 'Chosen Number', 'C', 'Chosen', 'Tapped', 'Later Chosen']); });
