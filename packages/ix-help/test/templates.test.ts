// The three pictures of the start page: they go into an open piece without a word of the check, they move, and nothing jumps.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { drawn, nothingDrawn } from '@artlux/ix-graph';
import { FORMAT, libraryPins } from '@artlux/ix-contracts';
import type { Project } from '@artlux/ix-contracts';
import { playFrame, startPlay } from '@artlux/ix-play';
import { applyEdits, checkProject } from '@artlux/ix-project';
import { TEMPLATES } from '../src/index.ts';

test('each goes into an empty piece, is silent, and moves', () => {
  assert.deepEqual(TEMPLATES.map(t => t.name), ['3D scene', '2D poster', 'Shader chain']);
  for (const t of TEMPLATES) {
    const empty: Project = { format: FORMAT, name: 'P', root: { nodes: {}, wires: [] }, blocks: {}, pucks: {}, channels: {}, room: { format: FORMAT, outputs: {} } }, r = applyEdits(empty, t.edits, libraryPins);
    assert.ok(r.ok, `${t.name}: ${JSON.stringify(r)}`); assert.deepEqual(checkProject(r.project, libraryPins).map(p => p.text), [], t.name); assert.ok(r.project.root.nodes[t.shows], t.name); assert.ok(t.about.length <= 60);
    let { play, out } = startPlay(r.project, 0), told = nothingDrawn(); const seen = new Set<string>(), key = `0/${t.shows}`;
    for (let k = 1; k <= 120; k++) { ({ play, out } = playFrame(play, { t: k * 1000 / 60, touch: [], hands: [] })); assert.deepEqual(out.problems, [], t.name); const d = drawn(out.values, { values: Object.values(out.values[key]!), keys: [key] }, told, out.visit.now); told = d.state; assert.ok(d.all.has(key), t.name); seen.add(JSON.stringify([...d.all.values()].map(x => x.in))); }
    assert.ok(seen.size > 100, `${t.name}: ${seen.size}`);
  }
});
