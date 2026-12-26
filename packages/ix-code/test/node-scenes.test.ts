// The skill node-scenes, in all its files: its tables are those of the library, and its text says nothing that the library does not have. That its examples can be read is tested in
// ix-project (scene-text.test.ts), that they give a picture in tests/interactive/node-scenes.test.ts: this package may not know either.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { libraryPins, LIBRARY, MAX_COPIES } from '@artlux/ix-contracts';
import type { Value } from '@artlux/ix-contracts';
import { ALL, FILES, made, MORE, nodeTable, SKILL } from '../scripts/node-table.ts';

const read = (u: URL) => readFileSync(u, 'utf8').replace(/\r\n/g, '\n'), text = read(ALL), short = read(SKILL), rows = (t: string) => new Set([...t.matchAll(/^- `([\w-]+)`/gm)].map(m => m[1]!)), known = new Set([...nodeTable().matchAll(/^- `([\w-]+)`/gm)].map(m => m[1]!));
test('the tables are those of the library, and every file is as it is made', () => { for (const [file, t] of made()) assert.equal(read(file), t, `${file.pathname}: a node or a text changed: node packages/ix-code/scripts/node-table.ts, then node packages/ix-mcp/bin/skills.ts`); assert.ok(known.size > 100); });
// The short one does not grow with the library. Too long? Take a node out of MAIN, or move a text to more.md: do not raise the limit.
test('the short one is small enough for a small model, and each file that is read later too', () => { console.log(`letters: short ${short.length}, one file ${text.length}, more.md ${read(MORE).length}`); assert.ok(short.length < 21_000, String(short.length)); assert.ok(text.length < 45_000, String(text.length)); for (const f of [MORE, ...Object.keys(FILES).map(n => new URL(`${n}.md`, SKILL))]) assert.ok(read(f).length < 12_000, f.pathname); });
test('no node is lost: the short one names each that it does not explain, with the file where it stands', () => {
  const some = rows(nodeTable({ main: true })); assert.ok(some.size >= 35 && some.size <= 55, String(some.size));
  for (const [n, shelves] of Object.entries(FILES)) { const file = rows(read(new URL(`${n}.md`, SKILL))), line = new RegExp(`^- \`${n}\\.md\`: (.*)$`, 'm').exec(short)![1]!.split(', '); assert.deepEqual([...file], [...rows(nodeTable({ shelves }))]); assert.deepEqual(line, [...file].filter(u => !some.has(u))); }
  assert.deepEqual([...known].filter(u => !some.has(u) && !new RegExp(`[ ,]${u}(,|$)`, 'm').test(short)), []);
  // Its own examples need no other file.
  const l = [...short.matchAll(/```json\n([^]*?)```/g)].map(m => JSON.parse(m[1]!) as { nodes: Record<string, { use: string }> }); assert.equal(l.length, 2); for (const e of l) for (const n of Object.values(e.nodes)) assert.ok(some.has(n.use), n.use);
});
test('its examples use only what the table shows, with the exact names', () => {
  const examples = [...text.matchAll(/```json\n([^]*?)```/g)].map(m => JSON.parse(m[1]!) as { nodes: Record<string, { use: string; in?: Record<string, unknown> }>; wires: string[] }); assert.ok(examples.length >= 7);
  for (const { nodes, wires } of examples) {
    const pins = (id: string) => { const n = nodes[id]!, code = n.in?.Pins; return libraryPins(`artlux/${n.use}@1`, code ? { Pins: JSON.stringify(code) } as Record<string, Value> : {})!; };
    for (const [id, n] of Object.entries(nodes)) { assert.ok(known.has(n.use) || n.use === 'three', n.use); const names = [...pins(id).in, ...pins(id).set ?? []].map(p => p.name); for (const k of Object.keys(n.in ?? {})) assert.ok(names.includes(k), `${id}.${k}`); assert.ok(wires.some(w => w.includes(`${id}.`)), `${id} is not wired`); }
    for (const w of wires) { const [from, to] = w.split(' -> ').map(e => [e.slice(0, e.indexOf('.')), e.slice(e.indexOf('.') + 1)]); assert.ok(pins(from![0]!).out.some(p => p.name === from![1]), w); assert.ok(pins(to![0]!).in.some(p => p.name === to![1]), w); }
    assert.equal(nodes[wires.at(-1)!.split(' -> ')[1]!.split('.')[0]!]!.use, 'preview');
  }
});
test('what its text says of the library is so', () => {
  assert.ok(text.includes(`At most ${MAX_COPIES} copies`)); for (const m of text.matchAll(/`([a-z]+(?:-[a-z\d]+)+)`/g)) assert.ok(Object.hasOwn(LIBRARY, `artlux/${m[1]}@1`), m[1]);
  const several = [...known].flatMap(u => LIBRARY[`artlux/${u}@1`]!.in.filter(p => p.many).map(p => p.name)); assert.deepEqual([...new Set(several)].sort(), ['3D Scene', 'Entities', 'Input', 'Layers', 'Paint', 'Places', 'Puck UI', 'Scene', 'Strength']); assert.match(short, /`Scene`, `Entities`, `Layers`, `Paint` of a shape and `Input` of `cons` take several \(also `Places`, `Strength` of `push-away`; `3D Scene`, `Puck UI` of `table`\)/);
});
