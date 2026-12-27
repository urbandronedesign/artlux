// MakeRoom: words that stand beside their things, and stay there.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Point, Value } from '@artlux/ix-contracts';
import { boxOf, ROOM_CODE } from '../src/room.ts';
import { n, play, project, random, visit } from './help.ts';

const node = ROOM_CODE['artlux/make-room@1']! as any, p = (x: number, y: number): Point => ({ x, y });
/** The node with a memory of its own, 60 images in a second. */
function room(set: Record<string, Value> = {}) { let m = node.create({}); return (i: Record<string, Value>, dt = 1000 / 60): any => { const r = node.update({ dt }, { Radius: 50, Size: 30, Break: 0, 'Clear Radius': 0, Ratio: 16 / 9, Angle: 0, Time: 0, ...set, ...i }, m); m = r.memory; return { ...r.out, says: r.problem }; }; }
const over = (a: Point, w: number, h: number, b: Point, w2: number, h2: number): boolean => Math.abs(a.x - b.x) < (w + w2) / 2 - 1e-6 && Math.abs(a.y - b.y) < (h + h2) / 2 - 1e-6;
const hits = (a: Point, w: number, h: number, c: Point, r: number): boolean => Math.hypot(Math.max(0, Math.abs(c.x - a.x) - w / 2), Math.max(0, Math.abs(c.y - a.y) - h / 2)) < r - 1e-6;

test('below the thing when there is room, above it at the lower edge, beside it in a corner', () => {
  const r = room()({ At: p(0, 0), Text: 'Crane' }); assert.equal(r.At.x, 0); assert.ok(r.At.y > 50); assert.equal(r.Free, true); assert.equal(typeof r.Width, 'number');
  assert.ok(room()({ At: p(0, 440), Text: 'Crane' }).At.y < 390);
  for (const at of [p(880, 0), p(-880, 490), p(880, -490)]) { const q = room()({ At: at, Text: 'A long name of a thing' }); assert.ok(Math.abs(q.At.x) + q.Width / 2 <= 889, JSON.stringify(q)); assert.ok(Math.abs(q.At.y) + q.Height / 2 <= 500); assert.equal(q.Free, true); }
});
test('names of things that are close do not cover each other, a thing or the puck', () => {
  const rnd = random(4); let all = 0;
  for (let t = 0; t < 60; t++) {
    const At = Array.from({ length: 7 }, () => p((rnd() - 0.5) * 1300, (rnd() - 0.5) * 760)), Radius = At.map(() => 25 + rnd() * 50), Text = At.map((_, k) => 'Harbour crane north'.slice(0, 4 + 2 * k)), puck = p((rnd() - 0.5) * 900, (rnd() - 0.5) * 400);
    const r = room()({ At, Radius, Text, 'Keep Clear': puck, 'Clear Radius': 160 });
    r.At.forEach((a: Point, k: number) => { if (!r.Free[k]) return; all++;
      At.forEach((q, j) => { if (j !== k) assert.ok(!hits(a, r.Width[k], r.Height[k], q, Radius[j]!)); }); assert.ok(!hits(a, r.Width[k], r.Height[k], puck, 160));
      r.At.forEach((b: Point, j: number) => { if (j < k) assert.ok(!over(a, r.Width[k], r.Height[k], b, r.Width[j], r.Height[j])); }); });
  }
  assert.ok(all > 400, `${all} of 420 have a free place`);
});
test('words stay on their side while it is free, and come back only when they are far out', () => {
  const r = room(), below = r({ At: p(0, 0), Text: 'Crane' }).At, away = r({ At: p(0, 0), Text: 'Crane', 'Keep Clear': p(0, 90), 'Clear Radius': 40 }).At; assert.ok(away.y < 0, 'above');
  assert.deepEqual(r({ At: p(0, 0), Text: 'Crane' }).At, away, 'the first place is free again: no jump'); assert.notDeepEqual(below, away);
  const far = r({ At: p(0, 0), Text: 'Crane', 'Keep Clear': [p(0, 0)], 'Clear Radius': 130 }).At; assert.ok(Math.hypot(far.x, far.y) > 130);
  assert.deepEqual(r({ At: p(0, 0), Text: 'Crane' }).At, below, 'far out: back to the thing');
});
test('they go softly to another place, and with their thing without delay; one that shakes does not flicker', () => {
  const r = room({ Time: 0.4 }), a = r({ At: p(0, 0), Text: 'Crane' }).At; assert.deepEqual(r({ At: p(30, 0), Text: 'Crane' }).At, { x: a.x + 30, y: a.y });
  const full = { At: p(30, 0), Text: 'Crane', 'Keep Clear': p(30, 90), 'Clear Radius': 40 }; let last = a.y; for (let k = 0; k < 120; k++) { const y = r(full).At.y; assert.ok(Math.abs(y - last) < 25); last = y; } assert.ok(last < -50);
  const s = room(), rnd = random(2), seen = new Set<number>(); for (let k = 0; k < 300; k++) seen.add(Math.sign(s({ At: p(rnd() * 6, 400 + rnd() * 6), Text: 'Crane' }).At.y - 400)); assert.equal(seen.size, 1);
});
test('no words, no place needed; the same name twice; lines; a list of one stays a list; too many are said', () => {
  const r = room()({ At: [p(0, 0), p(300, 0), p(500, 0)], Text: ['', 'Tug', 'Tug'] }); assert.deepEqual(r.At[0], p(0, 0)); assert.equal(r.Width[0], 0); assert.equal(r.At[1].x, 300); assert.equal(r.At[2].x, 500);
  assert.equal(boxOf('one two three four', 30, 250)[1], 2 * boxOf('one two', 30, 250)[1]); assert.ok(boxOf('one two three four', 30, 250)[0] <= 125); assert.equal(boxOf('one\ntwo', 30, 0)[1], 2 * boxOf('one', 30, 0)[1]);
  assert.equal(room()({ At: [p(0, 0)], Text: ['Tug'] }).At.length, 1); assert.deepEqual(room()({ At: [], Text: 'Tug' }).At, []);
  const up = room({ Angle: 90 })({ At: p(0, 0), Text: 'A long name' }); assert.ok(up.Height > up.Width, 'turned');
  assert.match(room()({ At: Array.from({ length: 101 }, () => p(0, 0)), Text: 'x' }).says, /first 100 of 101/);
});
test('in a project: the same after the state went through a file', () => {
  const doc = project({ a: n('make-room', { set: { At: p(0, 430), Text: 'Crane', Size: 30 } }) }), run = (save: boolean) => play(doc, visit(), [16, 33, 50], { save }).of('0/a', 'At');
  assert.deepEqual(run(true), run(false)); assert.ok((run(true)[0] as Point).y < 430);
});
