// Made-up phones in a tried visit and in the rehearsal: they join, leave, tap and vote as real ones will. The node Phone is not offered yet, so these tests give the registry that has it.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FORMAT, PHONE } from '@artlux/ix-contracts';
import type { GraphNode, Project, Value } from '@artlux/ix-contracts';
import { PHONE_NODE, registry as library } from '@artlux/ix-graph';
import { people } from '../src/people.ts';
import { PHONE_ADDRESS, PHONE_VERBS } from '../src/phones.ts';
import { rehearse } from '../src/rehearse.ts';
import { simulate } from '../src/simulate.ts';
import type { Move } from '../src/simulate.ts';
import { INSTRUCTIONS } from '../src/tools.ts';
import { SKILLS } from '../src/skills.ts';
import { Desk, empty } from './help.ts';

const registry = { ...library, [PHONE]: PHONE_NODE };
const node = (Page: string, words: string[] = ['Yes', 'No'], more: GraphNode['in'] = {}): GraphNode => ({ use: PHONE, set: { Page }, in: { Words: { value: words as Value }, ...more }, at: [0, 0] });
const piece = (Page = 'Choices', words?: string[], more?: GraphNode['in']): Project => { const p = empty(); p.root.nodes = { phone: node(Page, words, more) }; return p; };
/** Two steps: the first word leads on, and the second step shows no page of its own. */
const story = (): Project => {
  const p = piece();
  p.root.nodes.plot = { use: 'automata', at: [200, 0], machine: { first: 'rest', states: { rest: { name: 'Rest', at: [0, 0] }, go: { name: 'Go', at: [200, 0] } }, arrows: [{ id: 'a1', from: 'rest', to: 'go', when: { word: 'on' } }] } };
  p.root.wires = [{ from: ['phone', 'Pressed'], to: ['plot', 'on'] }];
  return p;
};
const play = (p: Project, script: unknown[]) => simulate(p, script as Move[], { registry, maxMs: 60_000, now: () => performance.now() });
const has = (t: string, ...l: (string | RegExp)[]) => { for (const x of l) typeof x === 'string' ? assert.ok(t.includes(x), `${x}\n---\n${t}`) : assert.match(t, x); };
const values = { look: true, values: ['root/phone'] };

test('phones join with numbers in order, see the page, tap a word or its number, and the piece hears it', async () => {
  const t = await play(story(), [{ join: 2 }, { join: 1 }, { phone: 2, to: 'no' }, { phone: 1, to: 1 }]);
  has(t, 'the phones see Choices: "Yes", "No"', '2 phones join: 1 to 2', 'phone 3 joins', 'phone 2 chooses "No"', 'root/phone: Pressed', 'enter plot: Go', 'phone 1 chooses "Yes"', /Count 3 .*Votes "Yes" 1, "No" 1/);
});
test('many vote at once, who is missing joins, and only the words of the page count', async () => {
  const t = await play(piece(), [{ vote: [12, 5] }, { look: true }, { vote: [0, 3] }]);
  has(t, '17 phones join: 1 to 17; 17 phones vote at once: 12 for "Yes", 5 for "No"', 'root/phone: Pressed 17 times', /Count 17 .*Votes "Yes" 12, "No" 5/, /Votes "Yes" 9, "No" 8/);
  assert.ok(t.split('\n').length < 40, t);
  has(await play(piece(), [{ vote: [1, 1, 4] }]), 'NOT POSSIBLE: the page has 2 words, "Yes", "No"');
  has(await play(piece(), [{ join: 1 }, { phone: 1, to: 'Maybe' }, { phone: 1, to: 3 }, { phone: 1, to: 0 }]), /has no "Maybe"\. Its words are "Yes", "No"/, /has no "3"/, /has no "0"/, /Votes "Yes" 0, "No" 0/);
});
test('a vote goes by the place of the word, also in a quiz whose answers are numbers', async () => {
  has(await play(piece('Choices', ['3', '2', '1']), [{ vote: [5, 0, 1] }]), '5 for "3", 0 for "2", 1 for "1"', /Votes "3" 5, "2" 0, "1" 1/);
});
test('a button counts while it is held: a tap lets go at once, "hold" later, "to": false at once', async () => {
  const t = await play(piece('Buttons'), [{ join: 2 }, { phone: 1, to: 'Yes' }, { look: true }, { phone: 1, to: 'Yes', hold: 2 }, { phone: 2, to: 'No', hold: 30 }, { look: true }, { wait: 3 }, { look: true }, { phone: 2, to: false }, { look: true }]);
  has(t, 'phone 1 taps "Yes"', 'phone 1 holds "Yes" for 2 s', /Votes "Yes" 1, "No" 1[^]*phone 1 lets go[^]*Votes "Yes" 0, "No" 1[^]*phone 2 lets go[^]*Votes "Yes" 0, "No" 0/);
  has(await play(piece('Buttons'), [{ vote: [3, 2] }, { look: true }]), /Votes "Yes" 3, "No" 2/, /Votes "Yes" 0, "No" 0/);
});
test('a slider and a pad: a number, a place, and only those', async () => {
  const s = await play(piece('Slider', ['cold', 'warm']), [{ join: 2 }, { phone: 1, to: 0.8 }, { phone: 2, to: '0.25' }, { phone: 1, to: 2 }, { phone: 1, to: 'warm' }, { vote: [2] }]);
  has(s, 'phone 1 moves the slider to 0.8', 'slider: phone 1 0.8, phone 2 0.25', '"vote" is for Buttons and Choices; this page is a Slider');
  assert.equal(s.match(/the page is a Slider: "to" is a number from 0 to 1/g)!.length, 2);
  has(await play(piece('Slider'), [{ join: 9 }, { phone: 3, to: 1 }]), 'slider from 0.5 to 1, 0.556 on average');
  const t = await play(piece('Pad'), [{ join: 1 }, { phone: 1, to: { x: 1, y: 0 }, hold: 2 }, values, { wait: 3 }, values, { phone: 1, to: 'left' }, { phone: 1, to: { x: 2, y: 0 } }]);
  has(t, 'puts a finger on the field at 1, 0 and stays 2 s', 'phone 1 at 500, -500; fingers down: 1', /lets go[^]*phone 1 at 500, -500; fingers down: 0/);
  assert.equal(t.match(/the page is a Pad: "to" is a place/g)!.length, 2);
});
test('silent for 5 s: what it holds is let go; after 60 s it leaves Count; it keeps its number and its vote', async () => {
  const held = await play(piece('Buttons'), [{ join: 2 }, { phone: 1, to: 'Yes', hold: 60 }, { leave: 1 }, { wait: 4 }, { look: true }, { wait: 2 }, { look: true }, { back: 1 }, { look: true }]);
  has(held, 'phone 1 goes silent', /Count 2 \(silent: phone 1\) .*"Yes" 1[^]*wait 2 s[^]*"Yes" 0[^]*phone 1 is back, with its number[^]*"Yes" 0/);
  const t = await play(piece(), [{ join: 2 }, { phone: 1, to: 'Yes' }, { leave: 1 }, { wait: 59 }, { look: true }, { wait: 2 }, { look: true, values: ['root/phone'] }, { phone: 1, to: 'No' }, { join: 1 }, { back: 1 }, { look: true, values: ['root/phone'] }]);
  has(t, /59 s[^]*Count 2 \(silent: phone 1\).*"Yes" 1[^]*wait 2 s[^]*Count 1 \(silent: phone 1\).*"Yes" 1/, 'phone 1 is silent: first {"back": 1}', 'phone 3 joins', /is back, with its number\n.*Count 3 .*"Yes" 1/, /Ids = a list of 3: 1,? \|? ?2/);
  has(await play(piece(), [{ join: 1 }, { back: 1 }, { leave: 1 }, { leave: 1 }, { leave: 7 }]), 'phone 1 is not silent', 'phone 1 is silent already', 'no phone 7 has joined. First {"join": 7}');
});
test('nothing counts while no page is shown, and a Phone in a block that is played counts', async () => {
  const off = await play(piece('Choices', undefined, { Enabled: { value: false } }), [{ join: 2 }, { phone: 1, to: 'Yes' }, { vote: [2, 0] }, { look: true }]);
  has(off, '2 phones join', 'phones: Count 2 · they read "Look at the wall"');
  assert.equal(off.match(/NOT POSSIBLE: no page is shown/g)!.length, 2);
  const p = empty();
  p.blocks.b = { format: FORMAT, id: 'b', name: 'Poll', inputs: [], outputs: [], graph: { nodes: { phone: node('Choices') }, wires: [] } };
  p.root.nodes = { poll: { use: 'block:b', at: [0, 0] } };
  has(await play(p, [{ vote: [2, 1] }]), /Votes "Yes" 2, "No" 1/);
});
test('a new visit throws the phones out, and the numbers begin at 1', async () => {
  const t = await play(piece(), [{ vote: [2, 0] }, { newVisit: true }, { look: true }, { phone: 1, to: 'Yes' }, { join: 1 }]);
  has(t, 'the phones of the old one are gone', /Count 0 .*"Yes" 0/, 'no phone 1 has joined', 'phone 1 joins');
});
test('a hundred at most, and what is written wrong is refused before anything is played', async () => {
  has(await play(piece(), [{ join: 100 }, { join: 1 }]), '100 phones join: 1 to 100', 'NOT POSSIBLE: 100 phones at once are the most: 0 of 1 came in');
  for (const [move, why] of [[{ join: 101 }, /100 phones at once are the most/], [{ join: 0 }, /how many phones/], [{ vote: [60, 60] }, /asks for 120 phones: 100/], [{ vote: [] }, /first word, the second/], [{ vote: 3 }, /first word/], [{ phone: 1 }, /say what phone 1 does/], [{ leave: 0 }, /number of a phone/], [{ phone: 1, to: 1, hold: 90 }, /from 0 to 60/], [{ join: 1, wait: 1 }, /two moves/], [{ join: 1, to: 2 }, /"to" does not go with join/]] as const)
    await assert.rejects(() => play(piece(), [move]), (e: Error) => { assert.match(e.message, why); return true; });
  await assert.rejects(() => play(empty(), [{ join: 1 }]), /no node Phone/);
});
test('the answer says what the phones see and when it changes, and the address opens nothing', async () => {
  const p = piece('Choices', undefined, { Title: { value: 'Again?' } });
  p.root.nodes.wait = { use: 'automata', at: [200, 0], machine: { first: 'a', states: { a: { name: 'A', at: [0, 0] }, b: { name: 'B', at: [200, 0] } }, arrows: [{ id: 'x', from: 'a', to: 'b', when: { after: 2000 } }] } };
  has(await play(p, [{ join: 1 }, values]), 'the phones see Choices "Again?": "Yes", "No"', 'Count = 1', PHONE_ADDRESS);
  assert.ok(!PHONE_ADDRESS.split('#')[1]!.includes('key') && PHONE_ADDRESS.startsWith('http://phones.example/'));
  // A new graph: the one above was prepared already.
  const q = piece();
  q.root.nodes.clear = { use: 'artlux/key-in@1', set: { Key: 'r' }, at: [0, 200] };
  q.root.wires = [{ from: ['clear', 'Pressed'], to: ['phone', 'Reset'] }];
  const t = await play(q, [{ vote: [2, 0] }, { key: 'r' }]);
  has(t, 'the phones lose their votes, and see Choices', /Votes "Yes" 0, "No" 0/);
});
test('the same acts give the same end', async () => {
  const script = [{ vote: [3, 2] }, { leave: 2 }, { wait: 61 }, { back: 2 }, { look: true }];
  assert.equal(await play(piece(), script), await play(piece(), script));
});
test('a phone is a hand: what only a phone leads out of is no way home by itself', () => {
  assert.ok(people(story()).some(x => x.key === 'home plot'));
});
test('the rehearsal joins phones and taps each word; what changes nothing is a hint', async () => {
  const reh = (p: Project) => rehearse(p, { registry, maxMs: 60_000, now: () => performance.now() });
  const good = await reh(story());
  assert.deepEqual(good.faults, []);
  assert.ok(good.tried.some(x => /the phones \(Choices\): 4 acts/.test(x)), good.tried.join()); assert.ok(good.untried.includes('real phones on a real network'));
  const deaf = await reh(piece('Buttons'));
  assert.ok(deaf.hints.some(x => /^Phones, .*nothing changes/.test(x)), deaf.hints.join('\n'));
  const off = await reh(piece('Choices', undefined, { Enabled: { value: false } }));
  assert.ok(off.untried.includes('the phones: no page is shown at the start'), off.untried.join());
});
test('phones are neither offered nor named to an assistant', async () => {
  const d = new Desk(empty()), said = [INSTRUCTIONS, JSON.stringify(d.tools.list), ...Object.values(SKILLS)].join('\n');
  assert.doesNotMatch(said, /\bphones?\b.*"(join|vote)"|"join"|"vote"|artlux\/phone|made-up phone/i);
  const t = await d.no('simulate', { script: [{}] }) ;
  for (const v of PHONE_VERBS) assert.doesNotMatch(t, new RegExp(`\\b${v}\\b`), t);
  for (const v of PHONE_VERBS) assert.equal((await d.no('simulate', { script: [{ [v]: 1 }] })).replaceAll(v, 'zzz'), await d.no('simulate', { script: [{ zzz: 1 }] }));
});
