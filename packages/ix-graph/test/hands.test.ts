// What the events of *Hands* carry: the place of who comes, and the last place of who goes, in the unit of the node.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { NodeCtx, NumberedPerson, Value } from '@artlux/ix-contracts';
import { registry } from '../src/index.ts';

const hand = (id: number, x: number, y: number): NumberedPerson => ({ id, x, y, speed: 0, direction: 0, since: 0 });
test('Comes and Goes carry the place', () => {
  const node = registry['artlux/hands@1']!, set: Record<string, Value> = { Most: 10 }; let memory: unknown = node.create?.({} as NodeCtx) ?? null;
  const go = (l: NumberedPerson[]) => {
    const r = node.update({ t: 100, set, people: { Wall: { width: 6, height: 3, heard: true, touch: true, people: l } } } as unknown as NodeCtx, {}, memory);
    memory = r.memory; return (r.fire ?? []).map(f => [(f as { pin: string }).pin, (f as { data?: Value }).data]);
  };
  assert.deepEqual(go([hand(1, 0, 0)]), []);
  assert.deepEqual(go([hand(1, 0, 0), hand(2, 1.5, -1.5)]), [['Comes', { x: 500, y: -500 }]]);
  assert.deepEqual(go([hand(2, 1.5, -1.5)]), [['Goes', { x: 0, y: 0 }]]);
  set.Units = 'Millimetres'; assert.deepEqual(go([]), [['Goes', { x: 1500, y: -1500 }]]);
});
