// The zones of the page *Sensor*: those of TriggerZone, a HitZone behind any node of the sensor that gives Points, and the button *+ Zone*.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HEARS_SENSOR, libraryPins } from '@artlux/ix-contracts';
import type { Project } from '@artlux/ix-contracts';
import { applyEdits } from '@artlux/ix-project';
import { newZone, pulled, written, zoneNodes, zonesOf } from '../src/sensor.ts';

const node = (use: string, more: object = {}) => ({ use, at: [0, 0], ...more });
const project = (nodes: object, wires: [string, string][] = []) => ({ format: 1, name: 'P', blocks: {}, pucks: {}, channels: {}, room: { format: 1, outputs: {} }, root: { nodes, wires: wires.map(([a, b]) => ({ from: a.split('.'), to: b.split('.') })) } }) as unknown as Project;
const names = (p: Project, area: string, floor: boolean, wall = false) => zoneNodes(p, area, floor, wall).map(z => z.node);

test('a TriggerZone stands on its area: empty is the first floor, a wall is named, and it is one place', () => {
  const p = project({ a: node('artlux/trigger-zone@1'), b: node('artlux/trigger-zone@1', { set: { Where: 'Wall', Shape: 'Circle' }, in: { At: { value: [{ x: 100, y: 0 }, { x: 300, y: 0 }] }, Width: { value: 250 } } }) });
  assert.deepEqual(names(p, 'Floor', true), ['a']); assert.deepEqual(names(p, 'Wall', false, true), ['b'], 'the zone of a wall is on the wall only');
  const [a] = zoneNodes(p, 'Floor', true), [b] = zoneNodes(p, 'Wall', false, true);
  assert.deepEqual(zonesOf(a!, a!.at, a!.width, a!.height), [{ at: { x: 0, y: 0 }, w: 400, h: 400 }]);
  assert.deepEqual(zonesOf(b!, b!.at, b!.width, b!.height), [{ at: { x: 100, y: 0 }, w: 250, h: 250 }]);
  const moved = written(a!, 0, pulled(zonesOf(a!, a!.at, a!.width, a!.height)[0]!, false, 'move', { x: 0, y: 0 }, { x: 40, y: 60 }));
  assert.deepEqual(moved, { At: { x: 40, y: 60 }, Width: 400, Height: 400 });
});
test('a rectangle keeps the side that was not pulled; a corner takes both', () => {
  const z = { at: { x: 0, y: 0 }, w: 400, h: 200 };
  assert.deepEqual(pulled(z, false, 'size', { x: 200, y: 10 }, { x: 260, y: 40 }), { ...z, w: 520 });
  assert.deepEqual(pulled(z, false, 'size', { x: -30, y: -100 }, { x: -30, y: -150 }), { ...z, h: 300 });
  assert.deepEqual(pulled(z, false, 'size', { x: 200, y: 100 }, { x: 150, y: 120 }), { ...z, w: 300, h: 240 });
});
test('a wired At is shown and not written', () => {
  const p = project({ n: node('artlux/point-join@1'), a: node('artlux/trigger-zone@1') }, [['n.Point', 'a.At']]), [a] = zoneNodes(p, 'Floor', true);
  assert.ok(a!.from); assert.equal(a!.at, null); assert.equal(written(a!, 0, { at: { x: 1, y: 1 }, w: 400, h: 400 }).At, undefined);
});
test('a HitZone behind any node of the sensor that gives Points; only the wire from Points', () => {
  // As the other nodes of the category will be.
  (HEARS_SENSOR as Set<string>).add('artlux/hands@1');
  const p = project({ who: node('artlux/people@1'), hands: node('artlux/hands@1'), a: node('artlux/hit-zone@1'), b: node('artlux/hit-zone@1'), c: node('artlux/hit-zone@1') },
    [['who.Points', 'a.Points'], ['hands.Points', 'b.Points'], ['who.Speed', 'c.Points']]);
  assert.deepEqual(names(p, 'Floor', true), ['a']); assert.deepEqual(names(p, 'Wall', false, true), ['b'], 'the first wall is what hands mean');
  (HEARS_SENSOR as Set<string>).delete('artlux/hands@1');
});
test('+ Zone: a new node on the canvas, on this area, one edit', () => {
  const p = project({ a: node('artlux/trigger-zone@1', { name: 'Zone' }) }), put = (area: string, empty: boolean) => { const r = applyEdits(p, [newZone(p, area, empty, libraryPins)], libraryPins); assert.ok(r.ok); return Object.entries(r.project.root.nodes).find(([id]) => id !== 'a')![1]; };
  const floor = put('Floor', true); assert.equal(floor.use, 'artlux/trigger-zone@1'); assert.equal(floor.name, 'Zone 2'); assert.equal(floor.set, undefined); assert.ok(floor.at[1] > 100, 'under what is there');
  assert.deepEqual(put('Wall', false).set, { Where: 'Wall' });
});
