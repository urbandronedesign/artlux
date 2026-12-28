// Every node of the library with nothing, and with strange things on all it takes: no crash, nothing a save cannot hold, the same twice. A new node is in it by itself.
import test from 'node:test';
import assert from 'node:assert/strict';
import { LIBRARY, libraryPins } from '@artlux/ix-contracts';
import type { GraphNode, Order, Value } from '@artlux/ix-contracts';
import { chan, n, play, project, visit } from './help.ts';

const STRANGE: Value[] = [null, 0, -1, 0.5, -1e308, 1e308, 5e-324, 2 ** 53, true, '', 'nonsense', '1e999', [], [null], [1e308, -1e308], Array.from({ length: 5000 }, (_, i) => i - 2500), { r: 9, g: -9, b: 1e308 }, { x: 1e308, y: -1e308 }, { kind: 'image', file: '' }, { kind: 'transform', m: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] }];
const TIMES = [0, 16, 86_400_000];
test('every node takes anything', () => {
  const bad: string[] = [];
  for (const use of Object.keys(LIBRARY)) {
    const pins = libraryPins(use, {})!, ins = pins.in, set = pins.set ?? [], events = ins.filter(p => p.kind === 'event');
    const orders: Order[] = TIMES.flatMap(t => events.map(p => ({ t, kind: 'event' as const, run: 0, node: 'a', pin: p.name })));
    for (const [k, v] of [undefined, ...STRANGE].entries()) {
      // Over a wire (a channel: it is converted on the way) and typed into the node.
      for (const wired of v === undefined ? [false] : [false, true]) {
        const on: NonNullable<GraphNode['in']> = v === undefined ? {} : Object.fromEntries(ins.filter(p => p.kind !== 'event').map(p => [p.name, wired ? { channel: 'c' } : { value: v }]));
        const node = n(use.slice(use.indexOf('/') + 1, use.indexOf('@')), { use, in: on, ...(v !== undefined && !wired && { set: Object.fromEntries(set.map(p => [p.name, v])) }) });
        const p = project({ a: node }, '', { channels: { c: chan({ start: v ?? 0 }) } });
        try {
          const one = play(p, visit(), TIMES, { orders }).frames;   // `play` checks that all of it is plain JSON: no NaN, no Infinity
          assert.deepEqual(play(p, visit(), TIMES, { orders }).frames, one, 'the same twice');
        } catch (e) { bad.push(`${use} #${k}${wired ? ' wired' : ''}: ${String(e instanceof Error ? e.message : e).split('\n').slice(0, 6).join(' | ').slice(0, 300)}`); break; }
      }
    }
  }
  assert.deepEqual(bad, []);
});
