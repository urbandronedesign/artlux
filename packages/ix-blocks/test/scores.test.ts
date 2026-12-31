// Scores: four Counters, an order, and who leads.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { libraryPins } from '@artlux/ix-contracts';
import type { Project, Value } from '@artlux/ix-contracts';
import { checkProject } from '@artlux/ix-project';
import { Player } from './player.ts';
import { alone, change, connect } from './stage.ts';
import { n } from '../src/make.ts';

/** With a Button for each point, and one that begins again. */
const made = (values: Record<string, Value> = {}, tall = false): Project => {
  const p = change(alone('scores', values, tall), [...['Point 1', 'Point 2', 'Point 3', 'Point 4', 'Reset'].flatMap((pin, i) => [{ do: 'addNode' as const, graph: 'root', id: `b${i + 1}`, node: { ...n('button', { Text: pin }), at: [-400, i * 120] as [number, number] } }, connect(`b${i + 1}.Pressed`, `it.${pin}`)])]);
  assert.deepEqual(checkProject(p, libraryPins).filter(x => x.level === 'error').map(x => x.text), []); return p;
};
const press = (r: Player, k: number, times = 1): void => { for (let i = 0; i < times; i++) { r.hands.push({ t: r.t, kind: 'press', run: 0, node: `b${k}`, pin: 'Pressed' }); r.go(100); } };
const it = (r: Player) => { const { Names, Scores, Leader } = r.of('it'); return [[Names].flat(), [Scores].flat(), Leader]; };
const lines = (r: Player) => r.of('lines', r.run('block:drawn-scores')) as unknown as { At: { x: number; y: number }[]; 'Bar At': { x: number }[]; Bar: number[]; Long: number; High: number };
const quiet = (r: Player, what: string) => assert.deepEqual([...r.said], [], what);

test('points are counted, the best stands first, and nobody leads while two have the same', () => {
  const r = new Player(made()).go(500); assert.deepEqual(it(r), [['Team A', 'Team B'], [0, 0], '']); press(r, 2); assert.deepEqual(it(r), [['Team B', 'Team A'], [1, 0], 'Team B']); press(r, 1); assert.deepEqual(it(r), [['Team A', 'Team B'], [1, 1], '']); press(r, 1, 2); assert.deepEqual(it(r), [['Team A', 'Team B'], [3, 1], 'Team A']);
  press(r, 3); assert.deepEqual(it(r)[1], [3, 1], 'number 3 does not play'); press(r, 5); assert.deepEqual(it(r), [['Team A', 'Team B'], [0, 0], '']); quiet(r, 'two');
});
test('four play, one name in the middle is empty, or only one plays; Step; French', () => {
  const r = new Player(made({ 'Name 1': 'Léa', 'Name 2': '', 'Name 3': 'Zoé', 'Name 4': 'Élie', Step: 10 })).go(500); press(r, 4, 2); press(r, 3); press(r, 2, 5); assert.deepEqual(it(r), [['Élie', 'Zoé', 'Léa'], [20, 10, 0], 'Élie']); quiet(r, 'three');
  const four = new Player(made({ 'Name 3': 'Team C', 'Name 4': 'Team D' })).go(500); [2, 1, 4, 3].forEach((times, i) => press(four, i + 1, times)); assert.deepEqual(it(four), [['Team C', 'Team D', 'Team A', 'Team B'], [4, 3, 2, 1], 'Team C']); quiet(four, 'four');
  const one = new Player(made({ 'Name 2': '' })).go(500); press(one, 1); assert.deepEqual(it(one), [['Team A'], [1], 'Team A']); quiet(one, 'one'); const none = new Player(made({ 'Name 1': '', 'Name 2': '' })).go(500); press(none, 1); assert.deepEqual(it(none), [[], [], '']); quiet(none, 'none');
});
test('the lines go softly to their new place, the bars begin at the left, and all lie inside', () => {
  for (const tall of [false, true]) {
    const r = new Player(made({ 'Name 3': 'Team C', 'Name 4': 'Team D' }, tall)).go(2000), half = tall ? 281.3 : 889, y = (k: number) => lines(r).At[k]!.y, before = [0, 1, 2, 3].map(y); assert.deepEqual([...before].sort((a, b) => a - b), before); press(r, 4, 3); assert.ok(y(3) < before[3]! && y(3) > before[0]!, 'on its way'); r.go(4000); assert.ok(Math.abs(y(3) - before[0]!) < 1); assert.ok(Math.abs(y(0) - before[1]!) < 1);
    const l = lines(r); for (const k of [0, 1, 2, 3]) { assert.ok(Math.abs(l['Bar At'][k]!.x - l.Bar[k]! / 2 + l.Long / 2) < 0.5); assert.ok(l.Long / 2 < half && Math.abs(l.At[k]!.y) + l.High / 2 < 500); } assert.ok(Math.abs(l.Bar[3]! / l.Long - 3 / 5) < 0.01); press(r, 4, 7); r.go(3000); assert.ok(Math.abs(lines(r).Bar[3]! / l.Long - 1) < 0.01); quiet(r, `${tall}`);
  }
});
test('nobody wins a point for a long time: all begin at 0 again; and 0 waits for ever', () => {
  const r = new Player(made({ Wait: 10 })).go(500); press(r, 1); r.go(9000); assert.deepEqual(it(r)[1], [1, 0]); r.go(1500); assert.deepEqual(it(r)[1], [0, 0]); quiet(r, 'away'); const long = new Player(made({ Wait: 0 }), { step: 200 }).go(500); press(long, 1); long.go(900_000); assert.deepEqual(it(long)[1], [1, 0]);
});
