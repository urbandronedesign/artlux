// The areas of the room: in the file, in an edit, in the check, in undo, and with a saved mapping.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { libraryPins } from '@artlux/ix-contracts';
import type { Edit, Id, Output, Project, RoomArea } from '@artlux/ix-contracts';
import { applyEdits, checkProject, createHistory, did, keepMapping, mappingNow, mappingWould, openProject, redo, savedFrom, savedText, saveProject, takeMapping, undo } from '../src/index.ts';

const screen = (name: string): Output => ({ kind: 'screen', name, width: 1920, height: 1080 });
const project = (outputs: Record<Id, Output>, wires: [Id, Id][] = []): Project => ({ format: 1, name: 'P', blocks: {}, pucks: {}, channels: {}, room: { format: 1, outputs },
  root: { nodes: { one: { use: 'artlux/timeline@1', at: [0, 0] }, two: { use: 'artlux/timeline@1', at: [0, 200] }, ...Object.fromEntries(Object.keys(outputs).filter(id => outputs[id]!.kind === 'screen').map((id, i) => [`on-${id}`, { use: 'artlux/screen@1', at: [300, i * 200] as [number, number], set: { Output: id } }])) }, wires: wires.map(([from, id]) => ({ from: [from, 'Picture'], to: [`on-${id}`, 'Picture'] })) } });
const floor = (more: Partial<RoomArea> = {}): RoomArea => ({ name: 'Floor', from: 'ground', kind: 'people', screens: ['left', 'right'], place: { by: 'marks', floor: [[-2, 1], [2, 1], [2, -1], [-2, -1]], picture: [[0.1, 0.1], [0.9, 0.1], [0.9, 0.9], [0.1, 0.9]] }, smooth: 0.5, ...more });
const set = (area = floor(), id = 'floor'): Edit => ({ do: 'setArea', id, area });
const go = (p: Project, ...e: Edit[]): Project => { const r = applyEdits(p, e, libraryPins); if (!r.ok) assert.fail(r.reason); return r.project; };
const no = (p: Project, ...e: Edit[]): string => { const r = applyEdits(p, e, libraryPins); assert.ok(!r.ok, JSON.stringify(e)); return r.reason; };
const said = (p: Project) => checkProject(p, libraryPins).filter(x => /area/i.test(x.text)).map(x => `${x.level}: ${x.text}`);
const two = () => project({ left: screen('Left'), right: screen('Right') });
const room = (p: Project) => saveProject(p)['room.json']!;

test('a project without areas has the file as ever, also after the last one went; with one it comes back the same', () => {
  const old = room(two());
  assert.ok(!old.includes('areas'));
  const opened = openProject(saveProject(two())); assert.ok(opened.ok); assert.equal(room(opened.project), old); assert.ok(!('areas' in opened.project.room));
  const p = go(two(), set(), set(floor({ name: 'Wall', screens: ['left'], place: { by: 'numbers', width: 4, height: 3, x: 0, y: 2, turn: 270, mirror: true } }), 'wall')), r = openProject(saveProject(p));
  assert.ok(r.ok); assert.deepEqual(r.project.room, p.room); assert.deepEqual(saveProject(r.project), saveProject(p));
  assert.equal(room(go(p, { do: 'removeArea', id: 'floor' }, { do: 'removeArea', id: 'wall' })), old);
});
test('an edit refuses bad marks, a second one of the name, a screen that is none, and a typing mistake', () => {
  const place = floor().place as Extract<RoomArea['place'], { by: 'marks' }>;
  assert.match(no(two(), set(floor({ place: { ...place, floor: [[0, 0], [1, 0], [2, 0], [0, 1]] } }))), /in a line/);
  assert.match(no(go(two(), set()), set(floor(), 'more')), /already named "Floor"/);
  assert.match(no(two(), set(floor({ screens: ['ghost'] }))), /no screen "ghost"/);
  assert.match(no(two(), set(floor({ screens: ['left', 'left'] }))), /twice/);
  assert.match(no(two(), set({ ...floor(), smoth: 1 } as never)), /smoth/);
  assert.match(no(two(), set(floor({ kind: 'hands' as never }))), /kind/);
  assert.match(no(two(), { do: 'removeArea', id: 'floor' }), /no area/);
});
test('a screen that is renamed keeps its area; one that is removed leaves it, and the marks stay', () => {
  const p = go(two(), set()), named = go(p, { do: 'setOutput', id: 'left', output: screen('Front') });
  assert.deepEqual(named.room.areas, p.room.areas);
  const less = go(project({ left: screen('Left'), right: screen('Right') }), set(), { do: 'removeNode', graph: 'root', id: 'on-left' }, { do: 'removeOutput', id: 'left' });
  assert.deepEqual(less.room.areas!.floor, floor({ screens: ['right'] }));
  assert.deepEqual(said(go(less, { do: 'removeNode', graph: 'root', id: 'on-right' }, { do: 'removeOutput', id: 'right' })), ['warning: The area "Floor" lies on no screen']);
});
test('the check: two of one name, bad marks, a screen that is not there, two pictures', () => {
  const by = (areas: Record<Id, RoomArea>, p = two()): Project => ({ ...p, room: { ...p.room, areas } });
  assert.deepEqual(said(by({ a: floor() })), []);
  assert.deepEqual(said(by({ a: floor({ kind: 'touch' }) })), []);
  const all = said(by({ a: floor({ screens: ['ghost'] }), b: floor({ place: { by: 'marks', floor: [[0, 0], [1, 0], [2, 0], [0, 1]], picture: [[0, 0], [1, 0], [1, 1], [0, 1]] } }) })).join('\n');
  for (const want of [/error: Two areas are named "Floor"/, /error: The area "Floor": Three of the marks are in a line/, /error: The area "Floor" lies on a screen that is not in the room \("ghost"\)/]) assert.match(all, want);
  const outputs = { left: screen('Left'), right: screen('Right') };
  assert.deepEqual(said(by({ a: floor() }, project(outputs, [['one', 'left'], ['one', 'right']]))), []);
  assert.deepEqual(said(by({ a: floor() }, project(outputs, [['one', 'left']]))), []);
  assert.deepEqual(said(by({ a: floor() }, project(outputs, [['one', 'left'], ['two', 'right']]))), ['warning: The area "Floor" lies on two screens that show different pictures']);
});
test('undo and redo', () => {
  const a = two(), b = go(a, set()), h = did(createHistory(a), b);
  assert.equal(undo(h).now, a); assert.equal(redo(undo(h)).now, b);
});
test('a saved mapping carries the areas of its screens, and brings them back', () => {
  const p = go(two(), set()), m = takeMapping(p.room, { id: 'hall', name: 'Hall', at: '2026-01-01T10:00:00.000Z' })!;
  assert.deepEqual(m.areas, { floor: floor() });
  assert.ok(!('areas' in takeMapping(two().room, m)!));
  const kept = go(p, { do: 'setMapping', id: 'hall', mapping: m }, { do: 'useMapping', id: 'hall' });
  assert.equal(mappingNow(kept)!.changed, false);
  // Walked again: the mapping in use is changed, and Use brings the old marks back under the name the area has now.
  const walked = go(kept, set(floor({ name: 'Ground', smooth: 0.9 })));
  assert.equal(mappingNow(walked)!.changed, true);
  const back = go(walked, { do: 'useMapping', id: 'hall' });
  assert.deepEqual(back.room.areas, { floor: floor({ name: 'Ground' }) });
  assert.deepEqual(mappingWould(walked, back, m, { left: 'left', right: 'right' }).rows.map(r => r.says), [['another area'], ['another area']]);
  // On other screens of the same names, in a room that has none yet.
  const there = go(project({ l: screen('Left'), r: screen('Right') }), { do: 'setMapping', id: 'hall', mapping: m }, { do: 'useMapping', id: 'hall' });
  assert.deepEqual(there.room.areas, { floor: floor({ screens: ['l', 'r'] }) });
  // Half of its picture is missing there: the area stays out.
  const half = go(project({ l: screen('Left') }), { do: 'setMapping', id: 'hall', mapping: m }, { do: 'useMapping', id: 'hall' });
  assert.ok(!('areas' in half.room));
  // Kept again from that smaller room, what was laid elsewhere stays.
  assert.deepEqual(keepMapping(half, m, m)!.mapping.areas, { floor: floor({ screens: ['l', 'right'] }) });
  // Project files and the file for another PC.
  const again = openProject(saveProject(kept)); assert.ok(again.ok); assert.deepEqual(again.project.mappings, kept.mappings);
  const file = savedFrom('hall.json', savedText(m, {})); assert.ok(file.ok, file.ok ? '' : file.reason); assert.deepEqual(file.mapping.areas, m.areas);
  const bad = savedFrom('x', savedText({ ...m, areas: { floor: floor({ smooth: 7 }) } }, {})); assert.ok(!bad.ok); assert.match(bad.reason, /Smooth/);
});
test('a People node that names an area which is gone is said at the node', () => {
  const p = go(two(), set()), who: Edit = { do: 'addNode', graph: 'root', id: 'who', node: { use: 'artlux/people@1', set: { Where: 'Floor' }, at: [0, 600] } }, named = go(p, who);
  assert.deepEqual(said(named), []);
  const gone = go(named, { do: 'removeArea', id: 'floor' }); assert.deepEqual(said(gone), [], 'without any area the first one is heard under the name Floor');
  const wall = go(gone, set(floor({ name: 'Wall' }), 'wall')), found = checkProject(wall, libraryPins).find(x => /watches the area/.test(x.text))!;
  assert.match(found.text, /"Floor", and the room has no area of that name/); assert.equal(found.node, 'who');
  // Hands on a wall can be tried before there is any area: the name that *Floor and wall* gives is heard then. With another area in the room it is a name that is missing.
  const hands = go(p, { ...who, node: { use: 'artlux/people@1', set: { Where: 'Wall' }, at: [0, 600] } });
  assert.deepEqual(said(go(hands, { do: 'removeArea', id: 'floor' })), []); assert.equal(said(hands).length, 1);
  // A wall for hands is watched like a floor.
  assert.deepEqual(checkProject(go(named, set(floor({ name: 'Floor', kind: 'touch' }))), libraryPins).filter(x => /watches the area/.test(x.text)), []);
});
