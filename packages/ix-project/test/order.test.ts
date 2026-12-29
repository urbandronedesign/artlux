// A patch keeps what lies over what, or says at which node it changed: the same check for Ctrl+G and for an assistant.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { libraryPins, wiresInto } from '@artlux/ix-contracts';
import type { Edit, Project } from '@artlux/ix-contracts';
import { applyEdits, extractBlock, graphAt, keepOrder, pinsOfNode } from '../src/index.ts';
import { ok, project } from './help.ts';

/** Circles from the top down, all in one picture. */
const piece = (...at: [string, number][]): Project => ok(project(), { do: 'addNode', graph: 'root', id: 'view', node: { use: 'artlux/renderer-2d@1', at: [900, 0] } }, ...at.flatMap(([id, y]): Edit[] => [{ do: 'addNode', graph: 'root', id, node: { use: 'artlux/circle@1', at: [0, y] } }, { do: 'connect', graph: 'root', from: [id, 'Layer'], to: ['view', 'Layers'] }]));
const layers = (p: Project): string[] => wiresInto(p.root, ['view', 'Layers'], k => pinsOfNode(p, 'root', k, libraryPins)!.out.map(x => x.name)).map(([n, pin]) => { const use = p.root.nodes[n]!.use, g = graphAt(p, use); return g ? g.wires.find(w => g.nodes[w.to[0]]!.use === 'out' && w.to[1] === pin)!.from[0] : n; });
const patch = (p: Project, ids: string[], path = 'root') => { const made = extractBlock(p, path, ids, 'two', 'Two', libraryPins); assert.ok(Array.isArray(made)); const k = keepOrder(p, path, ids, made, libraryPins), r = applyEdits(p, k.edits, libraryPins); assert.ok(r.ok, r.ok ? '' : r.reason); return { ...k, project: r.project, made }; };

test('beside each other: the patch goes where the order stays, also where the middle of its nodes would be wrong', () => {
  const p = piece(['z', 40], ['a', 50], ['b', 700], ['c', 710]);
  for (const ids of [['z', 'a'], ['a', 'b'], ['b', 'c'], ['z', 'a', 'b', 'c']]) { const r = patch(p, ids); assert.deepEqual(r.turned, [], ids.join()); assert.deepEqual(layers(r.project), ['z', 'a', 'b', 'c'], ids.join()); }
  const q = piece(['a', 0], ['b', 800], ['c', 300]), r = patch(ok(q, { do: 'moveNode', graph: 'root', id: 'c', at: [0, -5] }), ['a', 'b']); assert.deepEqual(r.turned, []); assert.deepEqual(layers(r.project), ['c', 'a', 'b']);
});
test('one between them: it cannot stay, and the node where it changes is named', () => { const r = patch(piece(['a', 0], ['b', 400], ['c', 800]), ['a', 'c']); assert.deepEqual(r.turned, ['view']); assert.notDeepEqual(layers(r.project), ['a', 'b', 'c']); });
test('the edits that were given are not changed', () => { const p = piece(['a', 0], ['b', 400]), made = extractBlock(p, 'root', ['a', 'b'], 'two', 'Two', libraryPins) as Edit[], was = JSON.stringify(made); keepOrder(p, 'root', ['a', 'b'], made, libraryPins); assert.equal(JSON.stringify(made), was); });
