import { test } from 'node:test';
import assert from 'node:assert/strict';
import { areaDefault, areaMap } from '@artlux/ix-contracts';
import type { Project } from '@artlux/ix-contracts';
import { floorAndWall, foldedArea, folds, grabs, gridLines, groups, nearest, noFold, oneOfAPicture, pulled, seams, surfaceLine, surfaceName, written, zoneNodes, zonesOf } from '../src/sensor.ts';

const legs = (x: number, y: number) => [{ x: x - 0.1, y }, { x: x + 0.1, y }];
test('dots near one another are one person, also in a row; 0 joins nothing', () => {
  assert.deepEqual(groups([...legs(0, 0), ...legs(3, 1)], 0.8).map(p => [+p.x.toFixed(2), +p.y.toFixed(2)]), [[0, 0], [3, 1]]);
  assert.equal(groups([0, 0.5, 1, 1.5].map(x => ({ x, y: 0 })), 0.6).length, 1);
  assert.equal(groups(legs(0, 0), 0).length, 2); assert.equal(groups([], 0.8).length, 0);
});
test('the line of a surface says how to set the radius', () => {
  const s = { surface: 'FLOOR', width: 6.4, height: 3.6, dots: [...legs(0, 0), ...legs(3, 1)] };
  assert.equal(surfaceLine(s, 0.8), '6.4 × 3.6 m · 4 dots → 2 people · nearest pair 0.20 m, joined below 0.80 m');
  assert.equal(surfaceLine({ ...s, dots: [{ x: 0, y: 0 }] }, 0.8), '6.4 × 3.6 m · 1 dot → 1 person'); assert.equal(nearest([]), null);
});

test('the two surfaces of the room have names for people, and the wall counts hands', () => {
  assert.deepEqual(['SOL', 'MUR', 'DOOR'].map(surfaceName), ['Floor (SOL)', 'Wall (MUR)', 'DOOR']);
  assert.equal(surfaceLine({ surface: 'MUR', width: 5.824999809265137, height: 3.125, dots: legs(0, 0) }, 0.8, true), '5.825 × 3.125 m · 2 dots → 2 hands');
});
test('Floor and wall: by numbers in the heard size or the usual one; one screen takes only the floor', () => {
  const two = floorAndWall(['l', 'r'], [{ surface: 'MUR', width: 4, height: 2 }]);
  assert.deepEqual(two.map(a => [a.name, a.kind, a.from, a.screens, (a.place as { width: number }).width]), [['Floor', 'people', 'SOL', ['l'], 5.825], ['Wall', 'touch', 'MUR', ['r'], 4]]);
  assert.deepEqual(floorAndWall(['l'], []).map(a => a.name), ['Floor']);
});

const node = (use: string, more: object = {}) => ({ use, at: [0, 0], ...more });
const project = (nodes: object, wires: [string, string][], outputs: object = {}) => ({ name: 'P', blocks: {}, pucks: {}, channels: {}, room: { outputs }, root: { nodes, wires: wires.map(([a, b]) => ({ from: a.split('.'), to: b.split('.') })) } }) as unknown as Project;
test('the zones of an area: those that its People feed; a wired one is shown and not written', () => {
  const p = project({ who: node('artlux/people@1', { set: { Where: 'Floor' } }), other: node('artlux/people@1', { set: { Where: 'Wall' } }), r: node('artlux/number@1'),
    a: node('artlux/hit-zone@1', { in: { 'Zone At': { value: [{ x: 0, y: 0 }, { x: 500, y: 0 }] }, Width: { value: 300 } } }), b: node('artlux/hit-zone@1'), c: node('artlux/hit-zone@1') },
  [['who.Points', 'a.Points'], ['other.Points', 'b.Points'], ['who.Points', 'c.Points'], ['r.Value', 'c.Width']]);
  const l = zoneNodes(p, 'Floor', true); assert.deepEqual(l.map(z => z.node), ['a', 'c']);
  const [a, c] = l as [typeof l[0], typeof l[0]];
  assert.equal(c.width, null); assert.ok(c.from);
  const zones = zonesOf(a, a.at, a.width, a.height); assert.deepEqual(zones.map(z => [z.at.x, z.w]), [[0, 300], [500, 300]]);
  assert.equal(grabs(zones[0]!, true, { x: 0, y: 0 }, 10), 'move'); assert.equal(grabs(zones[0]!, true, { x: 148, y: 0 }, 10), 'size'); assert.equal(grabs(zones[0]!, true, { x: 200, y: 0 }, 10), null);
  const moved = pulled(zones[1]!, true, 'move', { x: 500, y: 0 }, { x: 510, y: 20 });
  assert.deepEqual(written(a, 1, moved)['Zone At'], [{ x: 0, y: 0 }, { x: 510, y: 20 }]);
  assert.equal(pulled(zones[0]!, true, 'size', { x: 150, y: 0 }, { x: 200, y: 0 }).w, 400);
});
test('one picture over two screens: which screens, and where it is cut', () => {
  const screen = (part: number[]) => ({ kind: 'screen', name: 'S', width: 1920, height: 1080, pieces: [{ name: 'p', part }] });
  const p = project({ o1: node('artlux/screen@1', { set: { Output: 'l' } }), o2: node('artlux/screen@1', { set: { Output: 'r' } }), sheet: node('artlux/renderer-2d@1') },
    [['sheet.Picture', 'o1.Picture'], ['sheet.Picture', 'o2.Picture']], { l: screen([0, 0, 0.5, 1]), r: screen([0.5, 0, 0.5, 1]) });
  assert.deepEqual(oneOfAPicture(p), [['l', 'r']]); assert.deepEqual(seams(p, ['l', 'r']), [0.5]); assert.deepEqual(seams(p, ['l']), []);
});
test('the grid has a line on every metre, as the area lays it into the picture', () => {
  const map = areaMap(areaDefault(['l'], { width: 4, height: 2 }), { width: 2000, height: 1000 })!;
  const g = gridLines(map, { width: 2000, height: 1000 });
  assert.equal(g.lines.length, 5 + 3);
  const zero = g.labels.find(l => l.text === '0 0')!.at; assert.ok(Math.abs(zero[0] - 0.5) < 1e-6 && Math.abs(zero[1] - 0.5) < 1e-6);
});
test('one picture from floor and wall: in the heard size or both halves in the usual one, and the wall at the top', () => {
  const a = foldedArea(['l', 'r'], []);
  assert.deepEqual([a.name, a.kind, a.from, a.screens, (a.place as { width: number }).width, (a.place as { height: number }).height], ['Floor and wall', 'people', 'SOL_MUR', ['l', 'r'], 5.825, 6.25]);
  assert.equal((foldedArea(['l', 'r'], [{ surface: 'SOL_MUR', width: 4, height: 5 }]).place as { height: number }).height, 5);
  const map = areaMap(a, { width: 1920, height: 2160 })!;
  // The far half of the surface is the wall: up in the picture. The middle of the surface is the fold.
  assert.ok(Math.abs(map.to(0, 1.5625)[1] + 250) < 1e-6 && Math.abs(map.to(0, -1.5625)[1] - 250) < 1e-6 && Math.abs(map.to(0, 0)[1]) < 1e-6);
  assert.equal(surfaceName('SOL_MUR'), 'Floor and wall (SOL_MUR)');
});
test('a tracking program without the third surface is told so; nothing heard says nothing', () => {
  assert.equal(noFold([]), null); assert.equal(noFold([{ surface: 'SOL' }, { surface: 'SOL_MUR' }]), null);
  assert.equal(noFold([{ surface: 'SOL' }, { surface: 'MUR' }]), 'Your tracking program does not send SOL_MUR. Take two pictures.');
});
test('a folded picture is cut across, and its zones are those of its area', () => {
  const screen = (part: number[]) => ({ kind: 'screen', name: 'S', width: 1920, height: 1080, pieces: [{ name: 'p', part }] });
  const p = project({ t: node('artlux/trigger-zone@1', { set: { Where: 'Floor and wall' } }), who: node('artlux/people@1', { set: { Where: 'Floor and wall' } }), h: node('artlux/hit-zone@1') }, [['who.Points', 'h.Points']], { l: screen([0, 0.5, 1, 0.5]), r: screen([0, 0, 1, 0.5]) });
  assert.deepEqual(folds(p, ['l', 'r']), [0.5]); assert.deepEqual(seams(p, ['l', 'r']), []);
  assert.deepEqual(zoneNodes(p, 'Floor and wall', false).map(z => z.node), ['t', 'h']);
});

