// Into the right place, played to its end by false fingers on the table.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { libraryPins } from '@artlux/ix-contracts';
import type { Project, Value } from '@artlux/ix-contracts';
import { checkProject } from '@artlux/ix-project';
import { Player } from './player.ts';
import { alone } from './stage.ts';

type P = { x: number; y: number };
const made = (values: Record<string, Value> = {}, tall = false): Project => { const p = alone('into-place', values, tall); assert.deepEqual(checkProject(p, libraryPins).map(x => x.text), []); return p; };
const main = (r: Player) => r.run('block:into-place'), state = (r: Player) => r.of('logic', main(r)).State, right = (r: Player) => r.of('it').Right, of = (r: Player, node: string) => r.of(node, r.run('block:into-place-game')) as Record<string, any>;
const at = (r: Player): P[] => of(r, 'drag').Points, belongs = (r: Player): number[] => of(r, 'lists').Belongs, places = (r: Player): P[] => of(r, 'places').At;
/** A finger takes thing `k`, pulls it to `to` and lets go. */
function pull(r: Player, k: number, to: P, id = 1): void { const from = at(r)[k]!; for (let s = 0; s <= 6; s++) { r.fingers = [{ id, x: from.x + (to.x - from.x) * s / 6, y: from.y + (to.y - from.y) * s / 6 }]; r.go(40); } r.fingers = []; r.go(200); }
const spot = (r: Player, k: number): P => { const c = places(r)[belongs(r)[k]!]!; return { x: c.x, y: c.y - 60 + 60 * (k % 3) }; };
const quiet = (r: Player, what: string) => assert.deepEqual([...r.said], [], what);

test('each thing goes where it belongs: Right counts, the end comes, and a new round is mixed again', () => {
  const r = new Player(made()).go(1500), first = at(r); assert.equal(right(r), 0); assert.deepEqual(belongs(r), [0, 0, 0, 1, 1, 1, 2, 2, 2]);
  pull(r, 0, places(r)[1]!); assert.equal(right(r), 0, 'the whale on land'); for (let k = 0; k < 9; k++) { pull(r, k, spot(r, k)); assert.equal(right(r), k + 1); }
  assert.equal(state(r), 'Play', 'it waits a moment'); r.go(2700); assert.equal(state(r), 'All right'); assert.equal(right(r), 9); r.go(4000); assert.equal(right(r), 9); r.go(4500); assert.equal(state(r), 'Play'); assert.equal(right(r), 0); assert.notDeepEqual(at(r), first); quiet(r, 'nine');
});
test('one that is held does not count, one that is taken out again neither, and two people pull at once', () => {
  const r = new Player(made()).go(1500), a = at(r), ends = [spot(r, 0), spot(r, 8)]; for (let s = 0; s <= 6; s++) { r.fingers = [0, 8].map((k, i) => ({ id: i + 1, x: a[k]!.x + (ends[i]!.x - a[k]!.x) * s / 6, y: a[k]!.y + (ends[i]!.y - a[k]!.y) * s / 6 })); r.go(40); }
  assert.deepEqual([at(r)[0]!, at(r)[8]!].map(p => [Math.round(p.x), Math.round(p.y)]), ends.map(p => [Math.round(p.x), Math.round(p.y)])); assert.equal(right(r), 0, 'both are held'); r.fingers = []; r.go(200); assert.equal(right(r), 2);
  pull(r, 0, { x: 0, y: 300 }); assert.equal(right(r), 1); quiet(r, 'two');
});
test('two to four places, few and many things, wide and upright: nothing lies outside or on another thing', () => {
  const many = Array.from({ length: 6 }, (_, k) => `T${k}`).join(',');
  for (const tall of [false, true]) for (const [v, count, n] of [[{ Places: 'Fruit, Vegetables', 'Things 1': 'Apple, Pear', 'Things 2': 'Leek', 'Things 3': '' }, 2, 3], [{}, 3, 9], [{ Places: 'A,B,C,D', 'Things 1': many, 'Things 2': many, 'Things 3': many, 'Things 4': many }, 4, 24], [{ Places: 'One', 'Things 1': 'Only', 'Things 2': '', 'Things 3': '' }, 1, 1]] as const) {
    const r = new Player(made(v, tall)).go(500), { Width: w, Height: h } = of(r, 'start'), half = tall ? 281.3 : 889, all = at(r), box = of(r, 'places'); assert.equal(places(r).length, count); assert.equal(all.length, n);
    for (const p of all) { assert.ok(Math.abs(p.x) + w / 2 <= half && p.y + h / 2 <= 500, `${tall} ${n}: ${p.x} ${p.y} ${w} ${h}`); assert.ok(p.y - h / 2 >= box.Middle + box.Height / 2, `${tall} ${n}: over a place`); for (const q of all) if (q !== p) assert.ok(Math.abs(p.x - q.x) >= w || Math.abs(p.y - q.y) >= h); }
    for (const p of places(r)) assert.ok(Math.abs(p.x) + box.Width / 2 <= half); quiet(r, `${tall} ${n}`);
  }
});
test('nobody plays, or goes away in the middle: it begins again by itself; and in French', () => {
  const r = new Player(made({ Wait: 10 })).go(1500); pull(r, 0, spot(r, 0)); assert.equal(right(r), 1); r.go(9000); assert.equal(right(r), 1); r.go(4000); assert.equal(right(r), 0); quiet(r, 'away');
  const fr = new Player(made({ Places: 'Été, Hiver', 'Things 1': 'La fraise', 'Things 2': 'La neige', 'Things 3': '', Words: 'Tout est à sa place', Goodbye: 'Merci d’avoir joué' })).go(1500); for (const k of [0, 1]) pull(fr, k, spot(fr, k)); fr.go(3500); assert.equal(state(fr), 'All right'); quiet(fr, 'French');
});
