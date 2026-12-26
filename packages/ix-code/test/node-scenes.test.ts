// The skill node-scenes: its table is that of the library, and its text says nothing that the library does not have. That its examples can be read is tested in
// ix-project (scene-text.test.ts), that they give a picture in tests/interactive/node-scenes.test.ts: this package may not know either.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { libraryPins, LIBRARY, MAX_COPIES } from '@artlux/ix-contracts';
import type { Value } from '@artlux/ix-contracts';
import { nodeTable, SKILL, skillNow } from '../scripts/node-table.ts';

const text = readFileSync(SKILL, 'utf8').replace(/\r\n/g, '\n'), known = new Set([...nodeTable().matchAll(/^- `([\w-]+)`/gm)].map(m => m[1]!));
test('the table is that of the library', () => { assert.equal(text, skillNow(text), 'a node changed: node packages/ix-code/scripts/node-table.ts, then node packages/ix-mcp/bin/skills.ts'); assert.ok(known.size > 60); });
test('it is small enough for a small model', () => { console.log(`the skill: ${text.length} letters, its table ${nodeTable().length}`); assert.ok(text.length < 28_000, String(text.length)); });
test('its examples use only what the table shows, with the exact names', () => {
  const examples = [...text.matchAll(/```json\n([^]*?)```/g)].map(m => JSON.parse(m[1]!) as { nodes: Record<string, { use: string; in?: Record<string, unknown> }>; wires: string[] }); assert.ok(examples.length >= 6);
  for (const { nodes, wires } of examples) {
    const pins = (id: string) => { const n = nodes[id]!, code = n.in?.Pins; return libraryPins(`artlux/${n.use}@1`, code ? { Pins: JSON.stringify(code) } as Record<string, Value> : {})!; };
    for (const [id, n] of Object.entries(nodes)) { assert.ok(known.has(n.use) || n.use === 'three', n.use); const names = [...pins(id).in, ...pins(id).set ?? []].map(p => p.name); for (const k of Object.keys(n.in ?? {})) assert.ok(names.includes(k), `${id}.${k}`); assert.ok(wires.some(w => w.includes(`${id}.`)), `${id} is not wired`); }
    for (const w of wires) { const [from, to] = w.split(' -> ').map(e => [e.slice(0, e.indexOf('.')), e.slice(e.indexOf('.') + 1)]); assert.ok(pins(from![0]!).out.some(p => p.name === from![1]), w); assert.ok(pins(to![0]!).in.some(p => p.name === to![1]), w); }
    assert.equal(nodes[wires.at(-1)!.split(' -> ')[1]!.split('.')[0]!]!.use, 'preview');
  }
});
test('what its text says of the library is so', () => {
  assert.ok(text.includes(`At most ${MAX_COPIES} copies`)); for (const m of text.matchAll(/`([a-z]+(?:-[a-z\d]+)+)`/g)) assert.ok(Object.hasOwn(LIBRARY, `artlux/${m[1]}@1`), m[1]);
  const several = [...known].flatMap(u => LIBRARY[`artlux/${u}@1`]!.in.filter(p => p.many && p.name !== 'Places' /* of fingers: not in the table */).map(p => p.name)); assert.deepEqual([...new Set(several)].sort(), ['Entities', 'Input', 'Layers', 'Paint', 'Scene']);
});
