// ForEach and Repeat, as an assistant makes, reads and tries them.
import assert from 'node:assert/strict';
import test from 'node:test';
import { Desk, empty } from './help.ts';

const N = (id: string, use: string, more: object = {}) => ({ do: 'addNode', id, use: `artlux/${use}@1`, ...more }), wire = (from: string, to: string) => ({ do: 'connect', from, to });
const goals = [N('goals', 'random-spread', { in: { Count: 20 } }), N('soft', 'damper'), N('twice', 'multiply', { in: { B: 2 } }), wire('soft.Output', 'twice.A')];

test('ForEach around nodes that this same call makes: cut up by itself, and the way the runs are read', async () => {
  const d = new Desk(empty()), said = await d.edit([{ do: 'makeForEach', name: 'Fish', id: 'fish', nodes: ['soft', 'twice'], split: ['soft.Input'], out: ['twice.Result'] }, ...goals, wire('goals.Values', 'fish.Input')]);
  assert.match(said, /ForEach: node fish.*One item for each run: Input\..*Index/s); assert.equal(d.now.blocks.fish!.region!.kind, 'each'); assert.equal(d.now.blocks.fish!.inputs[0]!.edge, 'split'); assert.match(await d.ok('check'), /No problem|0 errors/);
  const look = await d.ok('look', { at: ['root'] }); assert.match(look, /fish: block:fish "Fish" \(ForEach; one item for each run: Input\)/); assert.match(look, /\n {2}\| soft: artlux\/damper@1/); assert.match(look, /also gives Index, Count/);
  const s = await d.ok('simulate', { script: [{ wait: 1 }, { look: true, values: ['root/fish/soft', 'root/fish[12]/soft', 'block:fish/twice', 'block:fish[3]/twice', 'root/fish[40]/soft', 'root/fish'] }] });
  assert.match(s, /root\/fish\[0\]\/soft: Output = [^\n]*, from -?[\d.]+ to -?[\d.]+ \(the first of 20 runs; one of them: root\/fish\[1\]\/soft\)/); assert.match(s, /root\/fish\[12\]\/soft: Output = -?[\d.]+\n/); assert.match(s, /block:fish\[0\]\/twice: Result = /); assert.match(s, /block:fish\[3\]\/twice: Result = -?[\d.]+\n/); assert.match(s, /root\/fish\[40\]\/soft: no such run now/); assert.match(s, /root\/fish: .*a list of 20/);
});
test('Repeat with carry: a sum over the rounds, its start, and the wire out of it stays', async () => {
  const d = new Desk(empty()); await d.edit([N('sum', 'add', { in: { A: 100, B: 2 } }), N('soft', 'damper'), wire('sum.Result', 'soft.Input')]);
  const said = await d.edit([{ do: 'makeRepeat', name: 'Total', nodes: ['sum'], count: 8, carry: [{ in: 'sum.A', out: 'sum.Result', name: 'Sum' }] }]);
  assert.match(said, /From round to round: Sum/); assert.doesNotMatch(said, /wires are gone/); assert.deepEqual(d.now.root.wires, [{ from: ['total', 'Sum'], to: ['soft', 'Input'] }]);
  const values = async (edits?: object[]) => /root\/total: Sum = (-?[\d.]+)/.exec(await d.ok('simulate', { ...(edits && { edits }), script: [{ wait: 0.2 }, { look: true, values: ['root/total'] }] }))?.[1];
  assert.equal(await values(), '116'); assert.equal(await values([{ do: 'setInput', id: 'total', name: 'Count', input: 0 }]), '100'); assert.equal(await values([{ do: 'setRegion', id: 'total', change: { kind: 'each' } }, ]), '102', 'nothing is cut up: one run');
});
test('split names what is not cut up by itself; a frame written whole; and one in a block', async () => {
  const d = new Desk(empty()); await d.edit([N('a', 'multiply', { in: { A: 3, B: 2 } })]); assert.match(await d.edit([{ do: 'makeForEach', nodes: ['a'], split: ['a.A'] }]), /One item for each run: A\./);
  const [id] = Object.keys(d.now.blocks); assert.equal(d.now.blocks[id!]!.inputs[0]!.value, 3);
  await d.edit([{ do: 'addPart', as: 'block', part: { id: 'many', region: 'each', inputs: [{ name: 'X', kind: 'number', edge: 'split' }], outputs: [{ name: 'Y', kind: 'number' }], graph: { nodes: { d: { use: 'artlux/damper@1' } }, wires: [{ from: ['in', 'X'], to: ['d', 'Input'] }, { from: ['d', 'Output'], to: ['out', 'Y'] }] } } }, { do: 'addNode', id: 'many', use: 'block:many' }]);
  assert.equal(d.now.blocks.many!.format, 2); await d.edit([{ do: 'addNode', graph: 'block:many', id: 'k', use: 'artlux/counter@1' }, { do: 'connect', graph: 'block:many', from: 'in.start', to: 'k.Up' }, { do: 'addNode', graph: 'block:many', id: 'c2', use: 'artlux/damper@1' }, { do: 'makeForEach', graph: 'block:many', name: 'Inner', nodes: ['c2'] }]);
  assert.equal(d.now.blocks.inner!.region!.kind, 'each'); assert.match(await d.ok('look', { at: ['root'] }), /\n {2}\| {3}\| c2: /);
});
test('what does not go says why, and nothing changes', async () => {
  const d = new Desk(empty()); await d.edit([...goals, N('film', 'video-file'), N('text', 'button'), N('slow', 'glide')]); const was = d.now;
  for (const [e, re] of [[{ nodes: ['film'] }, /cannot stand in ForEach/], [{ nodes: ['text'] }, /put it outside/], [{ nodes: [] }, /"nodes" is the list/], [{ nodes: ['sotf'] }, /soft/], [{ nodes: ['soft'], split: ['soft.Speed'] }, /has no input "Speed". It has: Input, Time/], [{ nodes: ['soft', 'twice'], split: ['twice.A'] }, /gets its value from soft, inside/], [{ do: 'makeRepeat', nodes: ['soft'], carry: ['x'] }, /one of "carry" is/], [{ graph: 'block:nix', nodes: ['soft'] }, /no graph/]] as const)
    assert.match(await d.noEdit([{ do: 'makeForEach', ...e }]), re);
  assert.equal(d.now, was); assert.match(await d.noEdit([wire('goals.Values', 'slow.Target')]), /"do":"makeForEach".*"split":\["slow.Target"\]/);
});
test('find: the words of other programs, copied as it stands, twice', async () => {
  const d = new Desk(empty());
  for (const [w, use] of [['foreach', 'foreach'], ['for each', 'foreach'], ['ForEach', 'foreach'], ['repeat', 'repeat'], ['Repeat', 'repeat']] as const) { const t = await d.ok('find', { words: w, max: 2 }); assert.match(t, new RegExp(`^${use} {2}`, 'm'), w); for (let k = 0; k < 2; k++) assert.match(await d.edit(JSON.parse(/ {2}add: (.*)/.exec(t)![1]!)), /^Done/); }
  assert.match(await d.ok('find', { words: 'for loop' }), /^(foreach|repeat) {2}/); assert.match(await d.ok('find', { words: 'makeForEach' }), /makeRepeat \{name.*carry/s); assert.match(await d.ok('check'), /0 errors|No problem/);
});
test('a list into a pin Index: the hint names the input as it will be called, and the short word is taken', async () => {
  const room = { ...empty(), room: { format: 1, outputs: {} } }, fe = [N('row', 'linear-spread'), N('birds', 'picture-folder', { set: { Folder: 'assets/birds' } })];
  const d = new Desk(room), no = await d.noEdit([...fe, wire('row.Values', 'birds.Index')]);
  const hint = JSON.parse(/own memory: (\{.*?\}), then wire the list into/.exec(no)![1]!), into = /wire the list into (\S+?\."[^"]+"|\S+?)\. In/.exec(no)![1]!;
  assert.equal(into, 'each."Index 2"'); assert.match(await d.edit([...fe, hint, wire('row.Values', into)]), /^Done/);
  const e = new Desk(room), said = await e.edit([...fe, hint, wire('row.Values', 'each.Index')]); assert.match(said, /Taken as each\."Index 2"\./);
  assert.deepEqual(e.now.root.wires.at(-1), { from: ['row', 'Values'], to: ['each', 'Index 2'] });
  // Two that could be meant, or no frame: refused.
  assert.match(await e.noEdit([wire('row.Values', 'each.Inde')]), /no input/);
});
