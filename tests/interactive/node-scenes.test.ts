// A scene that is written as text (the skill node-scenes) goes the whole way: read, pasted into an empty piece, computed, and the page that draws is told every node of it.
// And the patches of the help, which use nearly every node there is, come back from their text as they were.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { LIBRARY, libraryPins, STARTERS, wiresInto } from '@artlux/ix-contracts';
import type { Project, Value } from '@artlux/ix-contracts';
import { applyEdits, checkProject, pasteNodes, pinsOfNode, readScene, sceneSpot, writeSceneText } from '@artlux/ix-project';
import { drawn, evaluateFrame, nothingDrawn, registry, startFrame } from '@artlux/ix-graph';
import { HELP } from '@artlux/ix-help';

const empty = (): Project => ({ format: 1, name: 'New', root: { nodes: {}, wires: [] }, blocks: {}, pucks: {}, channels: {}, room: { format: 1, outputs: {} } });
function put(p: Project, text: string): Project {
  const r = readScene(text, { project: p }); assert.ok('clip' in r, 'reason' in r ? r.reason : ''); assert.deepEqual(r.notes, []);
  const e = pasteNodes(p, 'root', r.clip, sceneSpot(p, 'root', r.clip), libraryPins); assert.ok(Array.isArray(e)); const a = applyEdits(p, e, libraryPins); assert.ok(a.ok, a.ok ? '' : a.reason); return a.project;
}
const visit = { format: 1, now: 0, visit: 1, nextRun: 1, runs: { 0: { id: 0, part: 'root', node: null, parent: null, since: 0 } }, machines: {}, channels: {}, pucks: {} };
/** The values two and a half seconds after its start. */
function play(p: Project) { let state = startFrame(), r!: ReturnType<typeof evaluateFrame>; for (let t = 0; t <= 2500; t += 100) { r = evaluateFrame(p, registry, visit as never, state, { t, orders: [], pucks: [], touches: [] }); assert.deepEqual(r.problems.filter(x => x.level === 'error'), []); state = r.state; } return r; }

const skill = readFileSync(new URL('../../packages/ix-code/skill/node-scenes-in-one-file.md', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
for (const [, text] of skill.matchAll(/```json\n([^]*?)```/g)) test(`the example "${JSON.parse(text!).scene}" gives a picture`, () => {
  const p: Project = structuredClone(put(empty(), text!)), g = p.root;
  assert.deepEqual(checkProject(p, libraryPins).filter(x => x.level === 'error' && x.node), []);
  // What the person does afterwards: they choose the film, and paste the code.
  for (const n of Object.values(g.nodes)) { if (n.use === 'artlux/video-file@1') n.set = { ...n.set, File: 'assets/a.mp4' }; if (n.use === 'artlux/three@1') n.set = { ...n.set, Code: STARTERS['3D'].code }; }
  const r = play(p), look = Object.keys(g.nodes).find(id => g.nodes[id]!.use === 'artlux/preview@1')!, picture = r.values[`0/${look}`]!.Picture as { kind: string };
  assert.equal(picture?.kind, 'scene');
  // Every node that draws, and is not only numbers, is needed for that picture.
  const all = drawn(r.values, { values: [picture as Value] }, nothingDrawn(), 2500).all, draws = Object.keys(g.nodes).filter(id => r.values[`0/${id}`] && (pinsOfNode(p, 'root', id, libraryPins)!.out.some(o => ['entity', 'material', 'camera', 'effects', 'layer', 'paint'].includes(o.kind)) || /-fx@1$|renderer|three@1/.test(g.nodes[id]!.use)));
  assert.deepEqual(draws.filter(id => !all.has(`0/${id}`)), []);
  // Something moves.
  assert.notDeepEqual(JSON.stringify([...all.values()].map(d => d.in)), JSON.stringify([...drawn(evaluateFrame(p, registry, visit as never, startFrame(), { t: 0, orders: [], pucks: [], touches: [] }).values, { values: [picture as Value] }, nothingDrawn(), 0).all.values()].map(d => d.in)));
});

const folder = new URL('../../packages/ix-code/skill/node-scenes/', import.meta.url);
for (const f of readdirSync(folder).filter(f => f.startsWith('recipes-'))) for (const part of readFileSync(new URL(f, folder), 'utf8').replace(/\r\n/g, '\n').split(/^(?=## )/m).slice(1)) {
  const blocks = [...part.matchAll(/```json\n([^]*?)```/g)].map(m => m[1]!), text = blocks.find(b => b.startsWith('{')); if (!text) continue; // Around a puck: that one goes only through the MCP.
  test(`the recipe "${/^## (.+)/.exec(part)![1]}" can be pasted, and runs without a fault`, () => {
    const p = empty(); for (const b of blocks) if (b !== text) for (const e of JSON.parse(b) as { things?: { channel?: string; min: number; max: number; start: number }[] }[]) for (const x of e.things ?? []) if (x.channel) p.channels[x.channel] = { name: x.channel, kind: 'number', start: x.start, min: x.min, max: x.max, of: 'table', write: 'logic' };
    const q = structuredClone(put(p, text)); assert.deepEqual(checkProject(q, libraryPins).filter(x => x.level === 'error' && x.node), []); play(q);
  });
}

/** A node without the settings that say what holds anyway: the text names the old value where a new node begins with another one (Size). */
const said = (x: Omit<Project['root']['nodes'][string], 'at'>) => { const set = Object.entries(x.set ?? {}).filter(([k, v]) => { const s = LIBRARY[x.use]?.set?.find(s => s.name === k); return s?.fresh === undefined || v !== s.value; }), { set: _, ...rest } = x; return set.length ? { ...rest, set: Object.fromEntries(set) } : rest; };
test('the help patches come back from their text', () => {
  let n = 0;
  for (const [use, h] of Object.entries(HELP)) {
    const p = h.project, bare: Project = { ...p, root: { nodes: {}, wires: [] } }, text = writeSceneText(p, 'root'), r = readScene(text, { project: bare }); assert.ok('clip' in r, `${use}: ${'reason' in r ? r.reason : ''}\n${text}`); assert.deepEqual(r.notes, [], use);
    const e = pasteNodes(bare, 'root', r.clip, [0, 0], libraryPins); assert.ok(Array.isArray(e)); const a = applyEdits(bare, e, libraryPins); assert.ok(a.ok); const q = a.project, outs = (x: Project) => (id: string) => pinsOfNode(x, 'root', id, libraryPins)?.out.map(o => o.name) ?? [];
    assert.deepEqual(Object.keys(q.root.nodes).sort(), Object.keys(p.root.nodes).sort(), use);
    for (const [id, x] of Object.entries(p.root.nodes)) { const { at: _, ...was } = x, { at: _2, ...is } = q.root.nodes[id]!; // A frame belongs to one node, so what is pasted has an inside of its own, and that is the same.
      const inside = p.blocks[was.use.slice(6)], own = q.blocks[is.use.slice(6)]; if (was.use.startsWith('block:') && inside?.region) { assert.deepEqual({ ...own, id: '', name: '' }, { ...inside, id: '', name: '' }, `${use} ${id}`); is.use = was.use; }
      assert.deepEqual(said(is), said(was), `${use} ${id}`); for (const i of pinsOfNode(p, 'root', id, libraryPins)?.in ?? []) assert.deepEqual(wiresInto(q.root, [id, i.name], outs(q)), wiresInto(p.root, [id, i.name], outs(p)), `${use} ${id}.${i.name}`); }
    assert.equal(q.root.wires.length, p.root.wires.length, use); n++;
  }
  console.log(`${n} help patches`);
});
