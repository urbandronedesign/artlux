// The watch over docs/INTERACTIVE-LIVING-SCENES.md: every patch is built from the words of the page and played, and what the page says one sees is measured. As pictures: `look.mts <folder> living`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { changeProject, handsOf, touchable } from '@artlux/ix-play';
import type { Edit, Project, Value } from '@artlux/ix-contracts';
import { patches, small, village, VILLAGE } from './living.ts';
import { Player } from './player.ts';
import { change } from './stage.ts';
import { faults } from './yard.ts';

const all = small(), steps = village(), last = steps.at(-1)!;
const place = (v: Value | undefined): number[] => { const m = (v as { m: number[] }).m; return [m[12]!, m[13]!, m[14]!]; }, places = (v: Value | undefined) => (v as Value[]).map(place), quiet = (p: Player) => assert.deepEqual([...p.said], []);
const edit = (p: Player, ...edits: Edit[]): Player => { const q = change(p.project, edits); (p as { project: Project }).project = q; p.now = { ...p.now, play: changeProject(p.now.play, q) }; return p; };
const input = (id: string, name: string, value: Value): Edit => ({ do: 'setInput', graph: 'root', id, name, input: { value } }), setting = (id: string, name: string, value: Value): Edit => ({ do: 'setSetting', graph: 'root', id, name, value });
const turn = (p: Player): Player => { for (let k = 0; k < 20; k++) { p.angle -= 33 / 20; p.go(20); } return p.go(300); }, near = (a: number, b: number, by: number) => assert.ok(Math.abs(a - b) <= by, `${a} is not ${b}`);
/** Where the houses are, by the words of step 2. */
const FARM = [-520, 0, 60], MILL = [-190, 0, -400], BAKERY = [260, 0, -380], FORGE = [520, 0, 100];

test('every patch of the page is one that is played here', () => assert.equal(Object.values(patches).flat().length, Object.keys(all).length + 1 + VILLAGE.length + 1));
for (const [k, p] of [...Object.entries(all), ...steps.map((p, i): [string, Project] => [`village ${i + 1}`, p])]) test(`${k}: fine for the check, and it says nothing in 6 seconds`, () => { assert.deepEqual(faults(p), []); quiet(new Player(p, { puck: true }).go(6000)); });

test('the word stays on the ball while the camera goes round', () => { const p = new Player(all.word!).go(500), at = () => (p.of('where').At as { x: number }[])[0]!.x, a = at(); p.go(5000); assert.ok(Math.abs(at() - a) > 100); assert.deepEqual(p.of('where').Seen, [true]); });
test('LookUp: the ring goes to the name, and a wrong one is said and is nothing', () => { const p = new Player(all.lookup!).go(100); assert.deepEqual(place(p.of('find').Value), [0, 0, 0]); assert.deepEqual(place(edit(p, input('find', 'Look For', 'mill')).go(100).of('find').Value), [450, 0, 0]); quiet(p); edit(p, input('find', 'Look For', 'Mil')).go(100); assert.equal((p.of('find').Value as unknown as { m: number[] }).m[0], 0); assert.match([...p.said].join(), /not in Keys: "Mil"/); });
test('Nearest: on a dot its name, between them none, and without the puck none', () => { const p = new Player(all.nearest!, { puck: true }).go(500), dots = p.of('towns').Points as { x: number; y: number }[], says = () => p.of('near').Name; assert.ok(![p.of('near').Found].flat()[0]); for (const [k, d] of dots.entries()) { edit(p, input('near', 'At', [{ x: d.x + 40, y: d.y }] as never)).go(100); assert.deepEqual([says()].flat(), [['Harbour', 'Market', 'Station'][k]]); } p.puck = null; p.go(4000); assert.ok(![p.of('near').Found].flat()[0]); quiet(p); });
test('Relations: over the bakery, and without an action also over the farm', () => { const p = new Player(all.relations!).go(100); assert.deepEqual(places(p.of('mark').Transform), [[450, 160, 0]]); assert.deepEqual(places(edit(p, input('who', 'Action', '')).go(100).of('mark').Transform).map(x => x[0]).sort(), [-450, 450]); assert.deepEqual(edit(p, input('who', 'Who', '')).go(100).of('who').Partners, []); });
test('Actor: it goes, stops before the cone, and comes home', () => { const p = new Player(all.actor!), seen = new Set<string>(); let stand = [0, 0, 0]; for (let k = 0; k < 130; k++) { p.go(100); const o = p.of('walker'); if (o.There) { seen.add('there'); stand = place(o.Transform); } if (o['At Home']) seen.add('home'); if (o['On The Way']) seen.add('way'); } assert.deepEqual([...seen].sort(), ['home', 'there', 'way']); near(Math.hypot(stand[0]! - 350, stand[2]! + 200), 160, 0.01); });
test('Decompose: the disc stays low under the ball', () => { const p = new Player(all.decompose!).go(1000), high = place(p.of('place').Transform)[1]!; p.go(1500); assert.ok(Math.abs(place(p.of('place').Transform)[1]! - high) > 100); assert.deepEqual(place(p.of('flat').Transform), [150, -100, 0]); assert.deepEqual(place(edit(p, input('place', 'Translate X', -80)).go(100).of('flat').Transform), [-80, -100, 0]); });
test('Separate: four words, and one without the comma', () => { const p = new Player(all.separate!).go(100); assert.deepEqual(p.of('cut').Parts, ['rain', 'wind', 'sun', 'snow']); assert.equal(edit(p, input('cut', 'Separator', '')).go(100).of('cut').Count, 1); });
test('Point at it: it goes to another one, and away', () => { const p = new Player(all.point!, { puck: true }).go(1500), x = () => (p.of('point').At as { x: number }).x; assert.ok(x() > 200); assert.equal(p.of('point').Shown, 1); edit(p, input('point', 'Thing', 'Church')).go(1500); assert.ok(x() < -200); edit(p, input('point', 'Thing', '')).go(1500); assert.equal(p.of('point').Shown, 0); });
test('Day and night: 23 is dark after four seconds, and 26 is two at night', () => { const p = new Player(all.day!).go(500); assert.equal(p.of('light').When, 'day'); edit(p, setting('clock', 'Value', 23)).go(4200); assert.deepEqual([p.of('light').When, p.of('light').Night], ['night', 1]); let day = false; edit(p, setting('clock', 'Value', 26)); for (let k = 0; k < 45; k++) day ||= p.go(100).of('light').When === 'day'; assert.ok(!day); edit(p, setting('clock', 'Value', 2)); for (let k = 0; k < 45; k++) day ||= p.go(100).of('light').When === 'day'; assert.ok(day, 'back to 2 goes through the day'); });
test('Way through scales: from the field to the seed', () => { const p = new Player(all.scales!).go(100), width = () => p.of('way').Width as number; near(width(), 2600, 1e-6); for (const [k, w] of [[1, 260], [2, 12]] as const) { edit(p, input('way', 'Stop', k)).go(4000); near(width(), w, 1e-6); } });
test('Things and actions: a turn brings another one to the front, and nothing is chosen before', () => { const p = new Player(all.things!, { puck: true }).go(500); assert.ok(!p.of('ring').Thing || !(p.of('ring').Thing as unknown as string[])[0]); turn(p); assert.ok(p.of('ring').Thing); });

test('the village: nobody asks, then each house in its turn, its streams, and the messenger before it', () => {
  const p = new Player(last, { puck: true }).go(1500); assert.deepEqual([p.of('point').Shown, p.of('sends').Value, p.of('gets').Value], [0, [], []]); assert.deepEqual(place(p.of('walker').Transform), [0, 0, 60]);
  for (const [who, home, from, to] of [['Miller', MILL, [FARM, MILL], [MILL, BAKERY]], ['Baker', BAKERY, [MILL, BAKERY], [BAKERY, FORGE]], ['Smith', FORGE, [BAKERY, FORGE], [FORGE, FARM]], ['Farmer', FARM, [FARM, FORGE], [MILL, FARM]]] as [string, number[], number[][], number[][]][]) {
    turn(p).go(6000); assert.equal(p.of('ring').Thing, who); assert.deepEqual([places(p.of('sends').Value), places(p.of('gets').Value)], [from, to]); assert.equal(p.of('walker').There, true); const w = place(p.of('walker').Transform); near(Math.hypot(w[0]! - home[0]!, w[2]! - home[2]!), 170, 0.01); near(w[1]!, 0, 1e-6);
  }
  p.puck = null; p.go(12_000); assert.equal(p.of('walker')['At Home'], true); quiet(p);
});
test('the village: a tap on sells to leaves one stream', () => {
  const p = turn(new Player(steps[4]!, { puck: true }).go(500)), menu = touchable(p.project, p.now.out.visit, p.now.out.values).find(t => t.node === 'ring' && t.items?.includes('sells to'))!; assert.equal((p.of('who').From as Value[]).length, 3);
  const h = handsOf(p.project, menu, { item: 'sells to' }); assert.ok(typeof h !== 'string', String(h)); for (const x of h) p.hands.push({ ...x, t: p.t } as never); p.go(200); assert.deepEqual([places(p.of('sends').Value), places(p.of('gets').Value)], [[MILL], [BAKERY]]);
});
test('the village: at night the Baker sells nothing to the Smith, who helps the Miller', () => { const p = edit(new Player(last, { puck: true }).go(500), setting('clock', 'Value', 22)).go(6000); assert.equal(p.of('light').Night, 1); turn(p); assert.deepEqual(p.of('who').From, ['Farmer', 'Miller', 'Smith']); turn(p); assert.deepEqual(p.of('who').To, ['Baker']); });
test('the village: a wrong name is said, and another order puts the names on other houses', () => {
  const p = edit(turn(new Player(last, { puck: true }).go(500)), setting('names', 'List', 'Farmer, Millar, Baker, Smith')).go(1000); assert.match([...p.said].join(), /not in Keys: "Miller"/); assert.equal(p.of('point').Shown, 0);
  const q = turn(new Player(change(last, [{ do: 'moveNode', graph: 'root', id: 'forge', at: [0, last.root.nodes.farm!.at[1] - 10] }]), { puck: true }).go(500)); assert.deepEqual(place(q.of('point').Place), FARM);
});
