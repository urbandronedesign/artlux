// The simulated floor: people keep their number through a sensor that trembles and loses them, and a visit that is kept plays again the same.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { areaMap, isPeople } from '@artlux/ix-contracts';
import type { PeopleFacts, Project } from '@artlux/ix-contracts';
import { autumn } from '@artlux/ix-contracts/fixtures';
import { playFrame, startPlay } from '@artlux/ix-play';
import { createFloor, FLOOR } from '../src/floor.ts';
import { createFeed } from '../src/shown.ts';
import { createSeeing } from '../src/seen.ts';
import type { SeenArea, TrackingSnapshot } from '../src/seen.ts';
import { createSim } from '../src/sim.ts';

const STEP = 1000 / 60;
function floor(real: boolean) {
  const f = createFloor(() => {}, { real }), seeing = createSeeing(); let t = 0, now: PeopleFacts | undefined;
  return { f, step: (at: number) => seeing.step(at, f.look(at)), run(ms: number, each: (l: PeopleFacts[string]) => void = () => {}) { for (const end = t + ms; t < end;) { t += STEP; now = seeing.step(t, f.look(t)); if (now) each(now[FLOOR.name]!); } return now?.[FLOOR.name]; } };
}

test('nobody has said anything yet: there is no sensor; then somebody stands where they were put, and walks where they are led', () => {
  const { f, run, step } = floor(false); assert.equal(run(500), undefined); assert.deepEqual(step(501), {}); f.add({ x: -2, y: 1 }); run(50); assert.equal(run(20)!.people.length, 0, 'not at once'); const l = run(300)!.people; assert.equal(l.length, 1); assert.ok(Math.hypot(l[0]!.x + 2, l[0]!.y - 1) < 0.02); assert.equal(l[0]!.speed, 0);
});
test('direction: 0 is up, 90 to the right, 180 down; and it stays when they stand', () => {
  for (const [to, want] of [[{ x: 0, y: -1.7 }, 0], [{ x: 2.5, y: 0 }, 90], [{ x: 0, y: 1.7 }, 180], [{ x: -2.5, y: 0 }, 270]] as const) { const { f, run } = floor(false), id = f.add({ x: 0, y: 0 })!; run(300); f.lead(id, to); run(400); const p = run(2000)!.people[0]!; assert.ok(Math.abs((p.direction - want + 540) % 360 - 180) <= 5, `${want}: ${p.direction}`); assert.ok(Math.hypot(p.x - to.x, p.y - to.y) < 0.02); }
});
test('as a real sensor sees it: two dots are one person, who keeps the number for many seconds', () => {
  const { f, run } = floor(true); f.add({ x: -2, y: 0 }); f.add({ x: 2, y: 0 }); let most = 0; const far: number[] = []; const ids = new Set<number>(); run(1000);
  run(60_000, a => { most = Math.max(most, a.people.length); for (const p of a.people) { ids.add(p.id); far.push(Math.hypot(p.y, Math.abs(p.x) - 2)); } });
  assert.equal(most, 2, 'nobody counts twice'); far.sort((a, b) => a - b); const mostly = far[Math.floor(far.length * 0.95)]!; assert.ok(mostly < 0.35, `they stand still, off by ${mostly} m`); /* While a person is lost, the tracker lets them walk on. */ assert.ok(far.at(-1)! < 2); assert.ok(ids.size >= 3 && ids.size <= 12, `lost and found again some times in a minute: ${ids.size} numbers`);
});
test('they walk about: so many come over an edge, and leave over one; at most 100 are there', () => {
  const { f, run } = floor(false); f.setAbout(7); run(2000); assert.equal(run(500)!.people.length, 7); f.setAbout(2); assert.equal(f.about, 2); assert.equal(run(15_000)!.people.length, 2); f.setAbout(99); assert.equal(f.about, 30);
  for (let i = 0; i < 100; i++) f.add({ x: i / 50 - 1, y: 0 }); assert.equal(f.people.length, 100); assert.equal(f.add({ x: 0, y: 0 }), null); f.clear(); assert.equal(run(1500)!.people.length, 0);
  const one = f.add({ x: 99, y: -99 })!; assert.deepEqual([f.people[0]!.x, f.people[0]!.y], [3.2, -1.8]); f.take(one); assert.equal(f.people.length, 0);
});
test('a sensor that is off: the last word stands for 1.2 s, then nobody is there; it comes back', () => {
  const { f, run } = floor(false); f.add({ x: 0, y: 0 }); run(1000); f.setOff(true); assert.equal(run(1000)!.people.length, 1); const a = run(300)!; assert.deepEqual([a.heard, a.people.length], [false, 0]); f.setOff(false); assert.equal(run(500)!.people.length, 1);
});
test('an hour with 30 people: every fact can be kept, nothing grows, and it takes little of an image', () => {
  const { f, run } = floor(true); f.setAbout(30); run(2000); const from = performance.now(); let n = 0, most = 0; run(3_600_000 / 10, a => { n++; most = Math.max(most, a.people.length); if (n % 997 === 0) assert.ok(isPeople({ a })); }); const ms = (performance.now() - from) / n;
  assert.ok(most > 15 && most <= 40, `${most}`); assert.ok(f.people.length <= 40); assert.ok(ms < 2, `${ms} ms for each image`);
});

test('a visit that is kept plays again the same, also on a PC where nobody walks; what is no floor is refused', () => {
  const base = autumn(), p: Project = { ...base, root: { ...base.root, nodes: { ...base.root.nodes, who: { use: 'artlux/people@1', at: [0, 0] } } } };
  const pc = () => {
    let real = 0; const feed = createFeed(), sim = createSim({ feed, table: { w: 1660, h: 930 }, clock: () => real }); let { play, out } = startPlay(p, 0, { table: sim.settings }), seen: string[] = []; feed.push(out);
    return { sim, take() { const l = seen; seen = []; return l; }, run(ms: number) { for (let i = 0; i < Math.round(ms / STEP); i++) { real += STEP; for (const f of sim.frames()) { ({ play, out } = playFrame({ ...play, settings: sim.settings }, f)); feed.push(out); const v = out.values['0/who']!, s = JSON.stringify([v.Ids, v.Points, v.Speed, v.Direction, out.fired.filter(x => x.node === 'who').map(x => x.pin)]); if (seen.at(-1) !== s) seen.push(s); } } } };
  };
  const a = pc(); a.sim.floor.setAbout(3); a.run(3000); a.sim.record(); a.run(50); a.take(); a.run(4000); const live = a.take().slice(0, 200); a.run(200); a.sim.stop();
  const file = JSON.parse(JSON.stringify(a.sim.recording)); assert.ok(file.items.some((i: object) => 'people' in i)); const b = pc(); assert.ok(b.sim.load(file)); b.sim.replay(); b.run(5000); const again = b.take(), at = again.indexOf(live[0]!); assert.ok(at >= 0); assert.deepEqual(again.slice(at, at + live.length), live); assert.equal(b.sim.speed, null);
  for (const people of [[], { a: { width: 0, height: 1, heard: true, people: [] } }, { a: { width: 1, height: 1, heard: true, people: [{ id: 1, x: 'a', y: 0, speed: 0, direction: 0 }] } }]) assert.equal(b.sim.load({ ...file, items: [{ t: 0, people }] }), false);
  // Only how the sensor sees is kept on this PC, never the people.
  a.sim.floor.setReal(false); const c = createSim({ feed: createFeed(), table: { w: 1660, h: 930 }, saved: JSON.parse(JSON.stringify(a.sim.save())) }); assert.equal(c.floor.real, false); assert.equal(c.floor.people.length, 0);
  const { floor: _, ...older } = JSON.parse(JSON.stringify(a.sim.save())); assert.equal(createSim({ feed: createFeed(), table: { w: 1660, h: 930 }, saved: older }).floor.real, true);
});

test('THE ENTRY: a source gives the snapshots of ArtLux Show, with areas by name; it goes before an empty simulated floor, also when it is silent; who is put on the floor keeps it away', () => {
  let real = 0, snap: TrackingSnapshot | null = null, there = false; const asked: number[] = [], sim = createSim({ feed: createFeed(), table: { w: 1660, h: 930 }, clock: () => real, sensor: t => { asked.push(t); return there ? { snap } : undefined; } });
  const run = (ms: number) => { let l: PeopleFacts = {}, n = 0; for (const end = real + ms; real < end;) { real += STEP; for (const f of sim.frames()) { l = f.people!; n++; } } return l; };
  const dot = (id: number, tx: number, ty: number, w: number, h: number) => ({ slot: id, id, tx, ty, u: tx / w + 0.5, v: ty / h + 0.5, updatedAt: 0 });
  assert.deepEqual(run(100), {}, 'no source, and nobody was put on the floor'); sim.floor.add({ x: 0, y: 0 }); assert.equal(run(500).Floor!.people.length, 1);
  // Two dots of one person on the floor, one hand on a wall, and an area whose size nobody has told yet.
  there = true; const before = asked.length; run(100); assert.deepEqual([asked.length, sim.hears, sim.floor.holds], [before, null, true], 'not asked while somebody stands on the simulated floor'); sim.floor.clear();
  snap = { surfaces: [{ surface: 'SOL', scaleX: 12.8, scaleY: 3.6, blobs: [dot(5, 4, 1, 12.8, 3.6), dot(9, 4.4, 1, 12.8, 3.6)] }, { surface: 'MUR', scaleX: 6, scaleY: 3, blobs: [dot(2, -1, -1, 6, 3)] }, { surface: 'NEW', scaleX: 0, scaleY: 0, blobs: [] }] };
  const l = run(1000); assert.deepEqual(Object.keys(l), ['SOL', 'MUR']); assert.ok(isPeople(l)); assert.deepEqual([l.SOL!.width, l.SOL!.height, l.SOL!.heard, l.SOL!.people.length], [12.8, 3.6, true, 1]);
  const [a] = l.SOL!.people, [b] = l.MUR!.people; assert.ok(Math.abs(a!.x - 4.2) < 0.01 && Math.abs(a!.y + 1) < 0.01, 'y goes down'); assert.ok(Math.abs(b!.x + 1) < 0.01 && Math.abs(b!.y - 1) < 0.01); assert.notEqual(a!.id, b!.id);
  snap = null; assert.equal(run(1000).SOL!.people.length, 1, 'the last word stands'); const off = run(400); assert.deepEqual([off.SOL!.heard, off.SOL!.people.length, off.MUR!.heard], [false, 0, false]); assert.equal(off.Floor, undefined, 'simulated people do not take its place');
  snap = { surfaces: [{ surface: 'SOL', scaleX: 12.8, scaleY: 3.6, blobs: [] }] }; assert.deepEqual([run(100).SOL!.heard, run(3000).SOL!.heard], [true, true], 'nobody there is no silence');
});
test('the floor of two projectors beside each other: twice as wide, kept on this PC; whoever stands outside comes to the edge', () => {
  const { f, run } = floor(false); f.setSize(12.8, 3.6); f.add({ x: 6, y: 0 }); assert.equal(run(500)!.width, 12.8); assert.ok(Math.abs(run(100)!.people[0]!.x - 6) < 0.01); assert.deepEqual(f.save(), { real: false, width: 12.8, height: 3.6 });
  const sim = createSim({ feed: createFeed(), table: { w: 1660, h: 930 } }); sim.floor.setSize(12.8, 3.6); const again = createSim({ feed: createFeed(), table: { w: 1660, h: 930 }, saved: JSON.parse(JSON.stringify(sim.save())) }).floor; assert.deepEqual([again.width, again.height], [12.8, 3.6]);
  f.setSize(6.4, 3.6); assert.equal(f.people[0]!.x, 3.2); f.setSize(0, 900); assert.deepEqual([f.width, f.height], [1, 40]); f.setSize(NaN, 3); assert.equal(f.width, 1);
});

test('with a floor in the room the simulated one is as large, and its people go the way of real ones; the written size waits', () => {
  let t = 0, floors: { width: number; height: number; areas: SeenArea[] } | undefined;
  const map = areaMap({ place: { by: 'numbers', width: 5, height: 2.5, x: 0.3, y: -0.2, turn: 0, mirror: false } }, { width: 1920, height: 1080 });
  const sim = createSim({ feed: createFeed(), table: { w: 1660, h: 930 }, clock: () => t, room: () => floors });
  sim.floor.setReal(false); sim.floor.setSize(8, 4); floors = { width: 5.6, height: 2.9, areas: [{ name: 'Floor', from: 'SOL', join: 0.8, map }] };
  sim.floor.add({ x: -0.95, y: 0.825 });
  let people: PeopleFacts = {};
  for (let i = 0; i < 60; i++) { t += STEP; for (const f of sim.frames()) people = f.people ?? people; }
  const at = people.Floor!.people[0]!.at!;
  assert.ok(Math.abs(at.x + 444) < 3 && Math.abs(at.y - 250) < 3, JSON.stringify(at));
  assert.deepEqual([sim.floor.width, sim.floor.height, sim.floor.laid], [5.6, 2.9, true]); assert.deepEqual(sim.floor.save(), { real: false, width: 8, height: 4 });
  floors = undefined; t += STEP; for (const f of sim.frames()) void f;
  assert.deepEqual([sim.floor.width, sim.floor.laid], [8, false]);
});
