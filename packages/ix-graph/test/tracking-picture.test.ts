// *TrackingPicture* in the graph: the page is told who is there when somebody moved, and only then.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hearsSensor, TRACKING_PICTURE } from '@artlux/ix-contracts';
import type { NumberedPeople, NumberedPerson, Project, Value } from '@artlux/ix-contracts';
import { drawn, evaluateFrame, nothingDrawn, registry, startFrame, wantedByRoom } from '../src/index.ts';
import type { DrawnState } from '../src/index.ts';
import { n, project, visit } from './help.ts';

const person = (id: number, x: number, y: number, more: Partial<NumberedPerson> = {}): NumberedPerson => ({ id, x, y, speed: 1, direction: 90, since: 0, ...more });
const floor = (people: NumberedPerson[], more = {}): NumberedPeople => ({ Floor: { width: 5, height: 2.5, heard: true, people, ...more } });
const alone = (set: Record<string, Value> = {}, i: Record<string, Value> = {}): Project => project({ t: n('tracking-picture', { set, in: Object.fromEntries(Object.entries(i).map(([k, value]) => [k, { value }])) }), s: n('screen', { set: { Output: 'a' } }) }, 't.Picture > s.Picture', { room: { format: 1, outputs: { a: { kind: 'screen', name: 'A', width: 1920, height: 1080 } } } });
/** One image after the other, each with who the sensor sees then: what the page is told. */
function film(p: Project, images: (NumberedPeople | undefined)[]) {
  let state = startFrame(), d: DrawnState = nothingDrawn();
  return images.map((people, k) => {
    const t = (k + 1) * 16, f = evaluateFrame(p, registry, visit(), state, { t, orders: [], pucks: [], touches: [], ...(people && { people }) }), r = drawn(f.values, { values: wantedByRoom(p, f.values) }, d, t);
    state = f.state; d = r.state;
    return { f, told: r.changed.find(c => c.node === 't')?.in['#people'] as unknown, picture: f.values['0/t']!.Picture };
  });
}

test('alone in a project it hears the sensor', () => assert.ok(hearsSensor(alone()) && alone().root.nodes.t!.use === TRACKING_PICTURE));

test('the page is told when somebody moves, and not while all stand, with the same picture all along', () => {
  const a = floor([person(1, 0, 0)]), b = floor([person(1, 0.5, 0.25, { speed: 0.5, direction: 180 })]);
  // Other objects with the same in them: a sensor makes them anew in each image.
  const r = film(alone(), [a, structuredClone(a), structuredClone(a), b, b, floor([]), floor([])]);
  assert.deepEqual(r.map(x => x.told), [[[1, 0, 0, 90, 1]], undefined, undefined, [[1, 200, 100, 180, 0.5]], undefined, [], undefined]);
  assert.ok(r.every(x => x.picture === r[0]!.picture), 'nobody who reads the picture is disturbed');
  assert.deepEqual(r[0]!.picture, { kind: 'scene', run: 0, node: 't', width: 1920, height: 1080 });
});

test('nobody, thirty and a hundred; a silent sensor is nobody, and says why; on a wall a hand has no speed', () => {
  const many = (k: number) => floor(Array.from({ length: k }, (_, i) => person(i + 1, i / 100, 0)));
  const r = film(alone(), [many(0), many(30), many(100), floor([person(1, 0, 0)], { heard: false })]);
  assert.deepEqual(r.map(x => (x.told as unknown[] | undefined)?.length), [0, 30, 100, 0]);
  assert.deepEqual(r[1]!.f.problems, []);
  assert.match(r[3]!.f.problems[0]!.text, /the sensor is silent/);
  const wall = film(alone({ Where: 'Wall' }), [{ Wall: { width: 5, height: 2.5, heard: true, touch: true, people: [person(4, 1, 0, { at: { x: 30, y: 40 } })] } }]);
  assert.deepEqual(wall[0]!.told, [[4, 30, 40, 90, 0]]);
});

test('Enabled off: no picture; its own size', () => {
  assert.equal(film(alone({}, { Enabled: false }), [floor([])])[0]!.picture, null);
  assert.deepEqual(film(alone({ Size: 'Own', Width: 640, Height: 360 }), [floor([])])[0]!.picture, { kind: 'scene', run: 0, node: 't', width: 640, height: 360 });
});
