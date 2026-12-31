// The same words as in the node browser (ix-canvas/test/find.test.ts), asked by the assistant: the right node, or an honest answer.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { answer } from '@artlux/ix-contracts';
import { autumn } from '@artlux/ix-contracts/fixtures';
import { NOT_THERE, WANTED, WANTED_IN_FRENCH } from '@artlux/ix-contracts/wanted';
import { search } from '../src/library.ts';

const names = (text: string) => [...text.matchAll(/^(?:artlux\/[\w-]+@1|automata|channel|foreach|repeat|block:<id>|puck:<id>) {2}(.+?) \[/gm)].map(m => m[1]!);
test('each word brings its node among the first three', () => assert.deepEqual(WANTED.filter(([w, l]) => !names(search(autumn(), w, 3)).some(n => l.includes(n))).map(([w, l]) => `${w}: wants ${l[0]}, gets ${names(search(autumn(), w, 3)).join(', ') || 'nothing'}`), []));
test('for what nobody has built there is an answer, and no node in its place. It comes first, before what is only near. A ready block or a recipe may be the answer too', () => {
  for (const w of NOT_THERE.filter(w => w !== 'graph' /* What a patch is called here. */)) { const t = search(autumn(), w, 3); if (t.startsWith(answer(w)!)) continue; assert.deepEqual(names(t), [], `${w}: ${t.slice(0, 200)}`); if (!/^(building block|recipe) /m.test(t)) assert.match(t, /^Nothing fits/, w); }
});
test('the same in French, and it is said how it was read; English is searched as it stands', () => {
  assert.deepEqual(WANTED_IN_FRENCH.filter(([w, l]) => !names(search(autumn(), w, 4)).some(n => l.includes(n))).map(([w, l]) => `${w}: wants ${l[0]}, gets ${names(search(autumn(), w, 4)).join(', ') || 'nothing'}`), []);
  assert.match(search(autumn(), 'banc de poissons', 3), /^Read in English as "shoal of fish"\./); assert.doesNotMatch(search(autumn(), 'shoal of fish', 3), /Read in English/);
  const p = autumn(), id = Object.keys(p.blocks)[0]!; p.blocks[id]!.name = 'La mer'; assert.match(search(p, 'la mer', 4), new RegExp(`block:${id}`));
});
/** What a room with a sensor means by these words, in French and in English, and by the names of the two blocks that left the Library. */
const FIRST_FOR = { sol: 'TrackingPicture', mur: 'Hands', mains: 'Hands', zone: 'TriggerZone', visiteur: 'People', 'traînée': 'TrackingPicture', suivi: 'TrackingPicture', floor: 'TrackingPicture', wall: 'Hands', hands: 'Hands', visitor: 'People', trail: 'TrackingPicture', tracking: 'TrackingPicture', 'steps on the floor': 'TrackingPicture', 'somebody at the door': 'TriggerZone' };
test('the words of a room bring the right node first', () => assert.deepEqual(Object.entries(FIRST_FOR).filter(([w, name]) => names(search(autumn(), w, 3))[0] !== name).map(([w, name]) => `${w}: wants ${name}, gets ${names(search(autumn(), w, 3))[0]}`), []));
