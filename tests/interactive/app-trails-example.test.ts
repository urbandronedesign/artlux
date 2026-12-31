// examples/interactive-trails: the script gives the files of the tree, nothing is wrong in them, the room has no table, both blocks hear who is there,
// and the colours stay with their numbers. The sums are those of the file that the project carries (trails.mjs): no copy that could drift.
// What the two screens look like is asked in trails-example.cjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { libraryPins, type PeopleFacts, type Point, type Project } from '@artlux/ix-contracts';
import { playFrame, startPlay } from '@artlux/ix-play';
import { checkProject, openProject } from '@artlux/ix-project';
import { files } from '../../examples/interactive-trails/make-project.mts';
// @ts-expect-error: plain code of a ThreeJS node, without types.
import make, { born, colourOf, hueOf, stepOf } from '../../examples/interactive-trails/trails.mjs';

const dir = fileURLToPath(new URL('../../examples/interactive-trails/', import.meta.url));
/** A checkout on Windows may have other line ends: the words are what counts. */
const text = (f: string) => readFileSync(join(dir, f), 'utf8').replace(/\r\n/g, '\n');
const open = (): Project => { const o = openProject(Object.fromEntries(Object.keys(files).map(f => [f, text(f)]))); assert.ok('project' in o, JSON.stringify(o)); return o.project; };

test('the trails: as the script writes them, whole, without a table and without media', () => {
  for (const [f, written] of Object.entries(files)) assert.equal(text(f), written, `${f}: run examples/interactive-trails/make-project.mts again`);
  const listed = readdirSync(dir, { recursive: true }).map(f => String(f).replaceAll('\\', '/')).filter(f => /\.(json|svg|png|jpg|mp4)$/.test(f)).sort(); assert.deepEqual(listed, Object.keys(files).sort(), 'no file that the script does not write');
  const p = open(); assert.deepEqual(checkProject(p, libraryPins, () => false), []);
  assert.deepEqual(Object.values(p.room.outputs).map(o => [o.kind, o.name]), [['screen', 'Floor'], ['screen', 'Wall']]); assert.deepEqual(p.pucks, {});
  assert.deepEqual(Object.values(p.room.areas ?? {}).map(a => [a.name, a.kind, a.from, a.screens, a.join]), [['Floor', 'people', 'SOL', ['floor'], 0.8], ['Wall', 'touch', 'MUR', ['wall'], undefined]]);
  assert.ok(Object.keys(p.root.nodes).length <= 10, 'the first page is read at a glance');
  assert.equal(p.blocks.trails!.graph.nodes.light!.set!.Code, readFileSync(join(dir, 'trails.mjs'), 'utf8').replace(/\r\n/g, '\n'), 'the node holds the file');
  assert.deepEqual(p.blocks.trails!.inputs.map(i => i.name), ['Points', 'Ids', 'Shift', 'Amount', 'Life', 'Size', 'Spread', 'Brightness']);
});

test('people on the floor and hands on the wall reach their block, and each keeps its number when another leaves', () => {
  const p = open(); let { play, out } = startPlay(p, 0), t = 0;
  const facts = (floor: [number, number, number][], wall: [number, number, number][]): PeopleFacts => {
    const area = (l: [number, number, number][]) => ({ width: 5.825, height: 3.125, heard: true, people: l.map(([id, x, y]) => ({ id, x: x * 0.003125, y: y * 0.003125, speed: 0, direction: 0 })) });
    return { Floor: area(floor), Wall: area(wall) };
  };
  const go = (floor: [number, number, number][], wall: [number, number, number][]) => { for (let i = 0; i < 4; i++) { t += 50; ({ play, out } = playFrame(play, { t, touch: [], hands: [], people: facts(floor, wall) })); } };
  const of = (node: string, pin: string) => out.values[`0/${node}`]![pin] as unknown;
  const ids = (who: 'floorTrails' | 'wallTrails') => of(who === 'floorTrails' ? 'walkers' : 'hands', 'Ids') as number[];
  go([[1, -500, 0], [2, 0, 0], [3, 500, 0]], [[1, -200, 0], [2, 200, 0]]);
  const floor = of('walkers', 'Points') as Point[], wall = of('hands', 'Points') as Point[];
  assert.deepEqual([floor.length, wall.length], [3, 2]); assert.deepEqual(floor.map(q => Math.round(q.x)), [-500, 0, 500]);
  const before = ids('floorTrails'), hands = ids('wallTrails'); assert.equal(new Set([...before, ...hands]).size, 5, 'one row of numbers over both');
  // Both blocks draw, each with what its People says.
  const code = Object.keys(out.values).filter(k => /light$/.test(k)); assert.equal(code.length, 2, `${Object.keys(out.values)}`);
  go([[2, 0, 0], [3, 500, 0]], [[1, -200, 0], [2, 200, 0]]);
  assert.deepEqual(ids('floorTrails'), before.slice(1), 'the numbers stay when the first leaves, and so do the colours');
});

test('colours: by number, never by place; floor and wall never the same; neighbours far apart; equally light', () => {
  const floor = Array.from({ length: 30 }, (_, i) => stepOf(i + 1, 0)), wall = Array.from({ length: 30 }, (_, i) => stepOf(i + 1, 1));
  assert.equal(new Set([...floor, ...wall]).size, 60);
  const hue = (a: number, b: number) => { const d = Math.abs(hueOf(a) - hueOf(b)); return Math.min(d, 360 - d); };
  for (let i = 1; i < 30; i++) { assert.ok(hue(floor[i]!, floor[i - 1]!) > 60); assert.ok(hue(floor[i]!, wall[i]!) > 100); }
  // Among a dozen at once, on both screens, no two look alike.
  const all = [...floor.slice(0, 6), ...wall.slice(0, 6)];
  all.forEach((a, i) => all.slice(i + 1).forEach(b => assert.ok(hue(a, b) > 8, `${a} and ${b}`)));
  const light = ([r, g, b]: number[]) => { const lin = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), R = lin(r!), G = lin(g!), B = lin(b!); return Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B) * 0.2104542553 + Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B) * 0.793617785 - Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B) * 0.0040720468; };
  for (const s of [...floor, ...wall]) { const c = colourOf(s); assert.ok(c.every((v: number) => v >= 0 && v <= 1)); assert.ok(Math.abs(light(c) - 0.74) < 0.01, `${s}: ${light(c)}`); assert.ok(Math.max(...c) - Math.min(...c) > 0.3, `${s} is strong`); }
});

test('born along the way: as many at 30 as at 60 images a second, no gap for a fast one, some for who stands', () => {
  const run = (fps: number, speed: number, seconds: number) => {
    const e = { carry: 0, first: 0, each: 0 }, at: number[] = [];
    for (let i = 0; i < seconds * fps; i++) { const way = speed / fps, n = born(e, way, 1 / fps, 6, 16); for (let j = 0; j < n; j++) at.push((i + e.first + j * e.each) * way); }
    return at;
  };
  for (const speed of [320, 1500]) {
    const a = run(30, speed, 2), b = run(60, speed, 2);
    assert.ok(Math.abs(a.length - b.length) <= 1); a.forEach((x, i) => { if (i < b.length) assert.ok(Math.abs(x - b[i]!) < 1e-6, `${x} ${b[i]}`); });
    const gaps = a.slice(1).map((x, i) => x - a[i]!); assert.ok(Math.max(...gaps) <= 6.001, 'no gap');
  }
  const still = run(60, 0, 2); assert.ok(still.length >= 31 && still.length <= 32);
});

test('it runs for days: the time that the card is told stays short, and no light jumps when it is counted anew', () => {
  const layer = make({ THREE, stage: { width: 1920, height: 1080 } }).layer({ seed: 1 }), DAYS = 3 * 86_400_000;
  const ring = layer.group.children.find((c: THREE.Points) => (c.geometry as THREE.BufferGeometry).getAttribute('aLife')) as THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>, clock = () => ring.material.uniforms.uClock!.value as number;
  const at = (t: number, x: number) => layer.update({ t, since: 0, inputs: { Points: [{ x, y: 0 }], Ids: [1], Shift: 0, Amount: 1, Life: 3.5, Size: 1, Spread: 1, Brightness: 1 } });
  let most = 0, turns = 0, was = 0;
  for (let t = DAYS; t < DAYS + 3_700_000; t += t % 3_600_000 < 3_000 || t % 3_600_000 > 3_597_000 || turns === 0 && t < DAYS + 3_000 ? 16 : 500) {
    const life = ring.geometry.getAttribute('aLife').array, before = life[0]!, old = clock(), dt = t / 1000 - was;
    at(t, (t / 20) % 400);
    if (was && clock() < old) { turns++; if (ring.geometry.getAttribute('aLife').array[0] !== before) assert.ok(Math.abs((clock() - ring.geometry.getAttribute('aLife').array[0]!) - (old - before) - dt) < 0.002, 'a light is as old as it was'); }
    most = Math.max(most, clock()); was = t / 1000;
  }
  assert.ok(turns >= 1, 'it was counted anew'); assert.ok(most <= 3601, `${most}`);
});
