// examples/interactive-orbit opens without a complaint, and its block is the one of the library. The fingers on it: orbit.cjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { libraryPins, type Graph } from '@artlux/ix-contracts';
import { checkProject, openProject } from '@artlux/ix-project';
import { BUILT } from '../../packages/ix-blocks/src/index.ts';

/** The wires in one order: a file has them sorted. */
const sorted = (g: Graph) => ({ nodes: g.nodes, wires: g.wires.map(w => JSON.stringify([w.from, w.to])).sort() });
test('the example with the mill: whole, portable, and as the library has it now', () => {
  const dir = fileURLToPath(new URL('../../examples/interactive-orbit/', import.meta.url)), files = Object.fromEntries(['project.json', 'channels.json', 'room.json', ...readdirSync(join(dir, 'blocks')).map(f => `blocks/${f}`)].map(f => [f, readFileSync(join(dir, f), 'utf8')]));
  const open = openProject(files); assert.ok('project' in open, JSON.stringify(open)); assert.deepEqual(checkProject(open.project, libraryPins, f => existsSync(join(dir, f))), []);
  const mine = BUILT.find(b => b.card.id === 'model-viewer')!.blocks; for (const [id, p] of Object.entries(mine)) assert.deepEqual(sorted(open.project.blocks[id]!.graph), sorted(p.graph), `${id}: run examples/interactive-orbit/make-project.mts again`);
});
