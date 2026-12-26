// The sound of the films of a Timeline: how loud each is at each moment, and what is told ahead.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bornSet, freshSet, TIMELINE } from '@artlux/ix-contracts';
import type { AvFacts, FilmSound, FrameIn, Track, Value } from '@artlux/ix-contracts';
import { evaluateFrame, registry, startFrame } from '../src/index.ts';
import { n, play, project, visit, wires } from './help.ts';

const pics = (id: string, clips: object[], more: object = {}): Track => ({ id, name: id, kind: 'pictures', clips, ...more }) as Track;
const FILMS = { A: 'assets/a.mp4', B: 'assets/b.mp4', I: 'assets/c.mp4' };
const tl = (tracks: Track[] | null, set: object = {}, more: Record<string, Value> = {}) => n('timeline', { set: { Length: 10000, Sound: true, ...(tracks && { Tracks: JSON.stringify({ inputs: ['A', 'B', 'I'], tracks }) }), ...set }, in: Object.fromEntries(Object.entries({ ...(tracks ? FILMS : { 'Film 1': FILMS.A, 'Film 2': FILMS.B }), ...more }).map(([k, value]) => [k, { value }])) as never });
/** `<clip> <time> <gain>`; `…` one that gets ready; `>` what comes, and when. */
const word = (s: FilmSound) => `${s.id.split('/')[2]} ${Math.round(s.time)} ${s.playing ? Math.round(s.gain * 100) / 100 : '…'}${s.next ? ` >${Math.round(s.next.to)} in ${Math.round(s.next.in)}` : ''}`;
const heard = (t: ReturnType<typeof tl>, times: number[], av?: AvFacts, w = '', more = {}) => { let state = startFrame(); const p = { ...project({ t, ...more }), root: { nodes: { t, ...more }, wires: wires(w) } }; return times.map(at => { const r = evaluateFrame(p, registry, visit(), state, { t: at, orders: [], pucks: [], touches: [], ...(av && { av }) } as FrameIn); state = r.state; return { l: ((state.memory['0/t'] as { m: { sounds?: FilmSound[] } }).m.sounds ?? []).map(word), out: r.values['0/t']!, problems: r.problems.map(x => x.text) }; }); };
const list = (...a: Parameters<typeof heard>) => heard(...a).map(x => x.l);

test('a Timeline of before stays silent; a new one is born with sound, however it is made', () => {
  assert.deepEqual(list(tl([pics('x', [{ id: 'c', in: 'A', start: 0, length: 5000 }])], { Sound: false }), [100]), [[]]);
  const old = tl(null); delete (old.set as Record<string, unknown>).Sound; assert.deepEqual(list(old, [100]), [[]]);
  assert.deepEqual(freshSet(TIMELINE), { Sound: true }); assert.deepEqual(bornSet(TIMELINE, { Length: 5 }), { Sound: true, Length: 5 });
  const quiet = { Sound: false }; assert.equal(bornSet(TIMELINE, quiet), quiet, 'who says it means it');
});
test('the simple node: Film 1, then Film 2, told ahead; Volume; and the loop of a single film', () => {
  assert.deepEqual(list(tl(null, {}, { Volume: 0.5 }), [100, 3500, 5000, 9999, 10000]), [['1 100 0.5'], ['1 3500 0.5', '2 0 … >0 in 1500'], ['2 0 0.5'], ['2 4999 0.5'], ['2 5000 …']]);
  assert.deepEqual(list(tl(null, { Loop: true }, { 'Film 2': null }), [9000, 10500]), [['1 9000 1 >0 in 1000'], ['1 500 1']]);
});
test('a crossfade of two tracks is one of the sounds; a title, an image and a silent film take nothing from what is below', () => {
  const cross = [pics('up', [{ id: 'u', in: 'B', start: 2000, length: 4000, fadeIn: 1000, fadeOut: 1000 }]), pics('low', [{ id: 'l', in: 'A', start: 0, length: 8000 }])];
  assert.deepEqual(list(tl(cross), [1000, 2500, 4000, 5500, 7000]), [['u 0 … >0 in 1000', 'l 1000 1'], ['u 500 0.5', 'l 2500 0.5'], ['u 2000 1', 'l 4000 0'], ['u 3500 0.5', 'l 5500 0.5'], ['l 7000 1']]);
  assert.deepEqual(list(tl(cross), [4000], { sounds: { 'assets/b.mp4': { ms: 9000, none: true } } }), [['l 4000 1']]);
  assert.deepEqual(list(tl(cross, {}, { B: { kind: 'image', file: 'x.png' } as Value }), [4000]), [['l 4000 1']]);
  assert.deepEqual(list(tl([pics('up', [{ id: 'u', in: 'B', start: 2000, length: 4000, silent: true }]), cross[1]!]), [4000]), [['l 4000 1']]);
  assert.deepEqual(list(tl([pics('up', (cross[0] as { clips: object[] }).clips, { hidden: true }), cross[1]!]), [4000]), [['l 4000 1']]);
});
test('the volume of a clip, again and again, the loop, and the end: what comes is told so that no seam is heard', () => {
  const t = tl([pics('x', [{ id: 'c', in: 'A', start: 0, length: 10000, from: 500, again: true, span: 3500, volume: 0.4 }])], { Loop: true });
  assert.deepEqual(list(t, [500, 2000, 3000, 9500, 10000]), [['c 1000 0.4'], ['c 2500 0.4 >500 in 1000'], ['c 500 0.4'], ['c 1000 0.4 >500 in 500'], ['c 500 0.4']]);
  // Over before the end: nothing sounds in the gap, and the same clip gets ready for the next round.
  assert.deepEqual(list(tl([pics('x', [{ id: 'c', in: 'A', start: 1000, length: 2000 }])], { Loop: true }), [500, 2500, 3500, 9500]), [['c 0 … >0 in 500'], ['c 1500 1'], [], ['c 0 … >0 in 1500']]);
});
test('before Start its first film is ready and nobody hears it', () => {
  const p = heard(tl([pics('x', [{ id: 'c', in: 'A', start: 0, length: 2000 }])]), [100], undefined, 'b.Pressed > t.Start', { b: n('button') }); assert.deepEqual(p[0]!.l, ['c 0 …']); assert.equal(p[0]!.out.Picture, null);
});
test('Level is what one hears now; a sound that cannot be played is said, and a film without one is no fault', () => {
  const level = Float32Array.from({ length: 500 }, (_, i) => (i < 50 ? 0.8 : 0.2)), t = tl([pics('x', [{ id: 'c', in: 'A', start: 0, length: 5000 }])], {}, { Volume: 0.5 });
  const a = heard(t, [500, 1500], { sounds: { 'assets/a.mp4': { ms: 5000, level } } }); assert.ok(Math.abs((a[0]!.out.Level as number) - 0.4) < 1e-6); assert.ok(Math.abs((a[1]!.out.Level as number) - 0.1) < 1e-6);
  assert.match(heard(t, [500], { sounds: { 'assets/a.mp4': { ms: 0, wrong: 'its sound is AC-3.' } } })[0]!.problems[0]!, /does not hear "a.mp4": its sound is AC-3/); assert.deepEqual(heard(t, [500], { sounds: { 'assets/a.mp4': { ms: 0, none: true } } })[0]!.problems, []);
});
test('a project with a film or a track called Volume or Level keeps its own', () => {
  const t = n('timeline', { set: { Length: 1000, Sound: true, Tracks: JSON.stringify({ inputs: ['Volume'], tracks: [pics('x', [{ id: 'c', in: 'Volume', start: 0, length: 1000 }]), { id: 'v', name: 'Level', kind: 'value', min: 0, max: 9, keys: [{ id: 'k', t: 0, v: 7 }] }] }) }, in: { Volume: { value: 'assets/a.mp4' } } });
  const r = play(project({ t }), visit(), [100]); assert.deepEqual(r.problems, []); assert.equal(r.last.values['0/t']!.Level, 7); assert.equal((r.last.state.memory['0/t'] as { m: { sounds: FilmSound[] } }).m.sounds[0]!.gain, 1);
});
