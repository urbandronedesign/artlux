// The sound of films in a hidden page, sample by sample, in real time and into no device: is it there when the picture is, and does nothing click. node tests/interactive/film-sound-page.cjs [part of a name]
const assert = require('node:assert/strict'), path = require('node:path'), { open } = require('./av-window.cjs');
(async () => {
  const w = await open({ films: path.join(__dirname, 'films') }), only = process.argv[2], once = o => w.run(`window.av.film(${JSON.stringify(o)})`); let n = 0, worst = 0, again = 0;
  // On a busy PC the card of the tests, which is none, stands still by itself. Then the times of the whole run say nothing: once more, and it is said at the end.
  const play = async o => { for (let i = 0; i < 6; i++) { const r = await once(o); if (r.stood < 0.02) return r; again++; } throw new Error('the sound card of the test stands still again and again: the PC is too busy to measure'); };
  const test = async (name, f) => { if (only && !name.includes(only)) return; try { await f(); n++; console.log(`ok   ${name}`); } catch (e) { e.message = `${name}: ${e.message}`; throw e; } };
  /** Each flash has its tone, and there is no other. ms. */
  const together = (r, most, t, count = r.flashes.length) => { const d = r.flashes.map(f => r.tones.reduce((b, x) => (Math.abs(x - f) < Math.abs(b) ? x - f : b), 9) * 1000), say = JSON.stringify({ d: d.map(Math.round), tones: r.tones, flashes: r.flashes, off: r.off }); assert.ok(r.flashes.length >= count && r.flashes.length > 0, `${t}: ${say}`); assert.ok(d.every(x => Math.abs(x) < most), `${t}: ${say}`); assert.equal(r.tones.length, r.flashes.length, `${t}: ${say}`); worst = Math.max(worst, ...d.map(Math.abs)); return d; };
  // A tone of 100 Hz and half of full never goes farther than this from one sample to the next.
  const STEP = 0.5 * 2 * Math.PI * 100 / 48000, smooth = (r, most, t) => assert.ok(r.jump <= most, `${t}: a click, ${r.jump.toFixed(4)} at ${r.where.toFixed(3)} s; ${most.toFixed(4)} is allowed; ${r.jumps} jumps, ${r.off}`);
  const clip = (o) => ({ id: 'c', in: 'aac.mp4', start: 0, length: 3000, ...o }), tracks = (inputs, ...l) => ({ inputs, tracks: l.map((clips, i) => ({ id: `t${i}`, name: `T${i}`, kind: 'pictures', clips })) });
  try {
    for (const f of ['aac.mp4', 'opus.mp4', 'sowt.mov', 'in24.mov', 'fl32.mov', 'hap.mov']) await test(`in time: ${f}`, async () => { const r = await play({ seconds: 2.4, film: f }); const d = together(r, 12, f, 2); console.log(`     ${d.map(x => x.toFixed(1)).join(', ')} ms`); assert.ok(Math.max(...r.levels.filter(l => l[0] > 0.95 && l[0] < 1.12).map(l => l[1])) > 0.8, 'its level'); assert.deepEqual(r.problems, []); });
    for (const f of ['tone.mp4', 'tone.mov', 'tone-opus.mp4']) await test(`no seam between the blocks: ${f}`, async () => { const r = await play({ seconds: 3.6, film: f }); smooth(r, STEP * 1.1 + 0.003, f); assert.ok(Math.min(...r.peaks.slice(2, 68)) > 0.45 && Math.max(...r.peaks) < 0.55, r.peaks.map(x => x.toFixed(2)).join(' ')); });
    await test('a loop: every round in time', async () => { const r = await play({ seconds: 5.5, set: { Length: 1700, Loop: true } }); together(r, 12, 'loop', 3); });
    await test('a loop without a hole', async () => { const r = await play({ seconds: 4.5, film: 'tone.mov', set: { Length: 1000, Loop: true } }); smooth(r, STEP * 1.1 + 0.003, 'loop'); assert.ok(Math.min(...r.peaks.slice(2, 85)) > 0.4, r.peaks.map(x => x.toFixed(2)).join(' ')); });
    await test('clips: a start in the film, one behind the other, again, and a crossfade', async () => {
      together(await play({ seconds: 3.4, tracks: tracks(['aac.mp4', 'sowt.mov'], [clip({ from: 500, length: 1000 }), clip({ id: 'd', in: 'sowt.mov', start: 1000, length: 2000, from: 800 })]) }), 12, 'clips', 2);
      together(await play({ seconds: 4.4, tracks: tracks(['aac.mp4'], [clip({ length: 6000, from: 1500, again: true, span: 3000 })]) }), 12, 'again', 2);
      const r = await play({ seconds: 3, tracks: tracks(['tone.mov', 'tone.mp4'], [clip({ in: 'tone.mov', start: 1000, length: 2000, fadeIn: 1000 })], [clip({ id: 'd', in: 'tone.mp4', length: 2000 })]) }); smooth(r, STEP * 1.2 + 0.004, 'crossfade'); assert.ok(r.peaks.slice(3, 38).every(x => x > 0.4 && x < 0.56), r.peaks.map(x => x.toFixed(2)).join(' '));
    });
    await test('volume, a silent clip, and a Timeline whose sound is off', async () => {
      const r = await play({ seconds: 1.2, film: 'tone.mov', in: { Volume: 0.5 } }); assert.ok(Math.abs(r.peaks[12] - 0.25) < 0.01, `${r.peaks[12]}`); assert.equal((await play({ seconds: 1.2, film: 'tone.mov', set: { Sound: false } })).voices, 0);
      const s = await play({ seconds: 1.2, tracks: tracks(['tone.mov'], [clip({ in: 'tone.mov', silent: true })]) }); assert.ok(Math.max(...s.peaks) < 1e-4);
    });
    await test('the visit jumps, stands still, and is late', async () => {
      together(await play({ seconds: 2.4, jumps: [0.5, 0.45] }), 12, 'jump', 1); const r = await play({ seconds: 2.8, stands: [0.6, 1] }); assert.ok(r.peaks.slice(20, 30).every(x => x < 0.01), 'silent while it stands'); together(r, 12, 'stands', 1);
      const b = await play({ seconds: 2.6, film: 'tone.mov', blocked: [1, 0.4] }); assert.ok(Math.min(...b.peaks.slice(3, 48)) > 0.4, `a window that is stuck for 0.4 s is not heard: ${b.peaks.map(x => x.toFixed(2)).join(' ')}`); smooth(b, STEP * 1.1 + 0.003, 'stuck'); together(await play({ seconds: 2.6, hz: 5 }), 8, 'five images a second', 2);
    });
    await test('the sound card stands still for a moment: the film finds its place again, at once', async () => {
      for (const z of [0.06, 0.15, 0.3]) for (const at of [0.3, 1.2]) { const r = await once({ seconds: 2.6, card: [at, z] }); assert.ok(r.stood > z * 0.7, `it stood: ${r.stood}`); assert.ok(r.jumps <= 2, `${r.jumps} jumps`); const { off, flashes } = r, d = (r.near.reduce((b, x) => (Math.abs(x - flashes[1]) < Math.abs(b) ? x - flashes[1] : b), 9)) * 1000; assert.ok(Math.abs(d) < 20, `${z} s at ${at}: ${d} ms, ${off}`); }
    });
    await test('its block ends, it leaves the room, Blackout', async () => {
      const e = await play({ seconds: 1.5, film: 'tone.mov', ends: 0.8 }); assert.ok(e.last > 0.75 && e.last < 0.95, `${e.last}`); smooth(e, STEP * 1.1 + 0.02, 'ends'); const l = await play({ seconds: 2, film: 'tone.mov', leaves: 0.6 }); assert.ok(l.last > 1 && l.last < 1.4, `${l.last}`); smooth(l, STEP * 1.1 + 0.003, 'leaves');
      const h = await play({ seconds: 2.8, film: 'tone.mov', hush: [0.5, 1.5] }); smooth(h, STEP * 1.1 + 0.003, 'Blackout'); assert.ok(h.peaks.slice(16, 29).every(x => x < 1e-3) && h.peaks[40] > 0.45, h.peaks.map(x => x.toFixed(2)).join(' ')); assert.ok(h.levels.filter(x => x[0] > 0.9 && x[0] < 1.4).every(x => x[1] > 0.8), 'Level goes on in the dark'); together(await play({ seconds: 2.5, hush: [0.2, 1.4] }).then(r => ({ ...r, flashes: r.flashes.slice(1) })), 12, 'it has gone on underneath', 1);
    });
    await test('two clocks that drift apart: 0.1 %, and nobody hears how it is kept', async () => { const r = await play({ seconds: 12, film: 'tone.mov', fast: 1.0005, set: { Length: 4000, Loop: true } }); smooth(r, STEP * 1.2 + 0.003, 'drift'); assert.ok(Math.abs(r.off[0]) < 0.004, `${r.off}`); });
    await test('the delay of Outputs > Sound: films earlier, all later', async () => { for (const [o, ms] of [[{ early: 0.1 }, -100], [{ later: 0.15 }, 150]]) { const r = await play({ seconds: 2.4, ...o }), d = r.flashes.map((f, i) => (r.tones[i] - f) * 1000); assert.ok(d.length === 2 && d.every(x => Math.abs(x - ms) < 12), `${ms}: ${d}`); } });
    await test('a film without a sound, one that no browser plays, and one that is not there', async () => {
      const r = await play({ seconds: 0.8, film: 'none.mp4' }); assert.deepEqual([Math.max(...r.peaks), r.problems, r.facts['assets/none.mp4'].none], [0, [], true]); assert.match((await play({ seconds: 0.8, film: 'alac.mov' })).problems.join(), /does not hear "alac.mov".*Apple Lossless/); assert.equal(Math.max(...(await play({ seconds: 0.8, film: 'gone.mp4' })).peaks), 0); const late = await play({ seconds: 2.4, film: 'late.mp4' }); assert.ok(late.tones.length >= 1 && Math.abs(late.tones[0] - 1.5) < 0.006, `${late.tones}`);
    });
    assert.deepEqual(w.errors.filter(e => !/suspend/.test(e)), []); console.log(`${n} parts, all well${again ? ` (${again} runs again, for the card stood still)` : ''}; sound and picture are never more than ${worst.toFixed(1)} ms apart, by the clocks`);
  } finally { await w.stop(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
