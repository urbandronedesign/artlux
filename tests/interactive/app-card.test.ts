import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cardShare, largestOf, sharedOf, shareOf } from '../../src/interactive/main/card.ts';

test('the limit follows the card, or the memory of the computer', async () => {
  const said = 'HKEY\\0001\r\n    HardwareInformation.qwMemorySize    REG_QWORD    0x80000000\r\n\r\nHKEY\\0002\r\n    HardwareInformation.qwMemorySize    REG_QWORD    0x180000000\r\n\r\nFin de la recherche : 2';
  assert.equal(largestOf(said), 0x180000000); assert.equal(largestOf(''), null); assert.equal(largestOf('qwMemorySize REG_QWORD 0x0'), null);
  assert.equal(shareOf(24e9), 2e9); assert.equal(shareOf(4e9), 1e9); assert.equal(shareOf(128e6), 250e6);
  assert.equal(sharedOf(8e9), 1e9); assert.equal(sharedOf(64e9), 2e9); assert.equal(sharedOf(1e9), 250e6);
  const here = await cardShare(); assert.ok(here >= 250e6 && here <= 2e9);
});
