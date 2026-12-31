// Pairs, played to its end by false fingers.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { foldersOf, libraryPins } from '@artlux/ix-contracts';
import type { Folders, Project, Value } from '@artlux/ix-contracts';
import { checkProject } from '@artlux/ix-project';
import { Player } from './player.ts';
import { alone } from './stage.ts';

const made = (values: Record<string, Value> = {}, tall = false): Project => { const p = alone('pairs', values, tall); assert.deepEqual(checkProject(p, libraryPins).map(x => x.text), []); return p; };
const folder = (count: number): Folders => foldersOf(Array.from({ length: count }, (_, k) => `assets/birds/${k + 1}.jpg`));
const main = (r: Player) => r.run('block:pairs'), state = (r: Player) => r.of('logic', main(r)).State, found = (r: Player) => r.of('it').Found, game = (r: Player) => r.run('block:pairs-game');
const dealt = (r: Player) => r.of('dealt', game(r)) as unknown as { At: { x: number; y: number }[]; Side: number; Pair: number[]; Picture: number[]; Pairs: number; Pictures: number };
const open = (r: Player) => (r.of('memory', game(r)).Open as number[]).flatMap((v, k) => (v ? [k] : [])), free = (r: Player) => r.of('free', r.run('block:touch-a-card')).Result as number[];
const tap = (r: Player, k: number, ms = 200) => r.tap('block:touch-a-card', k).go(ms);
/** Two cards that are a pair, for each pair. */
const twos = (l: number[]): [number, number][] => [...new Set(l)].map(p => [l.indexOf(p), l.lastIndexOf(p)]);
const quiet = (r: Player, what: string) => assert.deepEqual([...r.said], [], what);

test('all pairs are found, it says how many turns, and a new round has other places', () => {
  const r = new Player(made()).go(1500), { Pair, Pairs } = dealt(r); assert.equal(Pairs, 6); assert.deepEqual([...Pair].sort(), [0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5]); assert.deepEqual(open(r), [], 'nothing is open at the start');
  const [a, b] = twos(Pair) as [[number, number], [number, number]]; tap(r, a[0]); tap(r, b[0]); assert.deepEqual(open(r), [a[0], b[0]].sort((x, y) => x - y)); r.go(1900); assert.deepEqual(open(r), [], 'not the same: they go back'); assert.equal(found(r), 0);
  twos(Pair).forEach(([x, y], k) => { tap(r, x); assert.equal(found(r), k); tap(r, y); assert.equal(found(r), k + 1); r.go(900); });
  r.go(2500); assert.equal(state(r), 'All found'); assert.equal(r.of('says', main(r)).Result, '7 turns'); assert.equal(found(r), 6); r.go(8000); assert.equal(state(r), 'Play'); assert.equal(found(r), 0); assert.deepEqual(open(r), []); assert.notDeepEqual(dealt(r).Pair, Pair); quiet(r, 'colours');
});
test('a third card stays closed, the same card twice is no pair, and an open one cannot be touched', () => {
  const r = new Player(made()).go(1500), [[x, y], [z]] = twos(dealt(r).Pair) as [[number, number], [number, number]];
  tap(r, x); assert.equal(free(r)[x], 0); assert.ok(free(r)[y]! > 0); tap(r, x); assert.deepEqual(open(r), [x]); r.go(5000); assert.deepEqual(open(r), [x], 'one alone stays open'); tap(r, y); assert.deepEqual(free(r).filter(w => w > 0), []); tap(r, z); assert.deepEqual(open(r), [x, y].sort((a, b) => a - b)); r.go(1000); assert.equal(found(r), 1);
  // Two fingers in one image.
  const [, , [p], [q]] = twos(dealt(r).Pair) as [[number, number], [number, number], [number, number], [number, number]]; r.tap('block:touch-a-card', p).tap('block:touch-a-card', q).go(200); assert.ok(open(r).length <= 2); r.go(3000); quiet(r, 'three');
});
test('a folder: each pair has its own picture, few pictures make fewer pairs, many are chosen by chance', () => {
  for (const [count, pairs] of [[1, 1], [5, 5], [6, 6], [40, 6]] as const) {
    const r = new Player(made({ Folder: 'assets/birds' }), { folders: folder(count) }).go(1500), { Pair, Picture, Pairs, At } = dealt(r); assert.equal(Pairs, pairs); assert.equal(At.length, 2 * pairs); assert.equal(new Set(Picture).size, pairs, `${count} pictures`);
    for (const [x, y] of twos(Pair)) { assert.equal(Picture[x], Picture[y]); tap(r, x); tap(r, y, 1200); } r.go(2500); assert.equal(state(r), 'All found'); quiet(r, `${count} pictures`);
  }
});
test('any size, on a wide and on an upright screen: the cards lie inside, and an odd place stays empty', () => {
  for (const tall of [false, true]) for (const [Columns, Rows] of [[1, 2], [3, 3], [4, 3], [6, 4], [2, 4]] as const) {
    const r = new Player(made({ Columns, Rows }, tall)).go(500), { At, Side, Pairs } = dealt(r), wide = tall ? 281 : 889; assert.equal(Pairs, Math.floor(Columns * Rows / 2)); assert.equal(At.length, Pairs * 2);
    for (const { x, y } of At) assert.ok(Math.abs(x) + Side / 2 <= wide && Math.abs(y) + Side / 2 <= 430, `${Columns} × ${Rows}: ${x}, ${y}, ${Side}`); for (const a of At) for (const b of At) if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > Side); quiet(r, `${Columns} × ${Rows}`);
  }
});
test('nobody plays, or goes away in the middle: it goes back by itself; and in French', () => {
  const r = new Player(made({ Wait: 10 })).go(1500), first = dealt(r).Pair; tap(r, 0); r.go(9000); assert.deepEqual(open(r), [0]); r.go(3000); assert.deepEqual(open(r), [], 'a new round'); assert.notDeepEqual(dealt(r).Pair, first); quiet(r, 'away');
  const fr = new Player(made({ Columns: 2, Rows: 1, Words: 'Trouvé !', Turns: 'en {A} coups' })).go(1500); tap(fr, 0); tap(fr, 1, 3500); assert.equal(state(fr), 'All found'); assert.equal(fr.of('says', main(fr)).Result, 'en 1 coups'); fr.go(1500); quiet(fr, 'French');
});
