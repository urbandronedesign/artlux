// The facts of phones as they come from strangers: what may be kept of them, the check of a kept visit, and who is somebody.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isPhones, keptPhones, MAX_PHONES, PHONE, PHONE_BY_SETTINGS, PHONE_PINS, phoneSecrets, phonesUsed, withoutSecrets } from '../src/index.ts';
import type { PhoneFacts, PhoneState } from '../src/index.ts';

const KEY = 'aB3dE5gH7jK9', ADDRESS = `http://pc.local:8790/#${KEY}`;
const facts = (here: PhoneState[] = [], more: Partial<PhoneFacts> = {}): PhoneFacts => ({ running: true, address: ADDRESS, here, ...more });
const on = { key: '0/a', round: 0 };

test('neither the address nor its key stays in any word, however deep', () => {
  assert.deepEqual(phoneSecrets(ADDRESS), [ADDRESS, KEY]); assert.deepEqual(phoneSecrets(''), []);
  for (const a of [`http://pc.local:8790/${KEY}`, `http://pc.local:8790/?k=${KEY}`, `http://pc.local:8790/#${KEY}/`]) assert.ok(phoneSecrets(a).includes(KEY), a);
  const v = { a: ADDRESS, b: [1, { c: `scan ${KEY} now` }], d: 'hello', e: null };
  assert.deepEqual(withoutSecrets(v, phoneSecrets(ADDRESS)), { a: '', b: [1, { c: '' }], d: 'hello', e: null });
  const clean = { d: ['hello'] }; assert.equal(withoutSecrets(clean, phoneSecrets(ADDRESS)), clean, 'the same object where nothing is');
});
test('what a recorded visit keeps: numbers and what was pressed; no address, no field that is not named', () => {
  const f = facts([{ id: 1, ...on, choice: 1, slider: 7, pad: { x: -1, y: 0.5, down: true }, ip: 'x', name: ADDRESS } as PhoneState], { presses: [{ id: 1, which: 0, ...on, agent: 'x' } as never], wrong: `${ADDRESS} is taken` });
  const k = keptPhones(f);
  assert.deepEqual(k, { running: true, address: '', wrong: '', here: [{ id: 1, ...on, choice: 1, slider: 1, pad: { x: 0, y: 0.5, down: true } }], presses: [{ id: 1, which: 0, ...on }] });
  assert.equal(JSON.stringify(k).includes(KEY), false);
  assert.equal(isPhones(JSON.parse(JSON.stringify(k))), true);
});
test('strangers: what is no number, no place or no page is left out', () => {
  const bad = [{ id: 0 }, { id: -1 }, { id: 1.5 }, { id: NaN }, { id: '3' }, null, 7].map(p => p as unknown as PhoneState);
  assert.deepEqual(keptPhones(facts(bad)).here, []);
  assert.deepEqual(keptPhones(facts([{ id: 2, key: ADDRESS, round: 0, held: -1, choice: 0.5, slider: NaN, pad: { x: NaN, y: 0, down: true } }])).here, [{ id: 2 }]);
  assert.deepEqual(keptPhones(facts([], { presses: [{ id: 1, which: NaN, ...on }, { id: 1, which: 0, key: ADDRESS, round: 0 }] })).presses, []);
  assert.equal(keptPhones(facts(Array.from({ length: 3 * MAX_PHONES }, (_, i) => ({ id: i + 1 })))).here.length, MAX_PHONES);
});
test('a kept visit with an address, or anything that was not written so, is refused', () => {
  const good = keptPhones(facts([{ id: 1, ...on, choice: 0 }]));
  assert.equal(isPhones(good), true);
  for (const bad of [null, [], {}, { ...good, address: ADDRESS }, { ...good, running: 1 }, { ...good, quiet: false }, { ...good, wrong: 1 }, { ...good, here: {} }, { ...good, here: [{ id: 0 }] }, { ...good, here: [{ id: 1, slider: 2 }] },
    { ...good, here: [{ id: 1, name: 'x' }] }, { ...good, presses: [{ id: 1 }] }, { ...good, here: Array.from({ length: MAX_PHONES + 1 }, (_, i) => ({ id: i + 1 })) }]) assert.equal(isPhones(bad), false, JSON.stringify(bad)?.slice(0, 80));
});
test('somebody: a press, a changed choice, a finger that comes down, a slider or a point that moves; not being here, holding or a tremble', () => {
  let marks = {};
  const used = (f: PhoneFacts) => { const r = phonesUsed(f, marks); marks = r.marks; return r.used; };
  assert.equal(used(facts([{ id: 1 }, { id: 2, held: 0 }])), false, 'here, and holding');
  assert.equal(used(facts([], { presses: [{ id: 2, which: 0, ...on }] })), true);
  assert.equal(used(facts([{ id: 1, choice: 0 }])), true); assert.equal(used(facts([{ id: 1, choice: 0 }])), false); assert.equal(used(facts([{ id: 1, choice: 1 }])), true);
  assert.equal(used(facts([{ id: 1 }])), false); assert.equal(used(facts([{ id: 1, choice: 1 }])), false, 'silent, and back with the same');
  assert.equal(used(facts([{ id: 3, slider: 0.5 }])), true); assert.equal(used(facts([{ id: 3, slider: 0.51 }])), false); assert.equal(used(facts([{ id: 3, slider: 0.53 }])), true, 'slowly is also a movement');
  const pad = (x: number, down: boolean) => facts([{ id: 4, pad: { x, y: 0.5, down } }]);
  assert.equal(used(pad(0.5, true)), true); assert.equal(used(pad(0.5, true)), false, 'it rests'); assert.equal(used(pad(0.5, false)), false); assert.equal(used(pad(0.5, true)), true, 'a finger comes down again'); assert.equal(used(pad(0.8, false)), true);
  assert.equal(used(facts([{ id: 9, slider: NaN, choice: -1 }], { presses: [{ id: 0, which: 0, ...on }] })), false, 'junk');
  assert.equal(phonesUsed({ ...facts([{ id: 1, choice: 2 }]), running: false }, marks).used, false); assert.equal(phonesUsed(undefined, marks).used, false);
});
test('only a Pad has points and a width', () => {
  const pins = (Page: string) => PHONE_BY_SETTINGS[PHONE]!({ Page });
  assert.deepEqual(pins('Pad'), PHONE_PINS[PHONE]); assert.equal(pins('Buttons').out.some(p => p.name === 'Points'), false); assert.deepEqual(pins('Choices').set!.map(p => p.name), ['Page']);
});
