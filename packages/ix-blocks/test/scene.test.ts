// The blocks for a 3D scene of one's own: played in the yard, and measured in numbers. How they look: look.mts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lanesIn, valuesAt } from '@artlux/ix-graph';
import { changeProject, handsOf, touchable } from '@artlux/ix-play';
import type { Project, Value } from '@artlux/ix-contracts';
import { Player } from './player.ts';
import { n } from '../src/make.ts';
import { change, connect, give, place } from './stage.ts';
import { DEALS, faults, linked, pointed, roomy, scaled, SCALES, shoals, sunny, told } from './yard.ts';

const asks = (p: Player, values: Record<string, Value>): Player => { const q = give(p.project, 'it', values); (p as { project: Project }).project = q; p.now = { ...p.now, play: changeProject(p.now.play, q) }; return p; };
const near = (a: number, b: number, by: number, say = ''): void => assert.ok(Math.abs(a - b) <= by, `${say} ${a} is not ${b}`), quiet = (p: Player): void => assert.deepEqual([...p.said], []);
const lum = (c: any): number => 0.2 * c.r + 0.7 * c.g + 0.1 * c.b;

test('they are fine for the check', () => { for (const p of [pointed(), sunny(), scaled(), linked(), shoals(), told(), roomy({ x: 0, y: 0 })]) assert.deepEqual(faults(p), []); });
test('Point at it: softly to another thing, it stays on its thing while it goes, and it can stand outside', () => {
  const p = new Player(pointed()).go(1500), at = () => p.of('it').At as { x: number; y: number }; near(Number(p.of('it').Shown), 1, 1e-6); near(Number(p.of('it').Seen), 1, 1e-6);
  let last = at(), most = 0; asks(p, { Thing: 'Bench' }); for (let k = 0; k < 40; k++) { p.go(1000 / 30); const q = at(); most = Math.max(most, Math.hypot(q.x - last.x, q.y - last.y)); last = q; } assert.ok(most > 5 && most < 160, `the longest step: ${most}`);
  const place = p.of('it').Place as { m: number[] }; near(place.m[12]!, (p.of('bench').Transform as { m: number[] }).m[12]!, 1e-6);
  asks(p, { Thing: '' }).go(200); const s = Number(p.of('it').Shown); assert.ok(s > 0 && s < 1); near((p.of('it').Place as { m: number[] }).m[14]!, 260, 1e-6, 'it does not leave the bench while it fades'); p.go(1000); near(Number(p.of('it').Shown), 0, 1e-6); quiet(p);
});
test('Streams and light by name: each pair runs, a class makes it loose, and it goes softly when nobody asks', () => {
  const p = new Player(linked()).go(2500), them = () => p.of('lit').At as unknown as { x: number; y: number }[], deals = (values: Record<string, Value>, ms: number) => { const q = give(p.project, 'deals', values); (p as { project: Project }).project = q; p.now = { ...p.now, play: changeProject(p.now.play, q) }; p.go(ms); }, runs = () => { const v = p.now.out.values; return [...lanesIn(v)!.frames].flatMap(([k, ids]) => (k.endsWith('/streams') ? ids : [])).map(id => (node: string) => valuesAt(v, `${id}/${node}`)!); };
  assert.equal(p.of('it').Streams, 2); assert.equal(them().length, 2); assert.equal(p.of('lit').Shown, 1); assert.deepEqual(runs().map(r => [r('sure').Output, r('loose').Result]), [[true, false], [false, true]]);
  const flows = () => runs().map(r => Number(r('soft').Output)); assert.ok(flows().every(x => x > 0.95)); deals({ Who: '' }, 300); const s = Number(p.of('lit').Shown); assert.ok(s > 0 && s < 1, `${s}`); assert.equal(them().length, 2, 'the names stay while they fade'); assert.ok(flows().every(x => x > 0.2 && x < 0.95));
  p.go(4000); assert.equal(p.of('lit').Shown, 0); assert.ok(flows().every(x => x < 0.01)); assert.equal(p.of('it').Streams, 0); quiet(p);
  // Nothing said about now, and a name without a place: one stream less, no other one moves.
  const q = new Player(give(linked(), 'deals', { Table: 'Well | sees | Moon\nWell | sees | Bench', Action: 'sees' })).go(1000); assert.equal(q.of('it').Streams, 1); assert.match([...q.said].join(), /not in Keys: "Moon"/);
});
test('Things and actions put down by hand, for every puck: its lists go into the streams and the light without a word', () => {
  let q = place(linked(), 'things-and-actions', 'ring', [0, 4000]); q = change(give(q, 'ring', { Table: DEALS, Actions: 'gives water to = Star' }), [connect('ring.Puck UI', 'table.Puck UI'), ...['From', 'To', 'Class', 'Now'].map(k => connect(`ring.${k}`, `it.${k}`)), connect('ring.Partners', 'lit.Partners'), connect('ring.Now', 'lit.Now'), connect('ring.Thing', 'lit.Thing')]);
  assert.deepEqual(faults(q), []); const p = new Player(q, { puck: true }).go(500), hand = (node: string, item: string) => { const { visit, values } = p.now.out, h = handsOf(q, touchable(q, visit, values).find(t => t.node === node)!, { item }); if (typeof h === 'string') throw new Error(h); for (const x of h) p.hands.push({ ...x, t: p.t } as never); p.go(300); };
  assert.equal(p.of('it').Streams, 0); hand('cards', 'Well'); hand('ring', 'gives water to'); p.go(1000); assert.deepEqual(p.of('ring').Partners, ['Bench', 'Lantern']); assert.equal(p.of('it').Streams, 2); assert.equal((p.of('lit').At as unknown[]).length, 2); quiet(p);
});
test('Tap a thing: a finger on it says its name, one beside it says nothing, and the name stays', () => {
  const p = new Player(linked()).go(300), at = p.of('lit').At as unknown as { x: number; y: number }[], mm = (q: { x: number; y: number }) => { const { widthMm: w, heightMm: h } = p.project.room.outputs.table as unknown as { widthMm: number; heightMm: number }; return { x: w / 2 + q.x * h / 1000, y: h / 2 + q.y * h / 1000 }; }, finger = (q: { x: number; y: number }) => { p.down = mm(q); p.go(200); p.down = null; p.go(200); return p.of('tap').Name; };
  assert.equal(p.of('tap').Name, ''); assert.equal(finger({ x: 0, y: -400 }), ''); assert.equal(finger(at[1]!), 'Lantern'); assert.equal(finger({ x: 0, y: -400 }), 'Lantern'); assert.equal(finger((p.of('lit').At as unknown as typeof at)[0]!), 'Bench'); quiet(p);
});
test('Tap a thing: Held is there only with the finger, a name may stand twice, each has its own width, and a shoal has a name too', () => {
  const p = new Player(shoals()).go(300), room = p.project.room.outputs.table as unknown as { widthMm: number; heightMm: number }, said: string[] = [], hold = (q: { x: number; y: number }) => { p.down = { x: room.widthMm / 2 + q.x * room.heightMm / 1000, y: room.heightMm / 2 + q.y * room.heightMm / 1000 }; p.go(120); const held = p.of('tap').Held; p.down = null; p.go(120); said.push(String(p.of('tap').Held)); return [held, p.of('tap').Name]; };
  const eye = p.of('where', p.run('block:tap-a-thing')).At as unknown as { x: number; y: number }[]; assert.equal(eye.length, 3); assert.deepEqual(hold(eye[0]!), ['Lantern', 'Lantern']); assert.deepEqual(hold({ x: eye[0]!.x - 40, y: eye[0]!.y }), ['', 'Lantern'], 'a small one'); assert.deepEqual(hold({ x: eye[2]!.x + 120, y: eye[2]!.y }), ['Bench', 'Bench'], 'the third place, a wide one');
  // What the page says of the birds: the first is lost, the second flies left above.
  const [birds, bees] = [...lanesIn(p.now.out.values)!.lanes].filter(([, l]) => l.ix.path === 'block:places-for-a-finger').map(([run]) => run).sort((a, b) => a - b) as [number, number], tell = (run: number, node: string, list: number[][]) => p.hands.push({ t: p.t, kind: 'gave', run, node: 'seen', values: { '#places': [[`0/${node}`, p.t, ...list.flatMap(([x, y, z, here]) => [x!, y!, z!, 0, 0, 0, here!])]] } } as never);
  tell(birds, 'birds', [[-300, 480, 0, 0], [-600, 500, 0, 1]]); tell(bees, 'bees', [[600, 520, 0, 1]]); p.go(100); const two = [birds, bees].map(run => (valuesAt(p.now.out.values, `${run}/seen`) as unknown as { At: { x: number; y: number }[] }).At);
  assert.deepEqual([hold(two[0]![1]!)[0], hold(two[0]![0]!)[0], hold(two[1]![0]!)[0]], ['Birds', '', 'Bees']);
  (p as { project: Project }).project = give(p.project, 'tap', { Show: false }); p.now = { ...p.now, play: changeProject(p.now.play, p.project) }; assert.deepEqual([hold(two[0]![1]!)[0], hold(eye[0]!)[0]], ['', '']);
  quiet(p); assert.ok(said.every(x => x === ''));
});
test('Words that make room: beside their things, never on the puck, soft to another place, and they stay while they fade', () => {
  type P = { x: number; y: number }; const p = new Player(told()).go(1500), at = () => p.of('it').At as unknown as P[], free = () => p.of('it').Free as unknown as boolean[];
  assert.equal(at().length, 3); assert.deepEqual(free(), [true, true, true]); let last = at(), most = 0, moves = 0, still = true, covered = 0;
  // The bench goes to and fro behind the puck. Two times there and back: its words change their side a few times, and no more.
  for (let k = 0; k < 600; k++) { p.go(1000 / 30); const q = at(), d = Math.hypot(q[1]!.x - last[1]!.x, q[1]!.y - last[1]!.y); most = Math.max(most, d); if (d > 40 && still) moves++; still = d < 40; if (!free().every(Boolean)) covered++; last = q; }
  assert.ok(most < 200, `the longest step: ${most}`); assert.ok(moves >= 1 && moves <= 12, `${moves} times to another place`); assert.equal(covered, 0);
  const was = at(); asks(p, { Text: '' }).go(100); assert.equal(at().length, 3); near(at()[0]!.x, was[0]!.x, 5); p.go(2000); asks(p, { Text: 'Lantern' }).go(1000); assert.deepEqual(faults(p.project), []); assert.ok(at().length >= 1); quiet(p);
});
test('Room for the puck: the thing comes out from under it, to the side with room, it does not swing, and it goes back', () => {
  type P = { x: number; y: number }; const at = (p: Player) => p.of('one').Value as unknown as P, far = (p: Player, q: P) => Math.hypot(at(p).x - q.x, at(p).y - q.y);
  const free = at(new Player(roomy({ x: 800, y: 400 })).go(3000)); assert.equal(new Player(roomy({ x: 800, y: 400 })).go(3000).of('it').Move, 0);
  for (const [dx, side] of [[-40, 1], [40, -1]] as const) {
    const puck = { x: free.x + dx, y: free.y + 30 }, p = new Player(roomy(puck)); let was = at(p.go(100)).x, turns = 0, way = 0, most = 0;
    for (let k = 0; k < 200; k++) { const x = at(p.go(1000 / 30)).x, d = x - was; if (Math.abs(d) > 0.01) { if (way && Math.sign(d) !== way) turns++; way = Math.sign(d); } most = Math.max(most, Math.abs(d)); was = x; }
    assert.equal(turns, 0, 'it does not swing'); assert.equal(Math.sign(at(p).x - puck.x), side); near(far(p, puck), 220, 1.5); near(at(p).y, free.y, 0.5); assert.ok(most < 40, `the longest step: ${most}`);
    asks(p, { Show: false }).go(5000); near(at(p).x, free.x, 1); quiet(p);
  }
  // Near the left edge there is no room at the left: it goes to the right, past the puck.
  const puck = { x: free.x + 30, y: free.y }, p = new Player(roomy(puck, { 'Puck Radius': 500 })).go(8000); assert.ok(at(p).x > puck.x); near(far(p, puck), 570, 3);
});
test('Room for the puck: a hand that shakes exactly on the thing does not send it to and fro', () => {
  const on = new Player(roomy({ x: 800, y: 400 })).go(3000).of('one').Value as unknown as { x: number; y: number }, p = new Player(roomy(on)).go(100); let side = 0;
  for (let k = 0; k < 150; k++) {
    const q = change(p.project, [{ do: 'setSetting', graph: 'root', id: 'puck', name: 'Point', value: { x: on.x + 6 * Math.sin(k * 2.1), y: on.y + 6 * Math.cos(k * 1.3) } }]); (p as { project: Project }).project = q; p.now = { ...p.now, play: changeProject(p.now.play, q) }; p.go(1000 / 30);
    const s = Math.sign(Number(p.of('it').Move)); assert.ok(!side || s === side, `it turns round at image ${k}`); side = s;
  }
  assert.ok(Math.abs(Number(p.of('it').Move)) > 200);
});
test('Largest Ring, and one radius for several places that stay clear', () => {
  for (const most of [320, 100]) near(Number(new Player(pointed({ Size: 2000, 'Largest Ring': most })).go(1500).of('it').Radius), most, 0.01);
  const p = new Player(give(linked(), 'lit', { 'Keep Clear': [{ x: 0, y: 0 }, { x: 5, y: 9 }] as unknown as Value, 'Clear Radius': 77 })).go(2000), l = Object.values(p.now.out.values).map(v => v.List).filter((v): v is number[] => Array.isArray(v) && v.length === 3 && typeof v[0] === 'number');
  assert.ok(l.some(v => v[1] === 77 && v[2] === 77 && v[0] !== 77), JSON.stringify(l));
});
test('Who comes next: the same one, or one it has to do with, only for a while, and a finger goes first', () => {
  const start = (values: Record<string, Value>) => new Player(give(place(linked(), 'who-comes-next', 'next', [900, 3000]), 'next', { Table: DEALS, Thing: 'Well', 'In Ring': ['Well', 'Lantern'] as unknown as Value, ...values })).go(500);
  const says = (p: Player, values: Record<string, Value>) => { const q = give(p.project, 'next', values); (p as { project: Project }).project = q; p.now = { ...p.now, play: changeProject(p.now.play, q) }; p.go(300); return p.of('next').Choose; };
  let p = start({}); assert.equal(p.of('next').Choose, ''); assert.equal(says(p, { 'In Ring': ['Bench', 'Well'] as unknown as Value }), 'Well'); p.go(2500); assert.equal(p.of('next').Choose, '', 'the hand is free again');
  p = start({}); assert.equal(says(p, { 'In Ring': ['Lantern', 'Bench'] as unknown as Value }), 'Bench', 'the first in the table'); assert.equal(says(p, { Tapped: 'Lantern' }), 'Lantern'); assert.equal(says(p, { Tapped: '' }), 'Bench');
  p = start({}); assert.equal(says(p, { 'In Ring': ['Lantern'] as unknown as Value, Thing: 'Lantern' }), 'Lantern', 'who was in front before the ring came'); quiet(p);
  p = start({ Thing: '' }); assert.equal(says(p, { 'In Ring': ['Bench'] as unknown as Value }), ''); quiet(p);
});
test('Who comes next, with Things and actions: another ring comes, and one that it knows stands in front', () => {
  const q = change(give(give(place(place(linked(), 'things-and-actions', 'ring', [0, 4000]), 'who-comes-next', 'next', [900, 4000]), 'ring', { Table: DEALS, Actions: 'gives water to = Star' }), 'next', { Table: DEALS }), [
    { do: 'addNode', graph: 'root', id: 'names', node: { ...n('io-box', {}, { set: { Kind: 'List', List: 'Lantern, Well' } }), at: [-400, 4000] } }, { do: 'addNode', graph: 'root', id: 'late', node: { ...n('framedelay', {}, { set: { Kind: 'List' } }), at: [600, 4000] } },
    connect('names.Output', 'ring.In Ring'), connect('names.Output', 'next.In Ring'), connect('ring.Thing', 'late.Input'), connect('late.Output', 'next.Thing'), connect('next.Choose', 'ring.Choose'), connect('ring.Puck UI', 'table.Puck UI')]);
  assert.deepEqual(faults(q), []); const p = new Player(q, { puck: true }).go(500), { visit, values } = p.now.out, h = handsOf(q, touchable(q, visit, values).find(t => t.node === 'cards')!, { item: 'Well' }); if (typeof h === 'string') throw new Error(h); for (const x of h) p.hands.push({ ...x, t: p.t } as never); p.go(800);
  assert.deepEqual(p.of('ring').Thing, ['Well']); const r = change(q, [{ do: 'setSetting', graph: 'root', id: 'names', name: 'List', value: 'Lantern, Bench' }]); (p as { project: Project }).project = r; p.now = { ...p.now, play: changeProject(p.now.play, r) }; p.go(3000);
  assert.deepEqual(p.of('ring').Thing, ['Bench']); assert.equal(p.of('next').Choose, ''); quiet(p);
});
test('Light on the partners: a name goes aside for the puck', () => {
  const name = (clear: Record<string, Value>) => { const p = new Player(give(linked(), 'lit', clear)).go(3000), v = p.now.out.values; return JSON.stringify(Object.values(v).filter(x => Array.isArray((x as any).Free)).map(x => (x as any).At)); };
  const free = name({}); assert.notEqual(free, '[]'); const [first] = JSON.parse(free)[0] as { x: number; y: number }[]; assert.notEqual(name({ 'Keep Clear': [first!] as unknown as Value, 'Clear Radius': 60 }), free);
});
test('Day and night: the sun is up between its hours, dark at the edge, and nothing jumps in a whole day', () => {
  const p = new Player(sunny({ Sunrise: 7, Sunset: 19 })).go(200), at = (Hour: number) => { asks(p, { Hour }).go(70); const o = p.of('it') as Record<string, any>, run = p.run('block:sun-or-moon'), light = p.of('light', run).Result as number; return { ...o, light } as Record<string, any>; };
  assert.deepEqual([at(13).When, at(18.9).When, at(19.1).When, at(3).When, at(27).When, at(-1).When], ['day', 'day', 'night', 'night', 'night', 'night']); near(at(13).Day, 1, 0); near(at(1).Night, 1, 0); assert.ok(lum(at(13).Sky) > 5 * lum(at(1).Sky)); near(at(13).light, 2.6, 1e-6); near(at(1).light, 0.7, 1e-6); for (const h of [7, 19]) near(at(h).light, 0, 0.02);
  let was = at(0); for (let h = 0.1; h < 24.05; h += 0.1) { const o = at(h); near(o.light, was.light, 0.3, `light at ${h}`); near(o.Day, was.Day, 0.12, `day at ${h}`); near(lum(o.Sky), lum(was.Sky), 0.06, `sky at ${h}`); was = o; } quiet(p);
});
test('Way through scales: each stop fills the picture as it was asked, the zoom is even, and the next thing does not leave the picture', () => {
  const p = new Player(scaled()).go(100), now = () => p.of('it') as Record<string, any>; assert.deepEqual([now().Word, now().Width, now().Moving], ['Yard', 2600, false]);
  for (const k of [1, 2, 3]) {
    asks(p, { Stop: k }); const run = p.run('block:middle-of-the-way'), times: number[] = []; let w = now().Width as number;
    for (let f = 0; f < 90; f++) { p.go(1000 / 30); const W = now().Width as number, x = p.of('x', run).Result as number, z = p.of('z', run).Result as number; times.push(w / W); w = W; assert.ok(Math.hypot(x - SCALES.x[k]!, z - SCALES.z[k]!) < W * 0.55, `stop ${k}, image ${f}: the next thing is outside`); }
    p.go(500); near(now().Width, SCALES.widths[k]!, 1e-6 * SCALES.widths[k]!); assert.equal(now().Word, ['Yard', 'Well', 'Stone', 'Grain'][k]); assert.ok(Math.min(...times) >= 1 - 1e-9 && Math.max(...times) < 1.35, `${Math.max(...times)}`);
  }
  asks(p, { Stop: 99 }).go(4000); assert.equal(now().Word, 'Grain'); asks(p, { Stop: 1.5 }).go(4000); near(now().Width, Math.sqrt(500 * 40), 0.01); asks(p, { Widths: [500, 500, 500, 500] as unknown as Value }).go(100); near(p.of('x', p.run('block:middle-of-the-way')).Result as number, 500, 0.01, 'the same width: half of the way'); quiet(p);
});
