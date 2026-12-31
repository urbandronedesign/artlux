// Phones in a whole visit: Idle, the save for a crash that keeps no address, the next number, blocks, and a full room.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PHONE } from '@artlux/ix-contracts';
import type { GraphNode, Part, PhoneFacts, PhonePress, PhoneState, PlayOut, Project, Value } from '@artlux/ix-contracts';
import { autumn } from '@artlux/ix-contracts/fixtures';
import { PHONE_NODE, registry } from '@artlux/ix-graph';
import { playFrame, restorePlay, savePlay, startPlay } from '../src/index.ts';

const reg = { ...registry, [PHONE_NODE.use]: PHONE_NODE }, KEY = 'aB3dE5gH7jK9', ADDRESS = `http://pc.local:8790/#${KEY}`;
const phone = (set: Record<string, Value> = {}): GraphNode => ({ use: PHONE, set, at: [0, 0] });
const F = (here: PhoneState[] = [], presses: PhonePress[] = [], address = ADDRESS): PhoneFacts => ({ running: true, address, here, ...(presses.length && { presses }) });
function stage(p: Project) {
  let t = 0, { play, out } = startPlay(p, 0, { registry: reg });
  return {
    go(phones?: PhoneFacts, ms = 20): PlayOut { t += ms; ({ play, out } = playFrame(play, { t, touch: [], hands: [], ...(phones && { phones }) })); return out; },
    get play() { return play; },
    restore() { const r = restorePlay(p, JSON.parse(JSON.stringify(savePlay(play))), { registry: reg }); assert.ok(r.ok, r.ok ? '' : r.reason); play = r.play; },
  };
}
const piece = (nodes: Record<string, GraphNode>, wires: Project['root']['wires'] = [], more: Partial<Project> = {}): Project => { const base = autumn(); return { ...base, ...more, root: { nodes: { ...base.root.nodes, ...nodes }, wires: [...base.root.wires, ...wires] } }; };

test('the save for a crash holds no address and no key, wherever a node has put them', () => {
  const p = piece({ ph: phone(), qr: { use: 'artlux/qr-code@1', at: [0, 300] }, hold: { use: 'artlux/frame-delay@1', at: [0, 600] } }, [{ from: ['ph', 'Address'], to: ['qr', 'Text'] }, { from: ['ph', 'Address'], to: ['hold', 'Input'] }]);
  p.root.nodes.kept = { use: 'artlux/sample-hold@1', set: { Kind: 'Text' }, at: [0, 900] };
  p.root.wires.push({ from: ['ph', 'Address'], to: ['kept', 'Input'] }, { from: ['ph', 'Pressed'], to: ['kept', 'Sample'] });
  const s = stage(p);
  s.go(F()); const out = s.go(F([{ id: 1 }], [{ id: 1, which: 0, key: '0/ph', round: 0 }])); assert.equal(s.go(F([{ id: 1 }])).values['0/kept']!.Output, ADDRESS); assert.equal(out.values['0/ph']!.Address, ADDRESS, 'it is there while it plays');
  assert.ok(JSON.stringify(s.play.frame).includes(KEY), 'and in the state of the graph');
  const saved = JSON.stringify(savePlay(s.play)); assert.equal(saved.includes(KEY), false, saved.slice(Math.max(0, saved.indexOf(KEY) - 200), saved.indexOf(KEY) + 50)); assert.equal(saved.includes('8790'), false);
  // The key of a visit before is not kept either, also where a node still holds it.
  assert.equal(s.go(F([], [], 'http://pc.local:8790/#zzzzzzzzzzzz')).values['0/kept']!.Output, ADDRESS); const two = JSON.stringify(savePlay(s.play)); assert.equal(two.includes(KEY), false); assert.equal(two.includes('zzzzzzzzzzzz'), false);
  s.restore(); assert.equal(s.go(F([], [], 'http://pc.local:8790/#new-key-123')).values['0/ph']!.Address, 'http://pc.local:8790/#new-key-123');
});
test('a piece that runs for months does not collect the keys of all its visits', () => {
  const s = stage(piece({ ph: phone() }));
  for (let k = 0; k < 60; k++) s.go(F([], [], `http://pc.local:8790/#visit-key-${k}`));
  assert.ok(s.play.secrets!.length <= 16); assert.equal(JSON.stringify(savePlay(s.play)).includes('visit-key-59'), false);
});
test('votes and the next number live through a crash; a new phone does not get an old number', () => {
  const s = stage(piece({ ph: phone({ Page: 'Choices' }) })), on = { key: '0/ph', round: 0 };
  s.go(F()); s.go(F([{ id: 1, ...on, choice: 0 }, { id: 4, ...on, choice: 1 }])); s.go(F([{ id: 1 }]));
  assert.equal(s.play.phones!.next, 5); s.restore(); assert.equal(s.play.phones!.next, 5);
  assert.deepEqual(s.go(F([{ id: 5 }])).values['0/ph']!.Votes, [1, 1]);
});
test('the same facts give the same end', () => {
  const run = () => { const s = stage(piece({ ph: phone({ Page: 'Choices' }) })); s.go(F()); for (let k = 0; k < 20; k++) s.go(F([{ id: 1 + k % 5, key: '0/ph', round: 0, choice: k % 2 }], [{ id: 1, which: 1, key: '0/ph', round: 0 }])); return JSON.stringify([savePlay(s.play), s.go(F()).values]); };
  assert.equal(run(), run());
});
test('a press is somebody for Idle; a phone that is only here or holds is not', () => {
  const s = stage(piece({ idle: { use: 'artlux/idle@1', set: { Seconds: 1 }, at: [0, 0] } }));
  const active = (phones?: PhoneFacts, ms = 20) => s.go(phones, ms).values['0/idle']!.Active;
  assert.equal(active(F([{ id: 1 }]), 900), true); assert.equal(active(F([{ id: 1 }]), 200), false, 'only here');
  assert.equal(active(F([{ id: 1 }], [{ id: 1, which: 0, key: '0/x', round: 0 }])), true, 'a press');
  assert.equal(active(F([{ id: 1, held: 0 }]), 500), true); assert.equal(active(F([{ id: 1, held: 0 }]), 600), false, 'held only');
  assert.equal(active(F([{ id: 1, slider: 0.4 }])), true, 'the slider');
  assert.equal(active(F([{ id: 1, slider: 0.4 }]), 1100), false);
});
test('a Phone in a block that is used twice has a page of its own in each; the phones show one of them', () => {
  const graph = { nodes: { ph: phone({ Page: 'Choices' }), out: { use: 'out', at: [0, 0] as [number, number] } }, wires: [{ from: ['ph', 'Votes'] as [string, string], to: ['out', 'Votes'] as [string, string] }] };
  const part: Part = { format: 1, id: 'b', name: 'b', inputs: [], outputs: [{ name: 'Votes', kind: 'number' }], graph };
  const s = stage(piece({ one: { use: 'block:b', at: [0, 0] }, two: { use: 'block:b', at: [0, 300] } }, [], { blocks: { b: part } }));
  const first = s.go(F()).phone!; assert.match(first.key, /^\d+\/ph$/);
  const out = s.go(F([{ id: 1, key: first.key, round: 0, choice: 1 }]));
  const votes = Object.entries(out.values).filter(([k]) => k.endsWith('/ph')).map(([k, v]) => [k === first.key, v.Votes]);
  assert.equal(votes.length, 2); for (const [mine, v] of votes) assert.deepEqual(v, mine ? [0, 1] : [0, 0]);
});
test('100 phones for 600 images take far less than a picture each', () => {
  const s = stage(piece({ ph: phone({ Page: 'Pad' }), idle: { use: 'artlux/idle@1', at: [0, 300] } })), plain = stage(piece({}));
  s.go(F()); const on = { key: '0/ph', round: 0 };
  const facts = Array.from({ length: 600 }, (_, k) => F(Array.from({ length: 100 }, (_, i) => ({ id: i + 1, ...on, pad: { x: (i + k) % 100 / 100, y: 0.5, down: true } })), [{ id: 1 + k % 100, which: 0, ...on }]));
  const time = (t: ReturnType<typeof stage>, f: (PhoneFacts | undefined)[]) => { const t0 = performance.now(); for (const x of f) t.go(x, 16); return (performance.now() - t0) / f.length; };
  const without = time(plain, facts.map(() => undefined)), with_ = time(s, facts);
  assert.equal(s.go(F([{ id: 1 }])).values['0/ph']!.Count, 1);
  console.log(`one image: ${with_.toFixed(2)} ms with 100 phones, ${without.toFixed(2)} ms without them`);
  // A picture has 16 ms. Wide, or a busy PC would fail it.
  assert.ok(with_ - without < 8, `${(with_ - without).toFixed(2)} ms`);
});
