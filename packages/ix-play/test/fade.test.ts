// A fade through the whole chain: hands, logic, graph and room (build.md §5).
import test from 'node:test';
import assert from 'node:assert/strict';
import type { Hand, Picture, PlayOut, Project } from '@artlux/ix-contracts';
import { evaluateRoom } from '@artlux/ix-room';
import { autumn } from '@artlux/ix-contracts/fixtures';
import { playFrame, restorePlay, savePlay, startPlay } from '../src/index.ts';
import { freeze, json } from './help.ts';

const HOUR = 6;   // light 0.5
/** day --word--> eve --word--> day …, each half a second. The hour is still, so the strip stands still in each block. */
function piece(fade: number, still = true): Project {
  const p = autumn(), m = p.root.nodes.logic!.machine!;
  p.channels.hour!.start = HOUR; p.channels.other = { ...p.channels.hour!, name: 'light/other', start: 12 };
  p.root.nodes.eve!.in = { 'Time Of Day': { channel: 'other' } };
  p.root.nodes.go = { use: 'artlux/button@1', at: [0, 0] }; p.root.wires.push({ from: ['go', 'Pressed'], to: ['logic', 'next'] });
  m.first = still ? 'day' : 'rest';
  m.arrows = [['rest', 'day'], ['day', 'eve'], ['eve', 'day']].map(([from, to], i) => ({ id: `f${i}`, from: from!, to: to!, when: { word: 'next' }, fade }));
  return freeze(p);
}
/** Images at `hz`, and besides at the moments to compare. */
function run(p: Project, hz: number, presses: number[], looks: number[], save = false): Map<number, PlayOut> {
  const end = Math.max(...looks), times = [...new Set([...Array.from({ length: Math.ceil(end * hz / 1000) }, (_, i) => (i + 1) * 1000 / hz), ...looks])].filter(t => t <= end).sort((a, b) => a - b), out = new Map<number, PlayOut>();
  let { play } = startPlay(p, 0), was = 0;
  for (const t of times) {
    const hands: Hand[] = presses.filter(x => x > was && x <= t).map(x => ({ t: x, kind: 'press', run: 0, node: 'go', pin: 'Pressed' })), r = playFrame(play, { t, touch: [], hands });
    play = r.play; was = t; out.set(t, r.out); assert.deepEqual(r.out.problems, []);
    if (save) { const back = restorePlay(p, json(savePlay(play))); assert.ok(back.ok); play = back.play; }
  }
  return out;
}
const layers = (o: PlayOut) => o.room.screens.wall!.map(l => ({ key: l.key, opacity: l.opacity, time: l.picture.kind === 'film' ? l.picture.time : -1 }));
const near = (a: number, b: number, e: number, what = '') => assert.ok(Math.abs(a - b) <= e, `${what} ${a} is not ${b}`);

test('two films: two layers, the opacities of the straight line, and no player starts again', () => {
  const o = run(piece(500), 60, [1000], [900, 1000, 1125, 1250, 1375, 1499, 1500, 1600]);
  assert.deepEqual(layers(o.get(900)!), [{ key: 'film:1/tl/1', opacity: 1, time: 900 }]);
  for (const t of [1125, 1250, 1375, 1499]) {
    const [a, b, ...more] = layers(o.get(t)!); assert.deepEqual(more, []);
    assert.deepEqual([a!.key, a!.opacity, b!.key], ['film:1/tl/1', 1, 'film:2/tl/1']); near(a!.time, t, 1e-6); near(b!.time, t - 1000, 1e-6); near(b!.opacity, (t - 1000) / 500, 1e-9);
  }
  for (const t of [1500, 1600]) assert.deepEqual(layers(o.get(t)!).map(l => [l.key, l.opacity]), [['film:2/tl/1', 1]]);
  // From image to image: a player only ever goes forward, by the time that passed.
  const at = new Map<string, [number, number]>(); for (const [t, x] of run(piece(500), 60, [1000, 1200, 1300], [2500])) for (const l of layers(x)) { const w = at.get(l.key); if (w) near(l.time - w[1], t - w[0], 1e-6, l.key); at.set(l.key, [t, l.time]); }
  assert.equal(at.size, 4);
});
test('the strip goes in a straight line', () => {
  const o = run(piece(500), 60, [1000], [900, 1100, 1200, 1300, 1400, 1500, 1600]);   // grey 0.5 > 1
  for (const [t, v] of [[900, 0.5], [1100, 0.6], [1200, 0.7], [1300, 0.8], [1400, 0.9], [1500, 1], [1600, 1]] as const) assert.ok(o.get(t)!.room.strips.strip!.every(b => Math.abs(b - v * 255) <= 0.5 + 1e-6), `${t}: ${o.get(t)!.room.strips.strip![0]}`);
});
test('30, 60 and 144 images per second, fades inside fades, saved at every image or not: the same room', () => {
  const presses = [1003, 1210, 1377, 1900, 2350, 2790], looks = Array.from({ length: 34 }, (_, i) => (i + 1) * 100 + 0.5).filter(t => presses.every(p => t < p || t > p + 34)), p = piece(500);
  const all = [30, 60, 144].map(hz => run(p, hz, presses, looks)), saved = run(p, 60, presses, looks, true);
  for (const t of looks) {
    assert.deepEqual(saved.get(t)!.room, all[1]!.get(t)!.room, `saved, at ${t}`);
    const [a, b, c] = all.map(m => m.get(t)!) as [PlayOut, PlayOut, PlayOut];
    for (const x of [b, c]) {
      assert.deepEqual(layers(x).map(l => l.key), layers(a).map(l => l.key), `${t}`); layers(x).forEach((l, i) => { near(l.opacity, layers(a)[i]!.opacity, 1e-6, `${t}`); near(l.time, layers(a)[i]!.time, 1e-6, `${t}`); });
      near(x.values['0/logic']!.Strip as number, a.values['0/logic']!.Strip as number, 1e-6);
    }
  }
});
test('hundreds of taps: the room never refuses the depth', () => {
  for (const [gap, fade] of [[50, 500], [40, 60000]] as const) for (const o of run(piece(fade), 60, Array.from({ length: 300 }, (_, i) => 100 + i * gap), [300 * gap]).values()) assert.deepEqual(o.room.problems, []);
});
