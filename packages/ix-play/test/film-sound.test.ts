// The sound of a film through the whole chain: an Automata that fades its blocks fades their sounds, and what has ended says how long it may still be heard.
import test from 'node:test';
import assert from 'node:assert/strict';
import type { Hand, Project } from '@artlux/ix-contracts';
import { autumn } from '@artlux/ix-contracts/fixtures';
import { filmSoundsOf } from '@artlux/ix-graph';
import type { FilmVoice } from '@artlux/ix-graph';
import { playFrame, restorePlay, savePlay, startPlay } from '../src/index.ts';
import { json } from './help.ts';

/** day --word--> eve --word--> day …; `inside`: eve is a state inside day, so the block of day goes on under it. */
function piece(fade: number, inside = false): Project {
  const p = autumn(), m = p.root.nodes.logic!.machine!; for (const b of Object.values(p.blocks)) for (const n of Object.values(b.graph.nodes)) if (n.use === 'artlux/timeline@1') n.set = { ...n.set, Sound: true };
  p.root.nodes.go = { use: 'artlux/button@1', at: [0, 0] }; p.root.wires.push({ from: ['go', 'Pressed'], to: ['logic', 'next'] });
  const arrow = (from: string, to: string, i: number) => ({ id: `f${i}`, from, to, when: { word: 'next' }, ...(fade && { fade }) }); m.first = 'day';
  if (!inside) { m.arrows = [arrow('rest', 'day', 0), arrow('day', 'eve', 1), arrow('eve', 'day', 2)]; return p; }
  const { eve } = m.states; delete m.states.eve; m.arrows = []; m.states.day!.inside = { first: 'none', states: { none: { name: 'None' }, eve: eve! }, arrows: [arrow('none', 'eve', 1), arrow('eve', 'none', 2)] } as unknown as typeof m; return p;
}
/** At each time: how loud each film is; `!`: its block has ended, and how long it goes on. */
function run(p: Project, presses: number[], looks: number[], save = false): Record<string, string>[] {
  const end = Math.max(...looks), times = [...new Set([...Array.from({ length: Math.ceil(end * 60 / 1000) }, (_, i) => (i + 1) * 1000 / 60), ...presses.map(x => x + 0.5), ...looks])].filter(t => t <= end).sort((a, b) => a - b), seen: Record<string, string>[] = [], ends: Record<string, string> = {};
  let { play } = startPlay(p, 0), was = 0, heard = new Map<string, FilmVoice>();
  for (const t of times) {
    const hands: Hand[] = presses.filter(x => x > was && x <= t).map(x => ({ t: x, kind: 'press', run: 0, node: 'go', pin: 'Pressed' })), r = playFrame(play, { t, touch: [], hands }); play = r.play; was = t;
    heard = filmSoundsOf(r.out.visit, r.out.values, play.frame.memory, t, heard);
    for (const [id, v] of heard) if (v.ends !== undefined) ends[id] = `!${Math.round(v.ends / 10) * 10}`;
    if (looks.includes(t)) seen.push({ ...Object.fromEntries([...heard].filter(([, v]) => v.playing && v.ends === undefined).map(([id, v]) => [id, String(Math.round(v.gain * 100) / 100)])), ...ends });
    if (save) { const back = restorePlay(p, json(savePlay(play))); assert.ok(back.ok); play = back.play; }
  }
  return seen;
}
test('a fade between two blocks: the new film grows with its picture, the old one falls silent in the same time', () => {
  for (const save of [false, true]) assert.deepEqual(run(piece(500), [1000], [900, 1125, 1250, 1600], save), [{ '1/tl/1': '1' }, { '2/tl/1': '0.25', '1/tl/1': '!500' }, { '2/tl/1': '0.5', '1/tl/1': '!500' }, { '2/tl/1': '1', '1/tl/1': '!500' }]);
});
test('without a fade it is a cut', () => { assert.deepEqual(run(piece(0), [1000], [900, 1100]), [{ '1/tl/1': '1' }, { '2/tl/1': '1', '1/tl/1': '!0' }]); });
test('a block that goes on under another one is not heard, and comes back with its picture', () => {
  const [before, half, under, back, again] = run(piece(500, true), [1000, 2000], [900, 1250, 1800, 2250, 2700]) as [Record<string, string>, ...Record<string, string>[]];
  const old = Object.keys(before)[0]!, other = Object.keys(under!).find(k => k !== old)!; assert.equal(before[old], '1'); assert.equal(half![old], '0.5'); assert.equal(half![other], '0.5'); assert.equal(under![old], '0'); assert.equal(under![other], '1'); assert.equal(back![old], '0.5'); assert.equal(back![other], '!500'); assert.equal(again![old], '1');
});
