// TriggerZone: the waits are those of the zones of ArtLux Show, so both get the same made-up walks and must say the same in each image.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import path from 'node:path';
import { before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import type { FrameIn, NumberedPeople, Value } from '@artlux/ix-contracts';
import { chan, n, play, project, random, visit, wires } from './help.ts';

const ZONE = 'trigger-zone', HIGH = 3.6;
type Who = [id: number, x: number, y: number];
/** Places in units of the picture, told as metres of a floor, as the sensor tells them. */
const floor = (l: Who[], more: Partial<NumberedPeople[string]> = {}): NumberedPeople => ({ Floor: { width: 6.4, height: HIGH, heard: true, people: l.map(([id, x, y]) => ({ id, x: x * HIGH / 1000, y: y * HIGH / 1000, speed: 0, direction: 0, since: 0 })), ...more } });
const piece = (set: Record<string, Value> = {}, values: Record<string, Value> = {}) => project({ z: n(ZONE, { set, in: Object.fromEntries(Object.entries(values).map(([k, value]) => [k, { value }])) }) });
/** `said(t)`: what the room tells in the image at `t`. Returns what the node gave and fired, image by image. */
function run(p: ReturnType<typeof piece>, times: number[], said: (t: number) => Pick<FrameIn, 'people' | 'resumed'>, save = false) {
  const r = play(p, visit(), times, { said: said as never, save });
  return { ...r, at: (i: number) => r.frames[i]!.values['0/z']!, fired: r.fired.map(f => `${f.pin} ${f.t}`), problem: () => r.problems.find(x => x.node === 'z')?.text };
}
/** Whole ms, so that the clock of both is exact: 60 images a second. */
const images = (ms: number): number[] => Array.from({ length: Math.round(ms * 0.06) }, (_, k) => Math.round((k + 1) * 1000 / 60));

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let zones: any;
before(async () => {
  const entry = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../../plugins/lidar-tracking/src/zones.ts');
  const { build } = createRequire(import.meta.url)('esbuild') as { build(o: object): Promise<{ outputFiles: { text: string }[] }> }, r = await build({ entryPoints: [entry], bundle: true, write: false, format: 'cjs', platform: 'node', target: 'es2022', logLevel: 'silent' });
  const m = { exports: {} }; new Function('module', 'exports', r.outputFiles[0]!.text)(m, m.exports); zones = m.exports;
});

/** Three who step in and out of the middle at random, some for one image, some for seconds. */
function walk(seed: number, ms: number): (t: number) => Who[] {
  const rnd = random(seed), who = [1, 2, 3].map(id => { const turns: number[] = []; for (let t = 300 + rnd() * 2000; t < ms;) { turns.push(t); t += rnd() < 0.4 ? 10 + rnd() * 150 : 200 + rnd() * 3000; } return { id, turns }; });
  return t => who.map(({ id, turns }): Who => [id, turns.filter(x => x <= t).length % 2 ? id * 20 : 900, 0]);
}
/** Both, image by image. Returns how often Inside went on, so that a walk that does nothing is seen. */
function same(at: (t: number) => Who[], times: number[], set: { need: number; inAfter: number; outAfter: number; stay: number; empty: number }): { comes: number; stays: number; long: number } {
  zones.reset(); let now: Who[] = [];
  zones.setSurfaceLookup(() => ({ available: () => true, points: () => now.map(([id, x, y]) => ({ u: x, v: y, person: String(id) })) }));
  zones.configure([{ id: 'z', name: 'Zone', surface: 's', u0: -200, v0: -200, u1: 200, v1: 200, minBlobs: set.need, enterSec: set.inAfter, exitSec: set.outAfter }]);
  const r = run(piece({}, { 'People Needed': set.need, 'In After': set.inAfter, 'Out After': set.outAfter, 'Stay For': set.stay, 'Empty For': set.empty }), times, t => ({ people: floor(at(t)) }));
  let enter = 0, exit = 0, stays = 0, long = 0; const said = new Set(r.fired);
  times.forEach((t, i) => {
    now = at(t); zones.evaluate(t);
    const s = zones.getState('z'), v = r.at(i), where = `${JSON.stringify(set)} at ${t} ms`;
    const stay = s.occupied && !!s.occupiedSinceMs && (t - s.occupiedSinceMs) / 1000 >= set.stay, longEmpty = !s.occupied && !!s.emptySinceMs && (t - s.emptySinceMs) / 1000 >= set.empty;
    assert.deepEqual([v.Count, v.Inside, v.Stays, v['Long Empty'], said.has(`Comes ${t}`), said.has(`Goes ${t}`)], [s.count, s.occupied, stay, longEmpty, s.enterSeq > enter, s.exitSeq > exit], where);
    enter = s.enterSeq; exit = s.exitSeq; stays += Number(stay); long += Number(longEmpty);
  });
  zones.setSurfaceLookup(null);
  return { comes: enter, stays, long };
}

test('the same as the zones of Show: flicker, waits, occupied for, empty for, two people needed', () => {
  const times = images(40_000);
  let comes = 0, stays = 0, long = 0, seed = 1;
  for (const need of [1, 2]) for (const [inAfter, outAfter] of [[0, 0], [0.2, 0.5], [1, 0], [0, 2], [1.5, 0.3]] as const) for (const [stay, empty] of [[0, 0], [1, 2]] as const) {
    const r = same(walk(seed++, 40_000), times, { need, inAfter, outAfter, stay, empty }); comes += r.comes; stays += r.stays; long += r.long;
  }
  assert.ok(comes > 100 && stays > 1000 && long > 1000, `the walks do something: ${comes} ${stays} ${long}`);
});
test('two who hand over do not end it, a gap longer than Out After does', () => {
  const at = (t: number): Who[] => (t < 1000 ? [] : t < 3000 ? [[1, 0, 0]] : t < 3400 ? [] : t < 5000 ? [[2, 0, 0]] : t < 6000 ? [] : [[2, 0, 0]]);
  assert.equal(same(at, images(8000), { need: 1, inAfter: 0.2, outAfter: 0.5, stay: 3, empty: 1 }).comes, 2);
});

test('who is there at the start is inside at once and quiet; Time begins there', () => {
  const r = run(piece(), images(6000), () => ({ people: floor([[1, 0, 0]]) }));
  assert.deepEqual([r.at(0).Inside, r.at(0).Stays, r.at(0).Time, r.at(0).Count], [true, false, 0, 1]); assert.deepEqual(r.fired, []);
  assert.equal(r.at(-1 + images(6000).length).Stays, true, 'after Stay For');
});
test('a zone where nobody ever was is Long Empty in its time, also without a sensor', () => {
  const t = images(6000);
  for (const people of [floor([]), floor([[1, 0, 0]], { heard: false }), {}]) {
    const r = run(piece(), t, () => ({ people }));
    assert.deepEqual([r.at(0).Empty, r.at(0)['Long Empty'], r.at(t.length - 1)['Long Empty']], [true, false, true]);
    assert.equal(t.findIndex((_, i) => r.at(i)['Long Empty']), t.findIndex(x => x - t[0]! >= 5000), 'exact to the image'); assert.deepEqual(r.fired, []); assert.equal(!!r.problem(), people.Floor?.heard !== true, r.problem());
  }
});
test('the first word of the sensor is quiet: who is there did not come now', () => {
  const r = run(piece(), images(2000), t => ({ people: floor([[1, 0, 0]], { heard: t > 500 }) }));
  assert.deepEqual(r.fired, []); assert.equal(r.frames.at(-1)!.values['0/z']!.Inside, true);
});
test('a sensor that goes silent: Goes after Out After, then Long Empty', () => {
  const t = images(9000), r = run(piece(), t, x => ({ people: floor([[1, 0, 0]], { heard: x < 2000 }) }));
  const went = t.find((x, i) => i && !r.at(i).Inside)!; assert.ok(went >= 2400 && went <= 2520, `${went}`); assert.deepEqual(r.fired, [`Goes ${went}`]);
  assert.equal(r.at(t.length - 1)['Long Empty'], true);
});
test('off is not empty: all off and no Goes; on again it is like new', () => {
  const p = project({ z: n(ZONE), on: n('greater', { in: { B: { value: 0 } } }) });
  p.channels = { c: chan() }; p.root.nodes.c = n('channel', { set: { Channel: 'c' } }); delete p.root.nodes.on; p.root.wires = wires('c.Value > z.Enabled');
  const t = images(3000), r = play(p, x => visit([], { channels: { c: x > 1000 && x < 2000 ? 0 : 1 } }), t, { said: () => ({ people: floor([[1, 0, 0]]) }) as never });
  const off = r.frames[t.findIndex(x => x > 1500)]!.values['0/z']!;
  assert.deepEqual([off.Inside, off.Empty, off['Long Empty'], off.Count, off.Time, off['Empty Time']], [false, false, false, 0, 0, 0]);
  assert.deepEqual(r.fired.filter(f => f.node === 'z'), []); const again = r.frames[t.findIndex(x => x >= 2000)]!.values['0/z']!; assert.deepEqual([again.Inside, again.Time], [true, 0]);
});
test('after a restart, and with a kept visit: quiet, and Time begins again', () => {
  const t = images(4000), back = t.find(x => x >= 2000)!;
  const r = run(piece(), t, x => ({ people: floor(x < 500 ? [] : [[1, 0, 0]]), ...(x === back && { resumed: true }) }), true);
  assert.equal(r.fired.length, 1, 'only the first coming'); const v = r.at(t.indexOf(back)); assert.deepEqual([v.Inside, v.Time], [true, 0]);
});
test('a rectangle and a circle; a list on At is one place; the edge counts', () => {
  const corner: Who[] = [[1, 190, 190]], inside = (set: Record<string, Value>, values: Record<string, Value> = {}, who = corner) => run(piece(set, values), images(100), () => ({ people: floor(who) })).at(0).Count;
  assert.equal(inside({}), 1); assert.equal(inside({ Shape: 'Circle' }), 0); assert.equal(inside({ Shape: 'Circle' }, {}, [[1, 199, 0]]), 1);
  assert.equal(inside({}, { Height: 100 }), 0); assert.equal(inside({}, { At: { x: 500, y: 190 }, Width: 700 }), 1);
  const r = run(piece({}, { At: [{ x: 600, y: 0 }, { x: 190, y: 190 }] }), images(100), () => ({ people: floor(corner) }));
  assert.equal(r.at(0).Count, 0, 'the first of the list'); assert.match(r.problem()!, /For many places take HitZone/);
});
test('Where names a wall: it counts hands there, and only there', () => {
  const room: NumberedPeople = { ...floor([]), Wall: { ...floor([[1, 0, 0], [2, 50, 50]]).Floor!, touch: true } };
  assert.equal(run(piece({ Where: 'Wall' }), images(100), () => ({ people: room })).at(0).Count, 2);
  assert.equal(run(piece(), images(100), () => ({ people: room })).at(0).Count, 0, 'empty Where is the floor');
});
