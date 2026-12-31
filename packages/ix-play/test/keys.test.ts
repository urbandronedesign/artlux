// Keys in a whole visit: the codes of a reader from letters and times, KeyIn in blocks and frames, and Idle.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CODE_GAP_MS, KEY_IN, MAX_BARCODE } from '@artlux/ix-contracts';
import type { GraphNode, KeyFacts, Part, PlayOut, Project, Value } from '@artlux/ix-contracts';
import { autumn } from '@artlux/ix-contracts/fixtures';
import { KEY_NODE, registry } from '@artlux/ix-graph';
import { playFrame, readKey, restorePlay, savePlay, startPlay, startReader } from '../src/index.ts';
import { feet, TABLE } from './help.ts';

function codes(typed: [string, number][]): string[] {
  let reader = startReader(); const out: string[] = [];
  for (const [key, t] of typed) { const r = readKey(reader, key, t); reader = r.reader; if (r.code !== undefined) out.push(r.code); }
  return out;
}
const typed = (text: string, from = 0, gap = 10): [string, number][] => [...text, 'Enter'].map((key, k) => [key, from + k * gap]);
test('a reader: letters that come fast and end with Enter are one code', () => {
  assert.deepEqual(codes([...typed('AB12'), ...typed('CD', 1000)]), ['AB12', 'CD']);
  assert.deepEqual(codes(typed('abc', 0, CODE_GAP_MS - 1)), ['abc']); assert.deepEqual(codes(typed('abc', 0, CODE_GAP_MS)), [], 'a person types');
  assert.deepEqual(codes([['x', 0], ['A', 500], ['B', 510], ['Enter', 520]]), ['AB'], 'a slow letter before it is not part of it');
  assert.deepEqual(codes([['A', 0], ['B', 10], ['Enter', 500]]), [], 'a slow Enter'); assert.deepEqual(codes([['Enter', 0], ['Enter', 10]]), []);
  assert.deepEqual(codes([['Shift', 0], ['A', 10], ['Shift', 20], ['B', 30], ['Enter', 40]]), ['AB'], 'the Shift of a capital');
});
test('a code of at most 200 letters: a longer one is none, not a part of it', () => {
  assert.equal(codes(typed('a'.repeat(MAX_BARCODE)))[0]!.length, MAX_BARCODE);
  assert.deepEqual(codes(typed('a'.repeat(MAX_BARCODE + 1))), []);
  assert.deepEqual(codes([...typed('a'.repeat(1000)), ...typed('ok', 100_000)]), ['ok']);
});

const reg = { ...registry, [KEY_IN]: KEY_NODE };
const key = (): GraphNode => ({ use: KEY_IN, set: { Key: 'Space' }, at: [0, 0] });
const space = (down: boolean): KeyFacts => ({ Keyboard: { there: true, now: down ? [{ code: 'Space', char: ' ', down, value: 1 }] : [], changes: [{ code: 'Space', char: ' ', down, value: down ? 1 : 0 }] } });
const held: KeyFacts = { Keyboard: { there: true, now: space(true).Keyboard!.now! } };
function stage(p: Project) {
  let t = 0, { play, out } = startPlay(p, 0, { registry: reg });
  return {
    go(keys?: KeyFacts, ms = 20): PlayOut { t += ms; ({ play, out } = playFrame(play, { t, touch: [], hands: [], ...(keys && { keys }) })); return out; },
    restore() { const r = restorePlay(p, JSON.parse(JSON.stringify(savePlay(play))), { registry: reg }); assert.ok(r.ok, r.ok ? '' : r.reason); play = r.play; },
  };
}
const piece = (nodes: Record<string, GraphNode>, more: Partial<Project> = {}): Project => { const base = autumn(); return { ...base, ...more, root: { nodes: { ...base.root.nodes, ...nodes }, wires: base.root.wires }, blocks: { ...base.blocks, ...more.blocks } }; };

test('keys reach the node through a visit; after a restart what was held is let go', () => {
  const s = stage(piece({ k: key() }));
  assert.equal(s.go(space(true)).values['0/k']!.Down, true); assert.deepEqual(s.go(held).fired, []);
  s.restore(); const out = s.go({ Keyboard: { there: true } });
  assert.equal(out.values['0/k']!.Down, false); assert.deepEqual(out.fired.map(f => f.pin), ['Released']);
  assert.equal(stage(piece({ k: key() })).go(undefined).values['0/k']!.Down, false);
  assert.equal(startPlay(piece({ k: key() }), 0, { registry: reg, keys: held }).out.values['0/k']!.Down, true, 'held at the start');
});
test('a copy in a ForEach and one in a block do as the one on the page', () => {
  const inside = (nodes: Record<string, GraphNode>, wires: [string, string, string, string][]) => ({ nodes, wires: wires.map(([a, x, b, y]) => ({ from: [a, x] as [string, string], to: [b, y] as [string, string] })) });
  const pins = [{ name: 'Down', kind: 'switch' as const }, { name: 'Pressed', kind: 'event' as const }, { name: 'Released', kind: 'event' as const }];
  const graph = inside({ in: { use: 'in', at: [0, 0] }, out: { use: 'out', at: [0, 0] }, k: key() }, pins.map(p => ['k', p.name, 'out', p.name]));
  const part = (id: string, more = {}): Part => ({ format: 1, id, name: id, inputs: [], outputs: pins, graph, ...more });
  const p = piece({ k: key(), block: { use: 'block:b', at: [0, 0] }, each: { use: 'block:e', at: [0, 0] }, items: { use: 'artlux/cons@1', in: { Input: { value: [1, 2] } }, at: [0, 0] } },
    { blocks: { b: part('b'), e: part('e', { format: 2, region: { kind: 'each', size: [200, 100] }, inputs: [{ name: 'Item', kind: 'number', edge: 'split' }] }) } });
  p.root.wires = [...p.root.wires, { from: ['items', 'List'], to: ['each', 'Item'] }];
  const s = stage(p);
  const read = (out: PlayOut) => {
    const of = (node: string) => out.values[`0/${node}`]!.Down;
    return [of('k'), of('block'), of('each'), out.fired.filter(f => ['k', 'block', 'each'].includes(f.node)).map(f => `${f.node} ${f.pin}`).sort()];
  };
  s.go();
  assert.deepEqual(read(s.go(space(true))), [true, true, [true, true], ['each Pressed', 'k Pressed', 'k Pressed']], 'the k in the block is the second k; a ForEach says it once, with which runs');
  assert.deepEqual(s.go(held).values['0/each']!['Pressed Index'], [0, 1]);
  assert.deepEqual(read(s.go(held)), [true, true, [true, true], []]);
  assert.deepEqual(read(s.go(space(false))), [false, false, [false, false], ['each Released', 'k Released', 'k Released']]);
});
test('a copy in a puck UI does the same', () => {
  const base = autumn(), id = Object.keys(base.pucks)[0]!, ui = base.pucks[id]!;
  const p = piece({}, { pucks: { ...base.pucks, [id]: { ...ui, graph: { ...ui.graph, nodes: { ...ui.graph.nodes, k: key() } } } } });
  let t = 0, { play, out } = startPlay(p, 0, { registry: reg, table: TABLE });
  const go = (keys: KeyFacts) => { t += 100; ({ play, out } = playFrame(play, { t, touch: feet(1, 300, 300), hands: [], keys })); const at = Object.keys(out.values).find(k => k.endsWith('/k')); return { down: at && out.values[at]!.Down, fired: out.fired.filter(f => f.node === 'k').map(f => f.pin) }; };
  for (let i = 0; i < 5; i++) go({});
  assert.deepEqual(go(space(true)), { down: true, fired: ['Pressed'] }); assert.deepEqual(go(held), { down: true, fired: [] }); assert.deepEqual(go(space(false)), { down: false, fired: ['Released'] });
});
test('a press is somebody for Idle; a tremble is not, and a key that stays down does not hold it', () => {
  const idle: GraphNode = { use: 'artlux/idle@1', set: { Seconds: 1 as Value }, at: [0, 0] }, s = stage(piece({ idle }));
  const active = (keys?: KeyFacts, ms = 20) => s.go(keys, ms).values['0/idle']!.Active;
  assert.equal(active(undefined, 900), true); assert.equal(active(undefined, 200), false);
  const stick = (value: number): KeyFacts => ({ Gamepad: { there: true, changes: [{ code: 'Stick 1 X', down: false, value }] } });
  assert.equal(active(stick(0.1)), false, 'a tremble');
  assert.equal(active(space(true)), true, 'a press');
  assert.equal(active(held, 500), true); assert.equal(active(held, 600), false, 'held only');
  assert.equal(active(stick(0.5)), true, 'the stick');
  assert.equal(active(stick(0.55), 1100), false, 'and it trembles there');
});
