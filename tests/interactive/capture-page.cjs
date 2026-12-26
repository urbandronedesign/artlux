// Cameras and microphones through the real browser, with the made-up ones of Chromium that show and play files made here. No real device is reached. node tests/interactive/capture-page.cjs
const assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { open } = require('./av-window.cjs'), made = require('./av-made.cjs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ix-av-made-')), y4m = path.join(dir, 'camera.y4m'), wav = path.join(dir, 'mic.wav'), ok = t => console.log(`ok   ${t}`), near = (a, b, e, t) => assert.ok(Math.abs(a - b) <= e, `${t}: ${a} is not ${b}`);
const middle = (l, k) => l.map(x => x[k]).sort((a, b) => a - b)[l.length >> 1];
(async () => {
  made.camera(y4m); made.mic(wav, 100, 0.5);
  try {
    let w = await open({ y4m, wav, devices: 'device-count=2' });
    try {
      let r = await w.run("window.av.capture({ cameras: [['', 640, 360]], ms: 2500 })"); console.log(`     ${JSON.stringify({ ...r, levels: undefined })}`);
      assert.equal(r.facts.cameras[''].is, 'running'); assert.deepEqual([r.facts.cameras[''].width, r.facts.cameras[''].height], [640, 360]); assert.equal(r.streams, 1, 'two visits, one camera'); assert.ok(r.pixels[0][0] > 200 && r.pixels[0][2] < 60 && r.pixels[1][2] > 200 && r.pixels[1][0] < 60, JSON.stringify(r.pixels)); assert.ok(r.n > 20); ok('the first camera: its picture as it is, opened once for two');
      assert.deepEqual(r.after, { open: [], live: 0 }); assert.deepEqual([r.needs[0], r.needs.at(-1)], ['10', '00']); ok('nobody wants it any more: it is let go, and the door is shut');
      r = await w.run(`window.av.capture({ cameras: [[${JSON.stringify(r.names.cameras[0])}, 640, 360], ['Nobody', 640, 360]], ms: 1500 })`); assert.equal(Object.values(r.facts.cameras)[0].is, 'running'); assert.equal(r.facts.cameras.Nobody.is, 'missing'); assert.equal(r.streams, 1); ok('one by its name; another that is not there is said, and nothing else is opened for it');
      r = await w.run("window.av.capture({ mics: [''], ms: 2000 })"); const l = [0, 1, 2, 3].map(k => middle(r.levels, k)); console.log(`     100 Hz: ${l.map(x => x.toFixed(2))} ${JSON.stringify(r.settings)}`); assert.equal(r.facts.mics[''].is, 'running'); near(l[0], 1 + 20 * Math.log10(0.5) / 60, 0.04, 'Level'); near(l[1], l[0], 0.06, 'Bass'); assert.ok(l[2] < l[1] - 0.3 && l[3] < l[1] - 0.5); assert.deepEqual([r.settings[0].echoCancellation, r.settings[0].noiseSuppression, r.settings[0].autoGainControl], [false, false, false]); assert.deepEqual(r.after, { open: [], live: 0 }); assert.equal(r.needs[0], '01'); ok('a microphone: a low tone is Bass, nothing in it is "improved"');
      await w.stop(); w = await open({ y4m, ask: true }); assert.equal((await w.run("window.av.capture({ cameras: [['', 640, 360]], ms: 1500 })")).facts.cameras[''].is, 'running'); w.refuse(true); await new Promise(q => setTimeout(q, 200)); r = await w.run("window.av.capture({ cameras: [['', 640, 360]], ms: 1000 })"); assert.equal(r.facts.cameras[''].is, 'refused'); assert.equal(r.streams, 0); ok('refused: it is said');
      assert.deepEqual(w.errors.filter(e => !/willReadFrequently/.test(e)), []);
    } finally { await w.stop(); }
    w = await open({ devices: 'device-count=2' });
    try { const r = await w.run("window.av.capture({ cameras: [['', 640, 360], ['fake_device_1', 640, 360], ['fake_device_0', 320, 240]], ms: 1500 })"); console.log(`     ${r.names.cameras.join(', ')}`); assert.equal(r.names.cameras.length, 2); assert.equal(new Set(r.names.cameras).size, 2); assert.deepEqual(Object.values(r.facts.cameras).map(c => c.is), ['running', 'running', 'running']); assert.equal(r.streams, 2, 'three nodes, two cameras'); assert.equal(r.after.live, 0); ok('two cameras at once, by their names'); } finally { await w.stop(); }
    made.mic(wav, 8000, 0.25); w = await open({ wav, devices: 'device-count=0' });
    try { let r = await w.run("window.av.capture({ cameras: [['', 640, 360]], ms: 800 })"); assert.equal(r.facts.cameras[''].is, 'missing'); ok('a PC without a camera'); r = await w.run("window.av.capture({ mics: [''], ms: 2000 })"); const l = [0, 1, 2, 3].map(k => middle(r.levels, k)); console.log(`     8000 Hz: ${l.map(x => x.toFixed(2))}`); near(l[3], l[0], 0.06, 'Treble'); assert.ok(l[1] < 0.3 && l[2] < l[3] - 0.3); ok('a high tone is Treble'); } finally { await w.stop(); }
    console.log('all well');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
})().catch(e => { console.error(e); process.exitCode = 1; });
