// Tracks of a Timeline: the rules of the hand, and what an edit does with the wires.
import test from 'node:test';
import assert from 'node:assert/strict';
import { libraryPins, readTracks, writeTracks } from '@artlux/ix-contracts';
import type { Clip, Edit, Project, Track, Tracks } from '@artlux/ix-contracts';
import { addClip, addInput, addKey, addMark, addTrack, checkProject, clipOf, copyNodes, copyThings, endOf, freeSpan, freeStart, moveClip, moveThings, moveTrack, pasteNodes, pasteThings, removeInput, removeThings, removeTrack, renameInput, setClip, setKey, setTrack, splitAt, splitClip, tracksOf, trackWith, trimClip } from '../src/index.ts';
import { freeze, ok, refused } from './help.ts';

const c = (id: string, start: number, length: number, more: object = {}): Clip => ({ id, in: 'A', start, length, ...more });
const base = (): Tracks => freeze({ inputs: ['A', 'B'], tracks: [
  { id: 'up', name: 'Up', kind: 'pictures', clips: [c('u1', 0, 1000), c('u2', 2000, 1000), c('u3', 5000, 1000)] }, { id: 'low', name: 'Low', kind: 'pictures', clips: [c('l1', 0, 4000, { in: 'B', from: 500, fadeIn: 500, fadeOut: 1000 })] },
  { id: 'v', name: 'Light', kind: 'value', min: 0, max: 10, keys: [{ id: 'k1', t: 0, v: 1 }, { id: 'k2', t: 1000, v: 5, ease: 'hold' }] }, { id: 'e', name: 'Bell', kind: 'events', marks: [{ id: 'm1', t: 100 }, { id: 'm2', t: 900 }] }] as Track[] });
const legal = (t: Tracks) => { const r = readTracks(writeTracks(t)); assert.equal(r.wrong, null); return t; };
const starts = (t: Tracks, id = 'up') => (t.tracks.find(x => x.id === id) as { clips: Clip[] }).clips.map(x => `${x.id} ${x.start}+${x.length}`);

test('the nearest free place: against the neighbour, over it, or after the last', () => {
  const l = [c('a', 1000, 1000), c('b', 3000, 1000)];
  for (const [want, length, is] of [[500, 500, 500], [600, 500, 500], [1200, 500, 500], [1300, 500, 2000], [1600, 500, 2000], [2300, 1000, 2000], [2900, 1000, 2000], [3600, 1001, 4000], [900, 1500, 4000], [-50, 100, 0], [9000, 1, 9000]] as const) assert.equal(freeStart(l, want, length), is, `${want} ${length}`);
  assert.equal(freeStart(l, 1400, 1000, 'a'), 1400);
  assert.deepEqual([freeSpan(l, 2500), freeSpan(l, 1000, 'a'), freeSpan([], 5)], [{ from: 2000, to: 3000 }, { from: 0, to: 3000 }, { from: 0, to: Infinity }]);
});
test('a clip slides, changes its track, and nothing else moves', () => {
  const t = base();
  assert.deepEqual(starts(legal(moveClip(t, 'u1', 1300))), ['u1 1000+1000', 'u2 2000+1000', 'u3 5000+1000']);
  assert.deepEqual(starts(legal(moveClip(t, 'u1', 2600))), ['u2 2000+1000', 'u1 3000+1000', 'u3 5000+1000']);
  const other = legal(moveClip(t, 'u1', 3000, 'low')); assert.deepEqual([starts(other), starts(other, 'low')], [['u2 2000+1000', 'u3 5000+1000'], ['l1 0+4000', 'u1 4000+1000']]);
  assert.equal(moveClip(t, 'u1', 0), t); assert.equal(moveClip(t, 'nobody', 5), t); assert.equal(moveClip(t, 'u1', -900), t);
});
test('several move as one: clips, keys and marks by the same time', () => {
  const t = base(), n = legal(moveThings(t, ['u1', 'u2', 'k2', 'm1'], 500));
  assert.deepEqual(starts(n), ['u1 500+1000', 'u2 2500+1000', 'u3 5000+1000']); assert.deepEqual((trackWith(n, 'k2') as { keys: { t: number }[] }).keys.map(k => k.t), [0, 1500]); assert.deepEqual((trackWith(n, 'm1') as { marks: { t: number }[] }).marks.map(k => k.t), [600, 900]);
  assert.deepEqual(starts(moveThings(t, ['u1', 'u2'], 3000)), ['u1 2000+1000', 'u2 4000+1000', 'u3 5000+1000']);
  assert.deepEqual(starts(moveThings(t, ['u2', 'u3'], -9000)), ['u1 0+1000', 'u2 1000+1000', 'u3 4000+1000']);
  assert.deepEqual(starts(moveThings(t, ['u1', 'k2'], 700, 'low')), ['u1 700+1000', 'u2 2000+1000', 'u3 5000+1000']);
});
test('trim: `from` goes along at the left, stops where the film begins, and both edges stop at the neighbour', () => {
  const t = base();
  assert.deepEqual(clipOf(legal(trimClip(t, 'l1', 'start', 1000)), 'l1'), c('l1', 1000, 3000, { in: 'B', from: 1500, fadeIn: 500, fadeOut: 1000 }));
  const m = moveClip(t, 'l1', 2000); assert.equal(clipOf(trimClip(m, 'l1', 'start', 0), 'l1')!.start, 1500); assert.equal(clipOf(trimClip(m, 'l1', 'start', 0), 'l1')!.from, undefined); assert.equal(clipOf(trimClip(m, 'l1', 'start', 0, true), 'l1')!.start, 0);
  assert.equal(clipOf(trimClip(t, 'u1', 'end', 9999), 'u1')!.length, 2000); assert.equal(clipOf(trimClip(t, 'u2', 'start', 0, true), 'u2')!.start, 1000);
  const short = clipOf(legal(trimClip(t, 'l1', 'end', 300)), 'l1')!; assert.deepEqual([short.length, short.fadeIn, short.fadeOut], [300, 100, 200]);
  assert.equal(clipOf(legal(trimClip(t, 'u1', 'end', -5)), 'u1')!.length, 40); assert.equal(clipOf(legal(trimClip(t, 'u1', 'start', 5000)), 'u1')!.start, 960);
});
test('split: the two show what the one showed, the fades on the outer ends', () => {
  const { tracks, id } = splitClip(base(), 'l1', 1500); legal(tracks);
  assert.deepEqual([clipOf(tracks, 'l1'), clipOf(tracks, id!)], [c('l1', 0, 1500, { in: 'B', from: 500, fadeIn: 500 }), c(id!, 1500, 2500, { in: 'B', from: 2000, fadeOut: 1000 })]);
  assert.equal(splitClip(base(), 'l1', 4000).id, null); assert.equal(splitClip(base(), 'l1', 10).id, null);
  const all = splitAt(setTrack(base(), 'low', { locked: true }), null, 500); assert.equal(all.ids.length, 1); assert.deepEqual(starts(legal(all.tracks)), ['u1 0+500', 'clip1 500+500', 'u2 2000+1000', 'u3 5000+1000']);
  assert.equal(splitAt(base(), ['l1', 'u1'], 500).ids.length, 2); const t = base(); assert.equal(splitAt(t, null, 4500).tracks, t);
});
test('add, set and remove', () => {
  const t = base(), a = addClip(t, 'up', { in: 'B', start: 100, length: 500 }); legal(a.tracks); assert.equal(clipOf(a.tracks, a.id!)!.start, 1000);
  assert.equal(addClip(t, 'up', { in: 'C', start: 0, length: 5 }).id, null); assert.equal(addClip(t, 'v', { in: 'A', start: 0, length: 5 }).id, null);
  assert.equal(clipOf(setClip(t, 'l1', { fadeIn: 9000 }), 'l1')!.fadeIn, 3000); assert.equal(clipOf(setClip(t, 'l1', { fadeIn: undefined }), 'l1')!.fadeIn, undefined); assert.ok(!('fadeIn' in clipOf(setClip(t, 'l1', { fadeIn: 0 }), 'l1')!));
  assert.equal(setClip(t, 'l1', { in: 'nothing' }), t); assert.equal(setClip(t, 'l1', { from: 500 }), t); legal(setClip(t, 'l1', { fadeIn: 9000, fadeOut: 9000 }));
  const k = addKey(t, 'v', 500, 99, 'easeInQuad'); assert.deepEqual((trackWith(legal(k.tracks), k.id!) as { keys: object[] }).keys[1], { id: 'key1', t: 500, v: 10, ease: 'easeInQuad' });
  const same = addKey(t, 'v', 1000.2, 3); assert.equal(same.id, 'k2'); assert.deepEqual((trackWith(same.tracks, 'k2') as { keys: object[] }).keys[1], { id: 'k2', t: 1000, v: 3, ease: 'hold' });
  assert.equal(addKey(t, 'v', 5, { r: 1, g: 1, b: 1 }).id, null); assert.equal(setKey(t, 'k2', { ease: 'wobble' }), t); assert.equal(setKey(t, 'k2', { v: 5 }), t);
  assert.deepEqual((setKey(t, 'k2', { t: 0 }).tracks[2] as { keys: { t: number }[] }).keys.map(x => x.t), [0, 1]);
  assert.equal(addMark(t, 'e', 100).id, 'm1'); assert.equal(addMark(t, 'e', 50).id, 'mark1');
  const gone = legal(removeThings(t, ['u1', 'k1', 'm2'])); assert.deepEqual(gone.tracks.map(x => (x.kind === 'pictures' ? x.clips : x.kind === 'events' ? x.marks : x.keys).length), [2, 1, 1, 1]); assert.equal(removeThings(t, ['zz']), t);
  assert.equal(endOf(t), 6000);
});
test('tracks and inputs: free names, their order, their limits', () => {
  const t = base(), a = addTrack(t, 'pictures'), b = addTrack(t, 'events', 'Bell'), d = addTrack(t, 'value', 'Position');
  assert.deepEqual([a.tracks.tracks[0]!.name, b.tracks.tracks.at(-1)!.name, d.tracks.tracks.at(-1)!.name], ['Pictures', 'Bell 2', 'Position 2']); [a, b, d].forEach(x => legal(x.tracks));
  assert.deepEqual(moveTrack(t, 'e', 'up').tracks.map(x => x.id), ['e', 'up', 'low', 'v']); assert.deepEqual(moveTrack(t, 'up', null).tracks.map(x => x.id), ['low', 'v', 'e', 'up']); assert.equal(moveTrack(t, 'up', 'low'), t); assert.equal(removeTrack(t, 'up').tracks.length, 3);
  const v = legal(setTrack(t, 'v', { name: ' Bell ', max: 3, unit: 'm' })).tracks[2] as { name: string; keys: { v: number }[]; unit: string }; assert.deepEqual([v.name, v.keys.map(k => k.v), v.unit], ['Bell 2', [1, 3], 'm']);
  assert.equal(setTrack(t, 'v', { min: 20 }), t); assert.ok(!('locked' in setTrack(setTrack(t, 'v', { locked: true }), 'v', { locked: false }).tracks[2]!));
  assert.equal(addInput(t, 'Film 1').name, 'Film 1'); assert.equal(addInput(addInput(t, 'Film 1').tracks, 'Film 1').name, 'Film 2'); assert.equal(addInput(t, 'Start').name, 'Start 2');
  const r = legal(renameInput(t, 'B', 'Sea')); assert.deepEqual([r.inputs, clipOf(r, 'l1')!.in], [['A', 'Sea'], 'Sea']); assert.equal(r.tracks[0], t.tracks[0]);
  assert.deepEqual(starts(legal(removeInput(t, 'A'))), []);
});
test('copy and paste: as they stood to each other, at the head or as near as there is room', () => {
  const t = base(), it = copyThings(t, ['u1', 'u2', 'm1']), p = pasteThings(t, JSON.parse(JSON.stringify(it)), 7000); legal(p.tracks);
  assert.equal(p.ids.length, 3); assert.deepEqual(starts(p.tracks).slice(3), ['clip1 7000+1000', 'clip2 9000+1000']); assert.equal((p.tracks.tracks[3] as { marks: { t: number }[] }).marks.at(-1)!.t, 7100);
  const alone = pasteThings({ inputs: [], tracks: [] }, copyThings(t, ['l1', 'k2']), 0); legal(alone.tracks); assert.deepEqual(alone.tracks.inputs, ['B']); assert.deepEqual(alone.tracks.tracks.map(x => x.name).sort(), ['Light', 'Low']);
  assert.deepEqual(starts(legal(pasteThings(t, copyThings(t, ['u1']), 0, 'low').tracks), 'low'), ['l1 0+4000', 'clip1 4000+1000']);
  assert.equal(pasteThings(t, { from: [] }, 5).tracks, t);
});
test('a thousand random changes never leave tracks that the node refuses', () => {
  let s = 7; const r = (n: number) => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s % n; };
  let t: Tracks = base();
  for (let i = 0; i < 3000; i++) {
    const all = t.tracks.flatMap(x => (x.kind === 'pictures' ? x.clips : x.kind === 'events' ? x.marks : x.keys as { id: string }[]).map(y => y.id)), id = all[r(all.length || 1)] ?? 'x', at = r(30000) / 3, track = t.tracks[r(t.tracks.length || 1)]?.id ?? 'x', n = t;
    const next = [() => moveThings(n, [id, all[r(all.length || 1)] ?? 'x'], at - 5000, r(2) ? track : undefined), () => trimClip(n, id, r(2) ? 'start' : 'end', at, r(2) > 0), () => splitAt(n, null, at).tracks, () => addClip(n, track, { in: 'A', start: at, length: r(3000) }).tracks, () => setClip(n, id, { fadeIn: r(4000), fadeOut: r(4000) }), () => (all.length > 60 ? removeThings(n, all.filter((_, k) => k % 2)) : pasteThings(n, copyThings(n, [id, all[0] ?? 'x']), at).tracks), () => addKey(n, track, at, r(20)).tracks, () => setKey(n, id, { t: at, v: r(20) }), () => addMark(n, track, at).tracks][r(9)]!();
    freeze(next); assert.equal(readTracks(writeTracks(next)).wrong, null, `step ${i}`); t = next;
  }
});

// ── in a project ────────────────────────────────────────────────────
const T: Tracks = { inputs: ['Sea', 'Logo'], tracks: [{ id: 'p', name: 'Films', kind: 'pictures', clips: [c('x', 0, 1000, { in: 'Sea' }), c('y', 1000, 1000, { in: 'Logo' })] }, { id: 'v', name: 'Light', kind: 'value', min: 0, max: 1, keys: [] }, { id: 'e', name: 'Bell', kind: 'events', marks: [] }] };
const write = (t: Tracks | string, id = 'tl'): Edit => ({ do: 'setSetting', graph: 'root', id, name: 'Tracks', value: typeof t === 'string' ? t : writeTracks(t) });
const node = (id: string, use: string, more: object = {}): Edit => ({ do: 'addNode', graph: 'root', id, node: { use: `artlux/${use}@1`, at: [0, 0], ...more } }), wire = (a: string, x: string, b: string, y: string): Edit => ({ do: 'connect', graph: 'root', from: [a, x], to: [b, y] });
const empty: Project = freeze({ format: 1, name: 'P', root: { nodes: {}, wires: [] }, blocks: {}, pucks: {}, channels: {}, room: { format: 1, outputs: {} } });
const made = () => ok(empty, node('sea', 'video-file', { set: { File: 'assets/sea.mp4' } }), node('logo', 'image-file', { set: { File: 'assets/logo.png' } }), node('tl', 'timeline', { set: { Length: 2000 } }), node('lamp', 'damper'), node('two', 'timeline'), write(T), wire('sea', 'Film', 'tl', 'Sea'), wire('logo', 'Picture', 'tl', 'Logo'), wire('tl', 'Light', 'lamp', 'Input'), wire('tl', 'Bell', 'two', 'Start'));
const lines = (p: Project) => p.root.wires.map(w => `${w.from.join('.')} > ${w.to.join('.')}`).sort(), said = (p: Project) => checkProject(p, libraryPins).map(x => x.text);

test('an input of tracks takes a film and a picture; one of the simple node only a film; neither takes a number', () => {
  const p = made(); assert.deepEqual(said(p).filter(x => !/nowhere|nothing/i.test(x)), []);
  refused(p, wire('logo', 'Picture', 'two', 'Film 1'), /takes a content/); refused(p, wire('lamp', 'Output', 'tl', 'Sea'), /takes a content/); refused(p, wire('sea', 'Film', 'tl', 'Film 1'), /no input "Film 1"/);
});
test('a new name keeps the wire and the value in one edit; a pin that is gone loses them; a new one with an old name gets nothing', () => {
  const p = made(), r = renameInput(T, 'Sea', 'Water');
  assert.deepEqual(lines(ok(p, write(r))), ['logo.Picture > tl.Logo', 'sea.Film > tl.Water', 'tl.Bell > two.Start', 'tl.Light > lamp.Input']);
  assert.deepEqual(lines(ok(p, write(setTrack(setTrack(T, 'v', { name: 'Sun' }), 'e', { name: 'Ding' })))), ['logo.Picture > tl.Logo', 'sea.Film > tl.Sea', 'tl.Ding > two.Start', 'tl.Sun > lamp.Input']);
  assert.deepEqual(lines(ok(p, write(removeInput(removeTrack(T, 'e'), 'Sea')))), ['logo.Picture > tl.Logo', 'tl.Light > lamp.Input']);
  const other = addTrack(removeTrack(T, 'v'), 'value', 'Light').tracks; assert.ok(!lines(ok(p, write(other))).some(x => /Light/.test(x)));
  // The two names exchanged: each wire stays on its own track.
  const turned = { ...T, tracks: T.tracks.map(t => (t.id === 'v' ? { ...t, name: 'Bell' } : t.id === 'e' ? { ...t, name: 'Light' } : t)) }; assert.deepEqual(lines(ok(p, write(turned))).slice(2), ['tl.Bell > lamp.Input', 'tl.Light > two.Start']);
  const file = ok(p, { do: 'setInput', graph: 'root', id: 'tl', name: 'Sea', input: { value: 'assets/b.mp4' } }, write(r)); assert.deepEqual(file.root.nodes.tl!.in, { Water: { value: 'assets/b.mp4' } });
});
test('from the simple node to tracks and back', () => {
  const p = ok(empty, node('sea', 'video-file', { set: { File: 'assets/sea.mp4' } }), node('tl', 'timeline', { set: { Length: 3000 } }), wire('sea', 'Film', 'tl', 'Film 2')), a = tracksOf(p, 'root', 'tl');
  assert.equal(a.simple, true); assert.deepEqual((a.tracks!.tracks[0] as { clips: Clip[] }).clips, [{ id: 'clip1', in: 'Film 2', start: 0, length: 3000 }]);
  const q = ok(p, write(a.tracks!)); assert.deepEqual(lines(q), lines(p)); assert.equal(tracksOf(q, 'root', 'tl').simple, false); assert.deepEqual(lines(ok(q, write(''))), lines(p));
  assert.match(tracksOf(p, 'root', 'sea').wrong!, /not a Timeline/);
});
test('broken tracks are refused by hand, and said when they stand in a file', () => {
  refused(made(), write('{"inputs":[]}'), /cannot be used/); refused(made(), write({ ...T, tracks: [...T.tracks, T.tracks[0]!] }), /there twice|wrong/);
  const p = structuredClone(made()); p.root.nodes.tl!.set!.Tracks = 'x'; assert.ok(said(p).some(x => /not JSON/.test(x)));
});
test('what is legal and yet surely not wanted is a warning', () => {
  const say = (t: Tracks) => said(ok(made(), write(t)));
  assert.ok(say(moveClip(T, 'y', 2500)).some(x => /"Films" stands after the end, at 2 s/.test(x)));
  assert.ok(say(setClip(T, 'x', { again: true })).some(x => /length of its film is not known/.test(x))); assert.ok(!say(setClip(T, 'x', { again: true, span: 900 })).some(x => /not known/.test(x)));
  const more = addInput(T, 'Empty').tracks; assert.ok(!say(more).some(x => /"Empty"/.test(x))); assert.ok(say(setClip(more, 'x', { in: 'Empty' })).some(x => /nothing arrives at "Empty"/.test(x)));
});
test('a copied Timeline has its tracks, and its wires fit', () => {
  const p = made(), edits = pasteNodes(p, 'root', copyNodes(p, 'root', ['sea', 'logo', 'tl', 'lamp'])); assert.ok(Array.isArray(edits));
  const q = ok(p, ...edits as Edit[]); assert.equal(q.root.nodes.tl_2!.set!.Tracks, p.root.nodes.tl!.set!.Tracks); assert.ok(lines(q).includes('logo_2.Picture > tl_2.Logo') && lines(q).includes('tl_2.Light > lamp_2.Input'));
});
test('the sound of a clip: it is kept when the clip is cut or copied, and goes away when it is as at first', () => {
  const t = legal(setClip(base(), 'l1', { volume: 0.4, silent: true })); assert.deepEqual([clipOf(t, 'l1')!.volume, clipOf(t, 'l1')!.silent], [0.4, true]);
  const { tracks, id } = splitClip(t, 'l1', 1500); for (const k of ['l1', id!]) assert.deepEqual([clipOf(legal(tracks), k)!.volume, clipOf(tracks, k)!.silent], [0.4, true]);
  const back = clipOf(setClip(t, 'l1', { volume: undefined, silent: undefined }), 'l1')!; assert.ok(!('volume' in back) && !('silent' in back));
});
