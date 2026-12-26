import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EASES, libraryPins, readTracks, simpleTracks, TIMELINE, writeTracks, type Tracks } from '../src/index.ts';

const full = (): Tracks => ({ inputs: ['Sea', 'Camera'], tracks: [
  { id: 'a', name: 'Front', kind: 'pictures', clips: [{ id: 'a1', in: 'Camera', start: 4000, length: 2000, fadeIn: 500 }] },
  { id: 'b', name: 'Back', kind: 'pictures', clips: [{ id: 'b1', in: 'Sea', start: 0, length: 5000 }, { id: 'b2', in: 'Sea', start: 5000, length: 5000, from: 8000 }] },
  { id: 'c', name: 'Light', kind: 'value', min: 0, max: 1, keys: [{ id: 'c1', t: 0, v: 0, ease: 'easeInOutSine' }, { id: 'c2', t: 3000, v: 1 }] },
  { id: 'd', name: 'Sky', kind: 'colour', keys: [] }, { id: 'e', name: 'Boat', kind: 'events', marks: [{ id: 'e1', t: 100 }] } ] });
const fault = (f: (t: Tracks) => void) => { const t = full(); f(t); return readTracks(writeTracks(t)).wrong; };

test('tracks are read as they were written, and an empty setting is the simple node', () => {
  assert.deepEqual(readTracks(writeTracks(full())), { tracks: full(), wrong: null });
  assert.deepEqual(readTracks(''), { tracks: null, wrong: null });
  assert.deepEqual(libraryPins(TIMELINE, {})!.in.map(p => p.name), ['Start', 'Film 1', 'Film 2', 'Ends After', 'Volume']);
});
test('each fault is said, and none of the tracks is used', () => {
  assert.match(fault(t => { t.inputs.push('Sea'); })!, /twice/);
  assert.match(fault(t => { t.inputs.push('Start'); })!, /every Timeline/);
  assert.match(fault(t => { (t.tracks[1] as { clips: { start: number }[] }).clips[1]!.start = 4999; })!, /over each other/);
  assert.match(fault(t => { (t.tracks[0] as { clips: { in: string }[] }).clips[0]!.in = 'Gone'; })!, /no input/);
  assert.match(fault(t => { (t.tracks[0] as { clips: { fadeIn: number }[] }).clips[0]!.fadeIn = 3000; })!, /fades/);
  assert.match(fault(t => { t.tracks[2]!.name = 'Finished'; })!, /every Timeline/);
  assert.match(fault(t => { t.tracks[1]!.id = 'a'; })!, /id of the track/);
  assert.match(fault(t => { (t.tracks[2] as { keys: { ease?: string }[] }).keys[0]!.ease = 'wobble'; })!, /ease/);
  assert.match(fault(t => { (t.tracks[0] as { clips: { volume?: number }[] }).clips[0]!.volume = 2; })!, /sound of a clip/);
  assert.match(readTracks('{').wrong!, /JSON/);
});
test('the pins come from the tracks: contents take a file or a picture, other tracks are outputs', () => {
  const p = libraryPins(TIMELINE, { Tracks: writeTracks(full()) })!;
  assert.deepEqual(p.in.map(x => x.name), ['Start', 'Sea', 'Camera', 'Ends After', 'Volume']);
  const { about, ...sea } = p.in[1]!; assert.ok(about); assert.deepEqual(sea, { name: 'Sea', kind: 'content', also: ['picture'], value: null });
  assert.deepEqual(p.out.map(x => `${x.name}:${x.kind}`), ['Picture:picture', 'Position:number', 'Finished:event', 'Level:number', 'Light:number', 'Sky:colour', 'Boat:event']);
});
test('the simple node as tracks: as many clips as films, the same times as before', () => {
  assert.deepEqual(simpleTracks(9000, () => true).tracks[0], { id: 'pictures', name: 'Pictures', kind: 'pictures', clips: [{ id: 'clip1', in: 'Film 1', start: 0, length: 4500 }, { id: 'clip2', in: 'Film 2', start: 4500, length: 4500 }] });
  assert.equal(readTracks(writeTracks(simpleTracks(9000, p => p === 'Film 2'))).wrong, null);
  assert.equal(new Set(EASES).size, 32);
});
