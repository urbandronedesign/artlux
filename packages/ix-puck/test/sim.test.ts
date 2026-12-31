// The simulated table goes through the real recognition, and a visit that is kept plays again the same.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { autumn } from '@artlux/ix-contracts/fixtures';
import type { LogLine, Project, PuckId, TableEvent } from '@artlux/ix-contracts';
import { changeProject, playFrame, startPlay, testFeet } from '@artlux/ix-play';
import { createFeed } from '../src/shown.ts';
import { createSim } from '../src/sim.ts';

function table(project: Project = autumn(), saved?: unknown) {
  let real = 0;
  const feed = createFeed(), sim = createSim({ feed, table: { w: 1660, h: 930 }, clock: () => real, saved });
  let { play, out } = startPlay(project, 0, { table: sim.settings }), log: LogLine[] = [], most = 0;
  const touches: TableEvent[] = [];
  feed.push(out);
  const image = (ms = 1000 / 60) => { real += ms; let n = 0; for (const f of sim.frames()) { n++; ({ play, out } = playFrame({ ...play, settings: sim.settings }, f)); log.push(...out.log); touches.push(...out.touches); feed.push(out); } most = Math.max(most, n); };
  const run = (ms: number) => { for (let i = 0; i < Math.round(ms * 60 / 1000); i++) image(); };
  const press = (node: string, puck: PuckId = 1) => { const r = Object.values(play.visit.runs).find(r => r.part === 'puck:menu' && r.puck === puck)!; sim.hand({ kind: 'press', run: r.id, node, pin: 'Pressed' }); };
  return { sim, feed, image, run, press, wait: (ms: number) => { real += ms; }, poses: () => out.pucks.map(p => ({ puck: p.puck, x: Math.round(p.at.x), y: Math.round(p.at.y), angle: Math.round(p.angle), state: p.state })), change(p: Project) { play = changeProject(play, p); }, take() { const l = log; log = []; return l; }, clock: () => real, events: touches, get visit() { return play.visit; }, get most() { return most; }, get out() { return out; } };
}

test('a puck is found where it stands and as it is turned, also with trembling feet; the other printed ones too', () => {
  for (const noise of [false, true]) for (const [a, b] of [[1, 2], [3, 9], [10, 6]] as const) {
    const t = table(); t.sim.setPrinted(1, a); t.sim.setPrinted(2, b); t.sim.setNoise(noise); t.sim.move(1, 300, 400); t.sim.turn(1, 90); t.sim.move(2, 900, 500); t.run(500);
    const [p, q] = t.poses(); assert.deepEqual([p!.puck, q!.puck], [1, 2], `${a}, ${b}`); assert.ok(Math.abs(p!.x - 300) <= 1 && Math.abs(p!.y - 400) <= 1 && Math.abs(p!.angle - 90) <= 3 && Math.abs(q!.x - 900) <= 1);
  }
});
test('lost feet are not a lifted puck; lifted is', () => {
  const t = table(); t.sim.move(1, 300, 400); t.run(500); const run = t.visit.pucks[1]!.run; t.sim.lose(1); t.run(300);
  assert.equal(t.poses()[0]!.state, 'lost'); t.run(700); assert.equal(t.poses()[0]!.state, 'here'); assert.equal(t.visit.pucks[1]!.run, run, 'the same page, never closed');
  t.sim.put(1, false); t.run(1500); assert.deepEqual(t.poses(), []); assert.equal(t.visit.pucks[1]!.run, run, 'it may come back'); t.run(1500); assert.equal(t.visit.pucks[1]!.here, false);
});
test('four fingers, and one that stays', () => {
  const t = table(), ids = [100, 200, 300, 400, 500].map(x => t.sim.finger({ x, y: 100 }, x === 200)); assert.equal(ids[4], null); t.run(200); assert.equal(t.sim.points.length, 4);
  for (const id of ids) if (id !== null && !t.sim.fingers.get(id)!.stays) t.sim.lift(id); t.run(100); assert.deepEqual(t.sim.points.map(p => p.x), [200]);
});

/** A visit: a puck lands, a page is opened, a dial is turned, the piece is started. */
function visit(t: ReturnType<typeof table>) {
  t.sim.move(1, 300, 400); t.run(500); t.sim.record(); t.run(700); t.press('light'); t.run(400);
  for (let i = 0; i < 20; i++) { t.sim.hand({ kind: 'turn', channel: 'hour', value: 10 + i / 2, puck: 1 }); t.image(); }
  t.run(300); t.press('back'); t.run(300); t.sim.move(2, 900, 500); t.run(500); t.press('start', 2); t.run(600); t.sim.put(1, false); t.run(1500); t.sim.stop();
}
const states = (l: LogLine[]) => { const from = l.findLast(x => /new visit/i.test(x.text))?.t ?? l[0]!.t; return l.filter(x => x.kind === 'enter' && x.t >= from).map(x => ({ state: x.state, t: Math.round((x.t - from) / 40) })); };
test('a kept visit plays again the same: the same states at the same moments, at any speed, also from a file', () => {
  const t = table(); visit(t);
  const first = t.take().filter(l => l.kind === 'enter').map(l => l.state), r = JSON.parse(JSON.stringify(t.sim.recording)); assert.ok(first.includes('eve') || first.includes('day'));
  const seen: ReturnType<typeof states>[] = [];
  for (const speed of [1, 4]) {
    const u = table(); u.run(100); assert.ok(u.sim.load(r)); u.take(); u.sim.replay(speed); let n = 0; while (u.sim.speed !== null) { u.image(); if (++n > 5000) assert.fail('it never ends'); }
    assert.ok(Math.abs(n / 60 * 1000 * speed - r.length) < 200, `${speed}×: ${n} images`); assert.equal(u.sim.missed, 0);
    seen.push(states(u.take())); assert.equal(u.visit.channels.hour, 19.5); assert.deepEqual([u.sim.pucks[1].on, u.sim.pucks[2].on, u.sim.pucks[2].x], [false, true, 900], 'the table stays as the replay left it');
  }
  assert.deepEqual(seen[0]!.map(s => s.state), seen[1]!.map(s => s.state)); for (const [i, s] of seen[0]!.entries()) assert.ok(Math.abs(s.t - seen[1]![i]!.t) <= 1, 'the same moment');
  assert.deepEqual(seen[0]!.map(s => s.state).slice(-3), first.slice(-3));
});
test('again on the same table, and after a change of the piece: a button that is gone is counted, the rest goes on', () => {
  const t = table(); visit(t); t.take(); t.sim.replay(4); while (t.sim.speed !== null) t.image(); assert.equal(t.sim.missed, 0); assert.ok(t.take().some(l => l.state === 'l'));
  const p = autumn(); delete p.root.nodes.puck; p.root.wires = p.root.wires.filter(w => w.from[0] !== 'puck'); t.change(p); t.image(); t.sim.replay(8); while (t.sim.speed !== null) t.image(); assert.equal(t.sim.missed, 3);
});
test('what is kept on this PC comes back; what is damaged does not', () => {
  const t = table(); t.sim.move(1, 300, 400); t.sim.setPrinted(1, 2); assert.deepEqual(t.sim.printed, [2, 1], 'two pucks never have the same number'); t.sim.setSides(['left']); const s = JSON.parse(JSON.stringify(t.sim.save()));
  assert.deepEqual(table(autumn(), s).sim.save(), s); for (const bad of [null, {}, { ...s, printed: [1, 1] }, { ...s, sides: ['up'] }, { ...s, pucks: { 1: { on: true } } }]) assert.deepEqual(table(autumn(), bad).sim.printed, [1, 2]);
  for (const bad of [null, {}, { format: 1, length: 5, items: [{ t: 0 }] }, { format: 2, length: 5, items: [] }]) assert.equal(t.sim.load(bad), false);
});
test('a replay always ends, also when the last hand came after the last image, or the file says a shorter length', () => {
  const t = table(); t.sim.move(1, 300, 400); t.run(500); t.sim.record(); t.run(300); t.wait(9); t.sim.hand({ kind: 'turn', channel: 'hour', value: 20, puck: 1 }); t.sim.stop();
  const r = t.sim.recording!; assert.ok(r.length >= r.items.at(-1)!.t);
  for (const length of [r.length, 0]) { const u = table(); u.run(50); assert.ok(u.sim.load({ ...r, length })); u.sim.replay(4); let n = 0; while (u.sim.speed !== null) { u.image(); assert.ok(++n < 2000, 'it never ends'); } assert.equal(u.visit.channels.hour, 20); }
});
test('a kept visit knows which printed pucks it was made with', () => {
  const t = table(); t.sim.setPrinted(1, 5); t.sim.setPrinted(2, 9); visit(t); const r = JSON.parse(JSON.stringify(t.sim.recording)); assert.deepEqual(r.printed, [5, 9]);
  const u = table(); u.run(100); assert.ok(u.sim.load(r)); u.sim.replay(4); while (u.sim.speed !== null) u.image(); assert.equal(u.sim.missed, 0); assert.equal(u.visit.channels.hour, 19.5); assert.deepEqual(u.sim.printed, [5, 9]);
  const { printed: _, ...old } = r; assert.ok(table().sim.load(old), 'an old file still opens'); assert.ok(!table().sim.load({ ...r, printed: [5, 5] })); assert.ok(!table().sim.load({ ...r, printed: 'x' }));
});
test('a hand on the real table takes over from the simulated ones, and they come back only when somebody puts them back', () => {
  const t = table(), at = (points: { id: number; x: number; y: number }[]) => t.sim.report({ t: t.clock(), points });
  t.sim.move(1, 300, 400); t.sim.finger({ x: 900, y: 100 }, true); t.run(500); assert.equal(t.sim.real, false); assert.equal(t.sim.fingers.size, 1);
  const feet = testFeet(2, 1000, 500, 45).map((f, i) => ({ id: 3 + i, x: f.x, y: f.y })); at(feet); assert.equal(t.sim.real, true); assert.deepEqual([t.sim.pucks[1].on, t.sim.fingers.size], [false, 0]);
  // While it lasts the mouse can do nothing.
  t.sim.move(1, 500, 500); t.sim.put(1); assert.equal(t.sim.finger({ x: 1, y: 1 }), null); assert.equal(t.sim.pucks[1].on, false);
  t.run(1500); assert.deepEqual(t.poses().map(p => [p.puck, p.x, p.y, p.angle]), [[2, 1000, 500, 45]], 'lying still, it reports nothing more, and it is still there');
  at([]); t.run(1200); assert.deepEqual(t.poses(), []); assert.equal(t.sim.real, true); t.run(500); assert.equal(t.sim.real, false); assert.deepEqual([t.sim.pucks[1].on, t.sim.pucks[2].on], [false, false], 'no puck appears by itself'); t.sim.put(1); assert.equal(t.sim.pucks[1].on, true);
});
test('a mouse in the window of the table is one more finger; a tap between two images is not lost, and its time is its own', () => {
  const t = table(); t.sim.move(1, 300, 400); t.run(500);
  const p = { id: 1, x: 1200, y: 200 }, from = t.clock(), said = t.events.length;
  t.sim.report({ t: from + 3, points: [{ ...p, mouse: true }] }); t.sim.report({ t: from + 9, points: [] }); t.image(); assert.equal(t.sim.real, false); assert.equal(t.sim.pucks[1].on, true); t.run(300);
  assert.deepEqual(t.events.slice(said).flatMap(e => (e.kind === 'finger' && e.phase !== 'move' ? [e.phase] : [])), ['down', 'up']);
  // A replay is stopped by a real hand.
  t.sim.record(); t.run(300); t.sim.stop(); t.sim.replay(); t.run(200); assert.equal(t.sim.speed, 1); t.sim.report({ t: t.clock(), points: [p] }); assert.equal(t.sim.speed, null); assert.equal(t.sim.real, true);
});
test('the clock on the wall: a kept visit has its own hour, also after midnight', () => {
  let real = 0; const feed = createFeed(), wall = { ms: 86_399_500, day: 7 }, sim = createSim({ feed, table: { w: 1660, h: 930 }, clock: () => real, wall: () => ({ ms: wall.ms, day: wall.day }) });
  const seen = (ms: number) => { real += ms; return [...sim.frames()].map(f => f.clock!); };
  sim.record(); assert.deepEqual(seen(1000), [wall]); sim.stop(); Object.assign(wall, { ms: 1000, day: 3 }); sim.replay();
  const all: { ms: number; day: number }[] = []; while (sim.speed !== null) all.push(...seen(100));
  assert.deepEqual(all[0], { ms: 86_399_500, day: 7 }); assert.deepEqual(all.at(-1), { ms: 500, day: 1 }); assert.deepEqual(seen(16), [{ ms: 1000, day: 3 }]);
});
test('the date of a kept visit is its own, goes on after midnight, and an old visit has none', () => {
  let real = 0; const wall = { ms: 86_399_500, day: 4, date: '2026-12-31' }, sim = createSim({ feed: createFeed(), table: { w: 1660, h: 930 }, clock: () => real, wall: () => ({ ...wall }) });
  const seen = (ms: number) => { real += ms; return [...sim.frames()].map(f => f.clock!.date); };
  sim.record(); seen(1000); sim.stop(); wall.date = '2027-06-01'; sim.replay(); const all: unknown[] = []; while (sim.speed !== null) all.push(...seen(100));
  assert.deepEqual([all[0], all.at(-1), seen(16)], ['2026-12-31', '2027-01-01', ['2027-06-01']]);
});
test('the lengths of the films: a kept visit has its own, also those that came in the middle', () => {
  let real = 0, films: Record<string, number> | undefined = { 'assets/sea.mp4': 8000 }; const sim = createSim({ feed: createFeed(), table: { w: 1660, h: 930 }, clock: () => real, films: () => films });
  const seen = (ms: number) => { real += ms; return [...sim.frames()].map(f => f.films); };
  sim.record(); assert.deepEqual(seen(500), [films]); const more = films = { ...films, 'assets/sun.mp4': 4000 }; assert.equal(seen(500)[0], films); seen(500); sim.stop(); assert.equal(sim.recording!.items.filter(i => 'films' in i).length, 1);
  films = { 'assets/sea.mp4': 1 }; const kept = JSON.parse(JSON.stringify(sim.recording)); assert.equal(sim.load({ ...kept, films: { a: 'x' } }), false); assert.equal(sim.load(kept), true); sim.replay();
  const all: unknown[] = []; while (sim.speed !== null) all.push(...seen(100));
  assert.deepEqual(all[0], { 'assets/sea.mp4': 8000 }); assert.deepEqual(all.at(-1), more); assert.deepEqual(seen(16), [films]);
  // An old one without them: none, and not those of today.
  const { films: _, ...old } = kept; old.items = old.items.filter((i: object) => !('films' in i)); assert.equal(sim.load(old), true); sim.replay(); assert.equal(seen(100)[0], undefined);
});
test('a glass that says how many points it sees: more fingers than four when it can, never fewer; one that says nothing changes nothing', () => {
  const t = table(), was = t.sim.settings.maxFingers; t.sim.report({ t: t.clock(), points: [] }); assert.deepEqual([t.sim.sees, t.sim.settings.maxFingers], [0, was]);
  t.sim.report({ t: t.clock(), sees: 40, points: [] }); assert.deepEqual([t.sim.sees, t.sim.settings.maxFingers], [40, 34]); t.sim.setPrinted(1, 5); assert.equal(t.sim.settings.maxFingers, 34, 'also with other pucks');
  t.sim.report({ t: t.clock(), sees: 5, points: [] }); assert.equal(t.sim.settings.maxFingers, was);
});
test('fingers on the screens: none is lost between two images, and a kept visit has them again', () => {
  let real = 0; const sim = createSim({ feed: createFeed(), table: { w: 1660, h: 930 }, clock: () => real }), p = (id: number, x: number) => ({ id, x, y: 0, output: 'wall' });
  const next = (ms = 16) => { real += ms; return [...sim.frames()].map(f => f.screens ?? null); };
  sim.record(); assert.deepEqual(next(), [null]);
  sim.onScreens({ points: [p(1, 0)], ups: [] }); assert.deepEqual(next(), [{ points: [p(1, 0)], ups: [] }]);
  // Only moves: the last one is enough.
  sim.onScreens({ points: [p(1, 5)], ups: [] }); sim.onScreens({ points: [p(1, 9)], ups: [] }); assert.deepEqual(next(), [{ points: [p(1, 9)], ups: [] }]);
  // A whole tap of another one between two images.
  sim.onScreens({ points: [p(1, 9), p(2, 50)], ups: [] }); sim.onScreens({ points: [p(1, 9)], ups: [2] }); assert.deepEqual(next(), [{ points: [p(1, 9), p(2, 50)], ups: [] }, { points: [p(1, 9)], ups: [2] }]);
  assert.deepEqual(next(), [{ points: [p(1, 9)], ups: [] }], 'an up counts once'); sim.onScreens({ points: [], ups: [] }); assert.deepEqual(next(), [null], 'taken back');
  next(100); sim.stop(); const kept = JSON.parse(JSON.stringify(sim.recording)); assert.equal(sim.load({ ...kept, items: [{ t: 0, screens: [{ id: 'x' }], ups: [] }] }), false); assert.equal(sim.load(kept), true); sim.replay();
  const seen: string[] = []; while (sim.speed !== null) for (const s of next(5)) { const t = s ? `${s.points.map(q => `${q.id}:${q.x}`).join(' ')}|${s.ups}` : ''; if (t !== seen.at(-1)) seen.push(t); }
  assert.deepEqual(seen, ['', '1:0|', '1:9|', '1:9 2:50|', '1:9|2', '1:9|', '']);
});

// ── a third puck to choose from ──
/** The same piece, and its third puck has a page. */
const three = (): Project => { const p = autumn(); p.root.nodes.third = { use: 'puck:menu', at: [0, 900], puck: 3 }; p.root.wires.push({ from: ['third', 'Puck UI'], to: ['table', 'Puck UI'] }); return p; };
function choice(saved?: unknown) { const t = table(three(), saved); t.sim.setPucks([1, 2, 3]); return t; }
test('a project with two shows two, and what is kept has no third', () => {
  const t = table(); assert.deepEqual([t.sim.known, t.sim.printed], [[1, 2], [1, 2]]); assert.deepEqual(Object.keys(t.sim.save().pucks), ['1', '2']); assert.equal('third' in t.sim.save(), false); assert.equal(t.sim.settings.pucks.length, 2); t.sim.move(1, 300, 400); t.sim.record(); t.run(300); t.sim.stop(); assert.equal('third' in t.sim.recording!, false);
});
test('three to choose from, two play: the third waits, and comes when one is lifted', () => {
  const t = choice(); t.sim.move(1, 300, 400); t.sim.move(2, 900, 400); t.run(500); t.sim.move(3, 600, 650); t.run(1500);
  assert.deepEqual([t.poses().map(p => p.puck), t.out.waiting?.map(p => p.puck)], [[1, 2], [3]]); t.sim.put(2, false); t.run(1600); assert.deepEqual([t.poses().map(p => p.puck), t.out.waiting ?? []], [[1, 3], []]); assert.ok(t.visit.pucks[3]!.run);
  t.sim.setPucks([1, 2]); t.run(1600); assert.deepEqual([t.poses().map(p => p.puck), t.sim.pucks[3].on], [[1], false], 'the piece has no third any more');
});
test('the numbers on three: all different, any of the ten; an old visit of two still plays with a third there', () => {
  const t = choice(), [a, b, c] = t.sim.printed; assert.equal(new Set([a, b, c]).size, 3); assert.deepEqual([a, b], [1, 2], 'those that were chosen stay'); t.sim.setPrinted(3, 1); assert.deepEqual(t.sim.printed, [c, 2, 1], 'they change places'); t.sim.setPrinted(3, 7); t.sim.move(3, 500, 500); t.run(500); assert.deepEqual(t.poses().map(p => p.puck), [3]);
  const again = choice(JSON.parse(JSON.stringify(t.sim.save()))); assert.deepEqual([again.sim.printed, again.sim.pucks[3].x], [[c, 2, 7], 500]);
  const old = table(); visit(old); const kept = JSON.parse(JSON.stringify(old.sim.recording)), n = choice(); assert.ok(n.sim.load(kept)); n.sim.replay(); for (let i = 0; i < 2000 && n.sim.speed !== null; i++) n.image(); assert.equal(n.sim.missed, 0); assert.equal(n.sim.settings.pucks.length, 3, 'afterwards it knows three again');
  for (const third of [1, 99, 'x', null]) assert.equal(n.sim.load({ ...kept, printed: [1, 2], third }), false, String(third));
});
test('a visit with three is kept, and plays again the same', () => {
  const t = choice(); t.sim.move(1, 300, 400); t.sim.move(3, 900, 400); t.run(500); t.sim.record(); t.run(400); t.sim.move(2, 600, 600); t.run(600); t.sim.put(1, false); t.run(1600); t.sim.stop(); const end = t.poses(), rec = JSON.parse(JSON.stringify(t.sim.recording)); assert.deepEqual(end.map(p => p.puck), [2, 3]); assert.equal(rec.third, t.sim.printed[2]);
  const n = choice(); assert.ok(n.sim.load(rec)); n.sim.replay(); for (let i = 0; i < 2000 && n.sim.speed !== null; i++) n.image(); assert.deepEqual(n.poses(), end); assert.deepEqual([1, 2, 3].map(p => n.sim.pucks[p as PuckId].on), [false, true, true]);
});
test('what the devices of the room said is kept with the visit, and comes again at its time, each message once', () => {
  const fact = (n: number, heard = true) => ({ board: { kind: 'websocket' as const, there: true, open: true, now: { n }, ...(heard && { heard: [{ name: 'n', value: n }] }) } });
  let real = 0, talk: ReturnType<typeof fact> = fact(1, false); const sim = createSim({ feed: createFeed(), table: { w: 1660, h: 930 }, clock: () => real, talk: () => talk });
  const seen = (ms: number) => { real += ms; return [...sim.frames()].map(f => f.talk?.board); };
  sim.record(); seen(100); talk = fact(2); seen(100); talk = fact(2, false); seen(100); talk = fact(3); seen(100); talk = fact(3, false); seen(100); sim.stop();
  const kept = JSON.parse(JSON.stringify(sim.recording)); talk = fact(99);
  assert.equal(sim.load({ ...kept, items: [{ t: 0, talk: { a: { kind: 'x' } } }] }), false); assert.equal(sim.load(kept), true); sim.replay();
  const all = Array.from({ length: 40 }, () => seen(16)).flat().slice(0, -5);
  assert.deepEqual(all.flatMap(f => f?.heard?.map(h => h.value) ?? []).filter(v => v !== 99), [2, 3]); assert.equal(all.find(f => f)!.now!.n, 1);
});

test('objects: put down, moved and taken away; kept with the table, and played again the same', () => {
  const base = autumn(), p: Project = { ...base, room: { ...base.room, objects: { stone: { name: 'Stone', width: 80, depth: 60 }, cup: { name: 'Cup', width: 80, depth: 80 } } }, root: { ...base.root, nodes: { ...base.root.nodes, look: { use: 'artlux/table-object@1', set: { Object: 'stone' }, at: [0, 0] } } } };
  let real = 0; const feed = createFeed(), sim = createSim({ feed, table: { w: 1660, h: 930 }, clock: () => real, objects: p.room.objects });
  let { play, out } = startPlay(p, 0, { table: sim.settings }); feed.push(out); let seen: string[] = [];
  const run = (ms: number) => { for (let i = 0; i < Math.round(ms * 60 / 1000); i++) { real += 1000 / 60; for (const f of sim.frames()) { ({ play, out } = playFrame({ ...play, settings: sim.settings }, f)); feed.push(out); const v = out.values['0/look']!, s = JSON.stringify([v.Here, v.At, v.Angle]); if (seen.at(-1) !== s) seen.push(s); } } };
  run(200); assert.equal(sim.standing.length, 0); sim.placeObject('stone', { on: true, x: 300, y: 200 }); sim.placeObject('ghost', { on: true }); const same = sim.standing; run(100); assert.equal(sim.standing, same, 'the same list while nothing moves'); assert.equal(out.values['0/look']!.Here, true);
  sim.record(); run(200); seen = []; sim.placeObject('stone', { x: 5000, angle: -90 }); run(200); sim.placeObject('stone', { on: false }); run(200); sim.placeObject('cup', { on: true }); sim.placeObject('stone', { on: true, x: 700 }); run(300); sim.stop();
  const live = seen.slice(-3); assert.equal(live.length, 3); const file = JSON.parse(JSON.stringify(sim.recording)); assert.deepEqual(sim.standing.map(o => o.object), ['stone', 'cup']);
  // Whoever plays it again has other things on the table now: they are not in it.
  sim.placeObject('cup', { on: false }); sim.placeObject('stone', { on: false }); assert.ok(sim.load(file)); seen = []; sim.replay(); sim.placeObject('stone', { x: 1 }); run(300); assert.equal(sim.objects.find(o => o.id === 'stone')!.on, true); run(2500);
  assert.equal(sim.speed, null); assert.deepEqual(seen.slice(-3), live); assert.deepEqual(sim.standing.map(o => o.object), ['stone', 'cup'], 'the table stays as the replay left it');
  assert.equal(sim.load({ ...file, items: [{ t: 0, objects: [{ object: 'stone', at: { x: 'a', y: 0 }, angle: 0 }] }] }), false);
  const back = createSim({ feed: createFeed(), table: { w: 1660, h: 930 }, saved: JSON.parse(JSON.stringify(sim.save())), objects: p.room.objects }); assert.deepEqual(back.standing, sim.standing);
  sim.setObjects({ cup: p.room.objects!.cup! }); assert.deepEqual(sim.standing.map(o => o.object), ['cup']); sim.setObjects(p.room.objects); assert.equal(sim.standing.length, 2, 'Undo brings it back where it was');
});

test('the live senders that run: in each image, and a kept visit has its own, not those of the day it is played', () => {
  const p: Project = { ...autumn(), root: { ...autumn().root, nodes: { ...autumn().root.nodes, cam: { use: 'artlux/ndi-receiver@1', set: { Source: 'Cam' }, at: [0, 0] } } } };
  let real = 0, on: readonly string[] = ['ndi/Cam']; const feed = createFeed(), sim = createSim({ feed, table: { w: 1660, h: 930 }, clock: () => real, feeds: () => on });
  let { play, out } = startPlay(p, 0, { table: sim.settings, feeds: on }); feed.push(out); const seen: unknown[] = [];
  const run = (ms: number) => { for (let i = 0; i < Math.round(ms * 60 / 1000); i++) { real += 1000 / 60; for (const f of sim.frames()) { ({ play, out } = playFrame({ ...play, settings: sim.settings }, f)); feed.push(out); const v = out.values['0/cam']!.Running; if (seen.at(-1) !== v) seen.push(v); } } };
  sim.record(); run(200); on = []; run(200); on = ['ndi/Cam']; run(200); sim.stop(); assert.deepEqual(seen, [true, false, true]);
  const file = JSON.parse(JSON.stringify(sim.recording)); on = []; run(100); assert.ok(sim.load(file)); seen.length = 0; sim.replay(); run(3000); assert.equal(sim.speed, null);
  assert.deepEqual(seen, [true, false, true, false], 'as it was, and then as it is now');
  assert.equal(sim.load({ ...file, feeds: [1] }), false); assert.equal(sim.load({ ...file, items: [{ t: 0, feeds: 'ndi/Cam' }] }), false);
});
