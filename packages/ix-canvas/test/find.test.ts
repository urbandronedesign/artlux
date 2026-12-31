// The words that people typed and did not find (node-gaps.md): each brings the right node among the first three, or says that there is none.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { answer, LIBRARY } from '@artlux/ix-contracts';
import { autumn } from '@artlux/ix-contracts/fixtures';
import { untaught } from '@artlux/ix-contracts/words';
import { NOT_THERE, WANTED, WANTED_IN_FRENCH } from '@artlux/ix-contracts/wanted';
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
test('hands on a wall find People, also in French', () => {
  for (const w of ['hand wall', 'main', 'mains', 'mur']) assert.ok(find(w).slice(0, 8).includes('People'), `${w}: ${find(w).slice(0, 8).join(', ')}`);
});
test('each word that is taught belongs to something that is there', () => assert.deepEqual(untaught(LIBRARY), []));
test('the same in French, also while one still types; a block with a French name comes first', () => {
  assert.deepEqual(WANTED_IN_FRENCH.filter(([w, names]) => !find(w).slice(0, 3).some(n => names.includes(n))).map(([w, names]) => `${w}: wants ${names[0]}, gets ${find(w).slice(0, 3).join(', ') || 'nothing'}`), []);
  assert.ok(find('monta').slice(0, 6).some(n => n === 'Land' || n === 'World'), find('monta').join(', '));
  const p = autumn(), id = Object.keys(p.blocks)[0]!; p.blocks[id]!.name = 'La mer'; const l = findNodes(p, 'root', LIBRARY, 'mer').map(f => f.name); assert.equal(l[0], 'La mer'); assert.ok(l.slice(0, 3).includes('Sea'), l.join(', '));
  // Half an English word keeps what it is on the way to.
  assert.ok(find('form').slice(0, 3).some(n => /^Format/.test(n)), find('form').slice(0, 6).join(', ')); assert.ok(find('house').slice(0, 3).includes('WorldPoint'), find('house').slice(0, 3).join(', '));
});
/** What a room with a sensor means by these words, in French and in English, and by the names of the two blocks that left the Library. */
const FIRST_FOR = { sol: 'TrackingPicture', mur: 'Hands', mains: 'Hands', zone: 'TriggerZone', visiteur: 'People', 'traînée': 'TrackingPicture', suivi: 'TrackingPicture', floor: 'TrackingPicture', wall: 'Hands', hands: 'Hands', visitor: 'People', trail: 'TrackingPicture', tracking: 'TrackingPicture', 'steps on the floor': 'TrackingPicture', 'somebody at the door': 'TriggerZone' };
test('the words of a room bring the right node first', () => assert.deepEqual(Object.entries(FIRST_FOR).filter(([w, name]) => find(w)[0] !== name).map(([w, name]) => `${w}: wants ${name}, gets ${find(w)[0]}`), []));
