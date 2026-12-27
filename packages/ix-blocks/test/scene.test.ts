// The blocks for a 3D scene of one's own: played in the yard, and measured in numbers. How they look: look.mts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { changeProject } from '@artlux/ix-play';
import type { Project, Value } from '@artlux/ix-contracts';
import { Player } from './player.ts';
import { give } from './stage.ts';
import { faults, pointed, scaled, SCALES, sunny } from './yard.ts';

const asks = (p: Player, values: Record<string, Value>): Player => { const q = give(p.project, 'it', values); (p as { project: Project }).project = q; p.now = { ...p.now, play: changeProject(p.now.play, q) }; return p; };
const near = (a: number, b: number, by: number, say = ''): void => assert.ok(Math.abs(a - b) <= by, `${say} ${a} is not ${b}`), quiet = (p: Player): void => assert.deepEqual([...p.said], []);
const lum = (c: any): number => 0.2 * c.r + 0.7 * c.g + 0.1 * c.b;

test('they are fine for the check', () => { for (const p of [pointed(), sunny(), scaled()]) assert.deepEqual(faults(p), []); });
test('Point at it: softly to another thing, it stays on its thing while it goes, and it can stand outside', () => {
  const p = new Player(pointed()).go(1500), at = () => p.of('it').At as { x: number; y: number }; near(Number(p.of('it').Shown), 1, 1e-6); near(Number(p.of('it').Seen), 1, 0);
  let last = at(), most = 0; asks(p, { Thing: 'Bench' }); for (let k = 0; k < 40; k++) { p.go(1000 / 30); const q = at(); most = Math.max(most, Math.hypot(q.x - last.x, q.y - last.y)); last = q; } assert.ok(most > 5 && most < 160, `the longest step: ${most}`);
  const place = p.of('it').Place as { m: number[] }; near(place.m[12]!, (p.of('bench').Transform as { m: number[] }).m[12]!, 1e-6);
  asks(p, { Thing: '' }).go(200); const s = Number(p.of('it').Shown); assert.ok(s > 0 && s < 1); near((p.of('it').Place as { m: number[] }).m[14]!, 260, 1e-6, 'it does not leave the bench while it fades'); p.go(1000); near(Number(p.of('it').Shown), 0, 1e-6); quiet(p);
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
