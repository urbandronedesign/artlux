// What stands on the first page becomes a scene, and another project comes in as one.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FORMAT, libraryPins as pins } from '@artlux/ix-contracts';
import type { Edit, GraphNode, Part, Project, Wire } from '@artlux/ix-contracts';
import { applyEdits, bringProject, checkProject, makeScene, openProject, pinsOfNode, saveProject, scenesOf } from '../src/index.ts';

const n = (use: string, x = 0, more: Partial<GraphNode> = {}): GraphNode => ({ use, at: [x, 0], ...more }), wires = (...l: string[]): Wire[] => l.map(s => { const [from, to] = s.split(' > ').map((p): [string, string] => { const i = p.indexOf('.'); return [p.slice(0, i), p.slice(i + 1)]; }); return { from: from!, to: to! }; });
const ui = (id: string, out = 'Chosen'): Part => ({ format: 1, id, name: 'Menu', inputs: [{ name: 'Marks', kind: 'text' }], outputs: [{ name: out, kind: 'text' }, { name: 'Puck UI', kind: 'picture' }], graph: { nodes: { in: n('in'), ring: n('artlux/button-ring@1', 0, { set: { Items: 'A\nB', 'On Page': 'Menu', Channel: 'topic' } }), page: n('artlux/puck-page@1', 200, { in: { Page: { value: 'Menu' } } }), out: n('out', 400) }, wires: wires('page.Puck UI > out.Puck UI', `ring.Chosen > out.${out}`) } });
/** A house and a room: the same names inside, other things. */
const piece = (name: string, file: string, wall = 'Wall'): Project => ({ format: FORMAT, name, blocks: { card: { format: 1, id: 'card', name: 'Card', inputs: [{ name: 'Words', kind: 'text' }], outputs: [{ name: 'Words', kind: 'text' }], graph: { nodes: { in: n('in'), out: n('out', 200) }, wires: wires('in.Words > out.Words') } } }, pucks: { menu: ui('menu') },
  channels: { topic: { name: 'topic', kind: 'text', start: '', of: 'puck', write: 'all' }, look: { name: 'look', kind: 'content', start: file, of: 'table', write: 'all' } }, room: { format: FORMAT, outputs: { t: { kind: 'table', name: 'Table', widthMm: 1660, heightMm: 930 }, w: { kind: 'screen', name: wall, width: 1920, height: 1080 } } },
  root: { nodes: { picture: n('artlux/image-file@1', 0, { set: { File: file } }), film: n('artlux/fill@1', 0), card: n('block:card', 200), says: n('block:card', 400), menu: n('puck:menu', 0, { puck: 1 }), table: n('artlux/table@1', 900, { set: { Output: 't' } }), wall: n('artlux/screen@1', 900, { set: { Output: 'w' } }) },
    wires: wires('picture.Picture > table.Background', 'film.Picture > wall.Picture', 'menu.Chosen > card.Words', 'says.Words > menu.Marks', 'menu.Puck UI > table.Puck UI') } });
const ok = (p: Project, edits: Edit[]): Project => { const r = applyEdits(p, edits, pins); if (!r.ok) throw new Error(r.reason); return r.project; }, fine = <T>(r: T | { reason: string }): T => { if (typeof r === 'object' && r && 'reason' in r) throw new Error(r.reason); return r as T; };
const errors = (p: Project) => checkProject(p, pins).filter(x => x.level === 'error').map(x => x.text), has = (p: Project, from: string, to: string) => p.root.wires.some(w => w.from.join('.') === from && w.to.join('.') === to);

test('the first page becomes a scene: the room and the pucks stay, and nothing else changes', () => {
  const p = piece('House', 'assets/a.png'); assert.deepEqual(errors(p), []); const m = fine(makeScene(p, 'House')), q = ok(p, m.edits);
  assert.deepEqual(errors(q), []); assert.deepEqual(Object.keys(q.root.nodes).sort(), ['house', 'menu', 'menu-later', 'scenes', 'table', 'wall']); assert.equal(q.root.nodes.menu!.during, 'house'); assert.equal(q.root.nodes.menu!.puck, 1);
  assert.ok(has(q, 'scenes.Table', 'table.Background')); assert.ok(has(q, 'scenes.Wall', 'wall.Picture')); assert.ok(has(q, 'menu.Puck UI', 'table.Puck UI')); assert.ok(has(q, 'menu.Chosen', 'house.Words')); assert.ok(has(q, 'menu-later.Output', 'menu.Marks'), 'what goes back to the puck comes one image later'); assert.equal(q.root.nodes['menu-later']!.set!.Kind, 'Text');
  assert.equal(scenesOf(q), 'scenes'); assert.deepEqual([q.channels, q.room, q.pucks], [p.channels, p.room, p.pucks]);
  const again = openProject(saveProject(q)); assert.ok(again.ok); assert.deepEqual(saveProject(again.project), saveProject(q), 'it is saved and read');
  assert.ok('reason' in makeScene(q, 'Again'), 'nothing is left to take');
});
test('another project comes in as the next scene: clashing names get a new one, and every use follows', () => {
  const p = ok(piece('House', 'assets/a.png'), fine(makeScene(piece('House', 'assets/a.png'), 'House')).edits), other = piece('Room', 'assets/b.png'), was = JSON.stringify(other), b = fine(bringProject(p, other, { files: new Map([['assets/b.png', 'assets/b 2.png']]) })), q = ok(p, b.edits);
  assert.equal(JSON.stringify(other), was); assert.deepEqual(errors(q), []); assert.deepEqual(b.files, ['assets/b.png']); assert.deepEqual([b.logic, b.state, b.node], ['scenes', 'room', 'room']);
  assert.deepEqual(q.root.nodes.scenes!.machine!.states, { house: { name: 'House', at: [0, 0], play: 'house' }, room: { name: 'Room', at: [216, 0], play: 'room' } });
  const my = b.pucks[0]!, part = q.pucks[q.root.nodes[my]!.use.slice(5)]!; assert.deepEqual([q.root.nodes[my]!.puck, q.root.nodes[my]!.during], [1, 'room']); assert.equal(part.name, 'Menu 2'); assert.equal(part.graph.nodes.ring!.set!.Channel, 'topic_2'); assert.equal(q.channels.topic_2!.name, 'topic 2');
  const block = q.blocks.room!.graph; assert.equal(block.nodes.picture!.set!.File, 'assets/b 2.png'); assert.equal(block.nodes.card!.use, 'block:card_2'); assert.deepEqual(q.room, p.room);
  assert.ok(b.renamed.some(t => t.includes('channel topic "topic" is topic_2 "topic 2"')), b.renamed.join('\n')); assert.ok(b.renamed.some(t => t.includes('card_2')));
  // One wire serves all scenes; what the scenes say to their own pucks stays apart.
  assert.equal(q.root.wires.filter(w => w.to[0] === 'wall').length, 1); assert.equal(q.root.wires.filter(w => w.to[0] === 'table' && w.to[1] === 'Background').length, 1); const outs = pinsOfNode(q, 'root', 'scenes', pins)!.out.map(o => o.name); assert.ok(outs.includes('Words') && outs.includes('Room: Words'), outs.join());
  const third = ok(q, fine(bringProject(q, piece('Drawer', 'assets/a.png'))).edits); assert.deepEqual(errors(third), []); assert.equal(Object.keys(third.root.nodes.scenes!.machine!.states).length, 3);
  // Taken away again, its puck UI does not lie over the other scenes: it waits, and that is told.
  const gone = ok(q, [{ do: 'removeState', machine: { graph: 'root', node: 'scenes' }, id: 'room' }, { do: 'removeNode', graph: 'root', id: 'room' }]); assert.equal(gone.root.nodes[my]!.during, 'room'); assert.ok(errors(gone).some(t => /never seen.*no such block/.test(t)));
});
test('one block of it, a screen that is not here, a block that no state plays', () => {
  const p = piece('House', 'assets/a.png'), one = fine(bringProject(p, piece('Room', 'assets/b.png'), { only: 'card', play: null })), q = ok(p, one.edits); assert.deepEqual([q.root.nodes[one.node]!.use, Object.keys(q.blocks).length, one.pucks, one.files], ['block:card_2', 2, [], []]);
  const other = piece('Room', 'assets/b.png', 'Ceiling'); other.room.outputs.x = { kind: 'screen', name: 'Floor', width: 800, height: 600 }; other.root.nodes.floor = n('artlux/screen@1', 900, { set: { Output: 'x' } }); other.root.wires.push(...wires('film.Picture > floor.Picture'));
  const two = structuredClone(p); two.room.outputs.v = { kind: 'screen', name: 'Side', width: 800, height: 600 }; two.root.nodes.side = n('artlux/screen@1', 900, { set: { Output: 'v' } }); const r = fine(bringProject(two, other)); assert.equal(r.notes.filter(t => /^NOT WIRED.*no such screen/.test(t)).length, 2, r.notes.join('\n'));
  assert.ok(r.notes.some(t => /Table\.Background shows .* already.*Make a scene of that first/.test(t)), r.notes.join('\n'));
  assert.match((bringProject(p, piece('R', 'x'), { only: 'nope' }) as { reason: string }).reason, /no block "nope".*card/); const empty = { ...p, root: { nodes: {}, wires: [] } }; assert.match((bringProject(p, empty) as { reason: string }).reason, /Nothing stands/);
  const scenes = ok(p, fine(makeScene(p, 'House')).edits); assert.match((bringProject(empty, scenes) as { reason: string }).reason, /several scenes.*one by one: its blocks house/); const s = fine(bringProject(p, scenes, { only: 'house' })), z = ok(p, s.edits); assert.equal(s.pucks.length, 1); assert.equal(z.root.nodes[s.pucks[0]!]!.during, s.node); assert.deepEqual(errors(z), []);
});
test('While, by hand: only a block that stands beside it, and a clear word when it is gone', () => {
  const p = piece('House', 'assets/a.png'); const r = applyEdits(p, [{ do: 'setPuck', graph: 'root', id: 'menu', puck: 1, during: 'film' }], pins); assert.ok(!r.ok); assert.match(r.reason, /comes and goes with a block/);
  const q = ok(p, [{ do: 'setPuck', graph: 'root', id: 'menu', puck: 1, during: 'card' }]); assert.equal(q.root.nodes.menu!.during, 'card'); assert.equal(ok(q, [{ do: 'setPuck', graph: 'root', id: 'menu', puck: 1 }]).root.nodes.menu!.during, 'card'); assert.equal(ok(q, [{ do: 'setPuck', graph: 'root', id: 'menu', puck: 1, during: null }]).root.nodes.menu!.during, undefined);
  const broken = structuredClone(q); broken.root.nodes.menu!.during = 'gone'; assert.ok(errors(broken).some(t => /never seen.*no such block/.test(t)));
  const twice = ok(q, [{ do: 'addNode', graph: 'root', id: 'b', node: n('puck:menu', 0, { puck: 1 }) }]); assert.deepEqual(errors(twice).filter(t => /both the page/.test(t)), []); const clash = ok(twice, [{ do: 'setPuck', graph: 'root', id: 'b', puck: 1, during: 'card' }]); assert.ok(errors(clash).some(t => /both the page of puck 1 while "Card" plays/.test(t)), errors(clash).join('\n'));
});
test('what reads from the scenes, or feeds one of them, cannot become a scene: said, and nothing is made', () => {
  const p = ok(piece('House', 'assets/a.png'), fine(makeScene(piece('House', 'assets/a.png'), 'House')).edits), from = p.root.wires.find(w => w.to[0] === 'menu-later')!.from, q = ok(p, [{ do: 'addNode', graph: 'root', id: 'reader', node: n('block:card') }, { do: 'connect', graph: 'root', from, to: ['reader', 'Words'] }]);
  const feeds = ok(p, [{ do: 'addNode', graph: 'root', id: 'teller', node: n('block:card') }, { do: 'connect', graph: 'root', from: ['teller', 'Words'], to: ['house', 'Words'] }]);
  assert.deepEqual([errors(q), errors(feeds), from[0]], [[], [], 'scenes']);
  for (const x of [q, feeds]) assert.match((makeScene(x, 'Next') as { reason: string }).reason ?? 'made', /feed each other in a loop/);
});
