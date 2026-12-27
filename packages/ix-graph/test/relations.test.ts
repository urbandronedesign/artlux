// Relations: a table of who does what to whom, asked for one of them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Value } from '@artlux/ix-contracts';
import { MAX_RELATIONS } from '../src/relations.ts';
import { n, play, project, visit } from './help.ts';

const HARBOUR = `who | action | whom | class | when
--- | --- | --- | --- | ---
# the harbour
Pilot | guides / is guided by | Ferry | proven | day, fog
Pilot | guides / is guided by | Tanker | proven | night
Pilot | guides / is guided by | Yacht
Crane | loads / is loaded by | Tanker | not sure
Gull |
Tug | pulls / is pulled by | Tanker | proven | night`;
type In = Record<string, Value>;
/** A list arrives by a wire, as in a patch. */
const asks = (i: In, set: In = {}) => {
  const lists = Object.entries(i).filter(([, v]) => Array.isArray(v)), plain = Object.entries({ Table: HARBOUR, ...i }).filter(([, v]) => !Array.isArray(v));
  const r = play(project({ a: n('relations', { in: Object.fromEntries(plain.map(([k, value]) => [k, { value }])), set }), ...Object.fromEntries(lists.map(([, v], k) => [`l${k}`, n('io-box', { set: { Kind: 'List', List: (v as string[]).join(', ') } })])) }, lists.map(([k], j) => `l${j}.Output > a.${k}`).join('; ')), visit(), [16]);
  return { ...r.last.values['0/a']!, says: r.problems.map(p => p.text) } as Record<string, any>;
};

test('the partners of one, in the order of the table, with the way, the class and the two names of an action', () => {
  const p = asks({ Who: ' pilot ' });
  assert.deepEqual([p.Partners, p.Way, p.From, p.To, p.Class, p.Count, p.Actions, p.says], [['Ferry', 'Tanker', 'Yacht'], [1, 1, 1], ['Pilot', 'Pilot', 'Pilot'], ['Ferry', 'Tanker', 'Yacht'], ['proven', 'proven', ''], 3, ['guides'], []]);
  const t = asks({ Who: 'Tanker' });
  assert.deepEqual([t.Partners, t.Way, t.From, t.To, t.Does, t.Actions], [['Pilot', 'Crane', 'Tug'], [-1, -1, -1], ['Pilot', 'Crane', 'Tug'], ['Tanker', 'Tanker', 'Tanker'], ['is guided by', 'is loaded by', 'is pulled by'], ['is guided by', 'is loaded by', 'is pulled by']]);
  assert.deepEqual(asks({ Who: 'Tanker', Action: 'Is  loaded by' }).Partners, ['Crane']);
  assert.deepEqual(asks({ Who: 'Tanker', Action: 'Is loaded by' }).Actions, t.Actions, 'Action chooses partners, never what is possible');
  assert.deepEqual(asks({ Who: 'Tanker' }, { Side: 'Who does it' }).Partners, []);
  assert.deepEqual(asks({ Who: 'Gull' }).Actions, []); assert.deepEqual(asks({}).Partners, []);
  assert.deepEqual(asks({}).Things, ['Pilot', 'Ferry', 'Tanker', 'Yacht', 'Crane', 'Gull', 'Tug']);
});
test('When: nothing asked counts all, an empty list is nothing; the order stays, and with Keep the place the places too', () => {
  assert.deepEqual(asks({ Who: 'Pilot', When: 'night' }).Partners, ['Tanker', 'Yacht']); assert.deepEqual(asks({ Who: 'Pilot', When: ['Fog', 'summer'] }).Partners, ['Ferry', 'Yacht']);
  assert.deepEqual(asks({ Who: 'Pilot', When: [] }).Partners, ['Yacht']); assert.deepEqual(asks({ Who: 'Tug', When: 'day' }).Actions, []);
  const k = (When: Value) => asks({ Who: 'Pilot', When }, { 'Not Now': 'Keep the place' });
  assert.deepEqual([k('day').Partners, k('day').Now, k('day').Count], [['Ferry', 'Tanker', 'Yacht'], [1, 0, 1], 2]); assert.deepEqual([k('night').Partners, k('night').Now], [['Ferry', 'Tanker', 'Yacht'], [0, 1, 1]]);
});
test('There: who is not in the picture is no partner, and one that is not there has none', () => {
  const p = asks({ Who: 'Pilot', There: ['yacht', 'Pilot', 'Gull'] }); assert.deepEqual([p.Partners, p.Things], [['Yacht'], ['Pilot', 'Yacht', 'Gull']]);
  assert.deepEqual([asks({ Who: 'Pilot', There: ['Yacht'] }).Actions, asks({ Who: 'Pilot', There: [] }).Things], [[], []]);
  assert.deepEqual([asks({ Only: ['gull', 'Pilot'] }).Things, asks({ Only: 'Yacht, Pilot', There: ['Pilot'] }).Things, asks({ Only: [] }).Things, asks({ Only: '' }).Things.length], [['Gull', 'Pilot'], ['Pilot'], [], asks({}).Things.length], 'a ring of a few, in the order of the author');
  assert.match(asks({ Only: 'Pilott' }).says[0]!, /Only "pilott" is not/); assert.deepEqual(asks({ Who: 'Pilot', Only: 'Gull' }).Partners, asks({ Who: 'Pilot' }).Partners, 'only the ring');
});
test('what cannot be read is said with its line, and the rest goes on', () => {
  const p = asks({ Who: 'A', Table: 'A | sees | B\nA sees C\n\nA | sees\nA | x/y/z | B\nA | hears | D | | day | what' });
  assert.deepEqual(p.Partners, ['B']); assert.equal(p.says.length, 1);
  for (const w of ['line 2 has no |', 'line 4 has no whom', 'line 5 has an action', '1 more']) assert.ok(p.says[0].includes(w), `${w}: ${p.says[0]}`);
  const u = asks({ Who: 'Whale', Action: 'eats', There: ['Rock'] }).says[0]; for (const w of ['Who "whale"', 'Action "eats"', 'There "rock"']) assert.ok(u.includes(w), u);
});
test('from a sheet: tabs and semicolons; the same relation twice is one; to oneself is one', () => {
  assert.deepEqual(asks({ Who: 'A', Table: 'A\tsees\tB\nA;sees;C;;night\nA;sees;C;;day\nA|sees|A' }).Partners, ['B', 'C', 'A']);
  assert.deepEqual(asks({ Who: 'A', When: 'day', Table: 'A;sees;C;first;night\nA;sees;C;second;day' }).Class, ['second']);
});
test('a long table is read once, and its end is said', () => {
  const Table = Array.from({ length: MAX_RELATIONS + 5 }, (_, k) => `A | sees | B${k}`).join('\n'), p = asks({ Who: 'A', Table });
  assert.equal(p.Count, MAX_RELATIONS); assert.ok(p.says[0].includes(`line ${MAX_RELATIONS + 1} and all after`), p.says[0]);
});
test('Later: what one can do at another time only; a partner that is away makes nothing possible', () => {
  const at = (Who: string, i: In = {}) => { const r = asks({ Who, When: 'day', ...i }, { 'Not Now': 'Keep the place' }); return [r.Actions, r.Later]; };
  assert.deepEqual(at('Tug'), [[], ['pulls']]); assert.deepEqual(at('Pilot'), [['guides'], []], 'one that is possible now is not for later'); assert.deepEqual(at('Tanker'), [['is loaded by'], ['is guided by', 'is pulled by']]);
  assert.deepEqual(at('Tug', { There: ['Tug'] }), [[], []]); assert.deepEqual(at('Tug', { There: ['Tanker'] }), [[], []]); assert.deepEqual(at('Tug', { When: '' }), [['pulls'], []]);
  assert.deepEqual(asks({ Who: 'Pilot', When: 'day' }, { 'Not Now': 'Keep the place' })['Only When'], ['day, fog', 'night', '']);
});
