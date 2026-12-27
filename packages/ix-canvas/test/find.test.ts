// The words that people typed and did not find (node-gaps.md): each brings the right node among the first three, or says that there is none.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { answer, LIBRARY } from '@artlux/ix-contracts';
import { autumn } from '@artlux/ix-contracts/fixtures';
import { untaught } from '@artlux/ix-contracts/words';
import { NOT_THERE, WANTED } from '@artlux/ix-contracts/wanted';
import { findNodes, nothing } from '../src/search.ts';

const find = (text: string) => findNodes(autumn(), 'root', LIBRARY, text).map(f => f.name);
test('each word of the list brings its node among the first three', () => {
  const lost = WANTED.filter(([w, names]) => !find(w).slice(0, 3).some(n => names.includes(n))).map(([w, names]) => `${w}: wants ${names[0]}, gets ${find(w).slice(0, 3).join(', ') || 'nothing'}`);
  assert.deepEqual(lost, []);
});
test('what nobody has built is said, and no other node stands there instead', () => {
  for (const w of NOT_THERE) { assert.deepEqual(find(w), [], w); assert.match(nothing(w), /^[A-Z].{15,170}[.]$/, w); assert.ok(answer(w), w); }
  assert.match(nothing('xyzzy'), /plain word/);
});
test('a whole word comes before the beginning of a longer one, and small words count only alone', () => {
  assert.equal(find('rain')[0], 'ParticleSystem', 'before the rainbow'); assert.equal(find('and')[0], 'AND'); assert.equal(find('or')[0], 'OR'); assert.deepEqual(find('the film').slice(0, 2), find('film').slice(0, 2));
  assert.equal(find('dam')[0], 'Damper', 'while one is still writing'); assert.deepEqual(find('COLOUR'), find('color'));
});
test('each word that is taught belongs to something that is there', () => assert.deepEqual(untaught(LIBRARY), []));
