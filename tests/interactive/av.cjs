// Sound, camera and microphone in the real app, hidden, with the made-up devices of Chromium and no speaker. node tests/interactive/av.cjs [--no-build]. IX_SHOTS=<folder> keeps pictures.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), assert = require('node:assert/strict'), { pathToFileURL } = require('node:url');
const { build, launch, killAll, until, wait, root } = require('./app-driver.cjs'), made = require('./av-made.cjs');
const tmp = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'ix-av-app-'))), at = (...p) => path.join(tmp, ...p), profile = at('profile'), dir = at('Piece'), y4m = at('camera.y4m'), wav = at('mic.wav');
const FAKE = ['--use-fake-device-for-media-stream=device-count=2', `--use-file-for-fake-audio-capture=${wav}`]; let a = null, done = 0;
const shot = async name => { if (process.env.IX_SHOTS) await a.shot(path.join(process.env.IX_SHOTS, `${name}.png`)); };
async function step(name, f) { const t = Date.now(); try { await f(); } catch (e) { e.message = `${name}: ${e.message}`; if (a) { await Promise.race([shot('FAILED').catch(() => {}), wait(2000)]); console.error(a.errors, a.log().slice(-3000)); } throw e; } done++; console.log(`ok  ${name} (${((Date.now() - t) / 1000).toFixed(1)} s)`); }
const open = async args => { a = await launch(profile, [dir, ...args]); await a.titled(/Piece - /); await a.lean(); await a.button('Fit'); };
const value = async (n, pin) => { await a.near(n); return a.text(`[data-node="${n}"][data-pin="${pin}"] .v`); }, num = async (n, pin) => Number.parseFloat(await value(n, pin)), press = async n => { await a.near(n); await a.page.click(`[data-node="${n}"] .go`); };
const said = () => a.page.evaluate(() => [...document.querySelectorAll('[title]')].map(e => e.title).join('\n')), pixels = () => a.page.evaluate(() => { const c = document.querySelector('[data-output="wall"] canvas.preview'); if (!c?.width) return null; const g = new OffscreenCanvas(c.width, c.height).getContext('2d'); g.drawImage(c, 0, 0); return [0.25, 0.75].map(x => [...g.getImageData(Math.floor(c.width * x), c.height >> 1, 1, 1).data].slice(0, 3)); });
/** What the page does with its sound card and its cameras, from here on. */
const watch = () => a.page.evaluate(() => {
  const w = window.seen = { starts: [], streams: [], down: 0 }, start = AudioBufferSourceNode.prototype.start; AudioBufferSourceNode.prototype.start = function (...x) { w.starts.push({ at: performance.now(), down: w.down, state: this.context.state, base: this.context.baseLatency, loop: this.loop, sink: typeof this.context.sinkId === 'object' ? this.context.sinkId.type : this.context.sinkId }); return start.apply(this, x); };
  const m = navigator.mediaDevices, ask = m.getUserMedia.bind(m); m.getUserMedia = async c => { const s = await ask(c); w.streams.push(s); return s; }; addEventListener('click', e => { w.down = e.timeStamp; }, true);
}), starts = () => a.page.evaluate(() => window.seen.starts), alive = () => a.page.evaluate(() => window.seen.streams.flatMap(s => s.getTracks()).filter(t => t.readyState === 'live').length);

(async () => {
  if (!process.argv.includes('--no-build')) build();
  const { saveProject } = await import(pathToFileURL(path.join(root, 'packages/ix-project/src/index.ts')));
  made.camera(y4m); made.mic(wav, 100, 0.5); fs.mkdirSync(path.join(dir, 'assets/sounds'), { recursive: true }); fs.copyFileSync(path.join(root, 'packages/ix-help/assets/bell.wav'), path.join(dir, 'assets/sounds/bell.wav')); fs.copyFileSync(path.join(__dirname, 'sounds/tone.ogg'), path.join(dir, 'assets/sounds/tone.ogg'));
  const files = saveProject({ format: 1, name: 'Piece', blocks: {}, pucks: {}, channels: {}, room: { format: 1, outputs: { wall: { kind: 'screen', name: 'Wall', width: 1280, height: 720 } } }, root: {
    nodes: { go: { use: 'artlux/button@1', at: [0, 0] }, bell: { use: 'artlux/audio-player@1', at: [260, 0], set: { File: 'assets/sounds/bell.wav', Again: 'Over it' } }, hum: { use: 'artlux/audio-player@1', at: [260, 420], set: { File: 'assets/sounds/tone.ogg', Loop: true } }, camera: { use: 'artlux/video-in@1', at: [520, 0], set: { Width: 640, Height: 360 } }, ear: { use: 'artlux/audio-in@1', at: [520, 420] }, wall: { use: 'artlux/screen@1', at: [780, 0], set: { Output: 'wall' } } },
    wires: [{ from: ['go', 'Pressed'], to: ['bell', 'Play'] }, { from: ['camera', 'Picture'], to: ['wall', 'Picture'] }] } });
  for (const [f, text] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), text); }

  await open([]);
  await step('without the switch for the made-up devices nothing opens, not even by force, and no name is told', async () => {
    await until('it is said', async () => /does not let this app use/.test(await said())); assert.equal(await a.page.evaluate(() => navigator.mediaDevices.getUserMedia({ video: true }).then(() => 'open', e => e.name)), 'NotAllowedError'); assert.equal(await a.page.evaluate(() => navigator.mediaDevices.getUserMedia({ audio: true }).then(() => 'open', e => e.name)), 'NotAllowedError');
    assert.equal(await a.page.evaluate(async () => (await navigator.mediaDevices.enumerateDevices()).map(d => d.label).join('')), ''); assert.equal(await value('camera', 'Running'), 'off'); await shot('a1-refused');
  });
  await a.close(); await a.end();

  await open([...FAKE, `--use-file-for-fake-video-capture=${y4m}`]); await watch();
  await step('the camera is on the wall, as in a mirror; it says its size', async () => {
    await until('running', async () => await value('camera', 'Running') === 'on'); await a.button('Outputs'); await a.page.click('.to-dock'); await a.see('[data-output="wall"] canvas.preview'); await a.button('Canvas');
    await until('its picture, turned round', async () => { const p = await pixels(); return p && p[0][2] > 180 && p[0][0] < 70 && p[1][0] > 180 && p[1][2] < 70; }, 15000); assert.match(await value('camera', 'Size'), /640.*360/); await shot('a2-camera');
  });
  await step('the microphone gives its level', async () => { await until('a level', async () => Math.abs(await num('ear', 'Level') - 0.9) < 0.05); assert.ok(await num('ear', 'Bass') > 0.8); });
  await step('a sound that plays by itself, and one that a press begins: how long that takes', async () => {
    await until('it hums', async () => await value('hum', 'Playing') === 'on' && await num('hum', 'Level') > 0.8); assert.equal(await value('bell', 'Playing'), 'off'); const all = [];
    for (let i = 0; i < 12; i++) { const n = (await starts()).length; await press('go'); await until('a start', async () => (await starts()).length > n); const s = (await starts()).at(-1); assert.equal(s.sink, 'none', 'nobody may hear a test'); assert.equal(s.state, 'running'); all.push(s.at - s.down); await wait(130 + i * 7); }
    all.sort((x, y) => x - y); console.log(`     from the click to the sound card: ${all[6].toFixed(1)} ms in the middle, ${all.at(-1).toFixed(1)} ms at most`); assert.ok(all[6] < 40); await until('it rings', async () => await value('bell', 'Playing') === 'on'); await shot('a3-sound'); await until('and ends', async () => await value('bell', 'Playing') === 'off', 5000);
  });
  await step('the node goes, and the camera is closed; undo opens it again', async () => {
    await a.near('camera'); await a.page.click('[data-n=\"camera\"] > .h'); await a.page.keyboard.press('Delete'); await until('gone', async () => !await a.has('[data-n="camera"]')); await wait(2500); const n = await a.page.evaluate(() => window.seen.streams.length);
    await a.menu('undo'); await until('another stream', async () => await a.page.evaluate(() => window.seen.streams.length) === n + 1); await until('running', async () => await value('camera', 'Running') === 'on'); assert.equal(await alive(), 1);
    await a.menu('redo'); await until('closed', async () => await alive() === 0, 6000); await a.menu('undo'); await until('there again', async () => await value('camera', 'Running') === 'on');
  });
  await step('it is chosen by its name', async () => {
    await a.near('camera'); await a.page.click('[data-n=\"camera\"] > .h'); await a.see('select[aria-label="Camera"]'); const l = await until('names', async () => { const l = await a.page.evaluate(() => [...document.querySelector('select[aria-label="Camera"]').options].map(o => o.textContent)); return l.length > 1 && l; }); assert.equal(l[0], 'The first one'); await shot('a4-choose');
    await a.near('ear'); await a.page.click('[data-n=\"ear\"] > .h'); const m = await until('names', async () => { const l = await a.page.evaluate(() => [...document.querySelector('select[aria-label="Microphone"]')?.options ?? []].map(o => o.textContent)); return l.length > 2 && l; }); await a.page.select('select[aria-label="Microphone"]', m[2]); await until('it goes on', async () => await value('ear', 'Running') === 'on'); assert.match(await a.page.evaluate(() => document.querySelector('select[aria-label="Microphone"]').value), new RegExp(m[2].slice(0, 8)));
  });
  await step('Outputs: where the sound goes, how loud, and a test', async () => {
    await a.button('Outputs'); await a.button('Sound'); await a.see('.sound-out .ask'); const l = await a.page.evaluate(() => [...document.querySelector('select[aria-label="Sound output"]').options].map(o => o.textContent)); assert.equal(l[0], 'The usual one'); assert.ok(l.length > 1, l.join()); console.log(`     ${l.join(', ')}`);
    await a.page.select('select[aria-label="Sound output"]', l[1]); await a.page.evaluate(() => { const e = document.querySelector('.sound-out input[type=range]'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, '40'); e.dispatchEvent(new Event('input', { bubbles: true })); }); await until('40', async () => /40 %/.test(await a.text('.sound-out output'))); const tones = await a.page.evaluate(() => { const b = [...document.querySelectorAll('.sound-out .bt')].find(b => b.textContent === 'Test'), was = OscillatorNode.prototype.start; let n = 0; OscillatorNode.prototype.start = function (...x) { n++; return was.apply(this, x); }; b.click(); OscillatorNode.prototype.start = was; return b.disabled ? 'off' : n; }); assert.equal(tones, 2, 'two tones'); await shot('a5-outputs');
    await a.page.click('.sound-out .check input'); await until('it is off', async () => await a.text('.sound-out > .bt') === 'Sound is off'); await until('kept', () => { const s = JSON.parse(fs.readFileSync(path.join(profile, 'state.json'), 'utf8')).sound; return s?.name === l[1] && s.volume === 0.4 && s.mute === true; }); await a.page.keyboard.press('Escape'); await until('it folds', async () => !await a.has('.sound-out .ask'));
  });
  await step('a sound in Content: its length, and it can be heard there', async () => { await a.button('Content'); const c = '.ixf .f-list [data-key="file:assets/sounds/bell.wav"]'; await a.see(c); await a.page.click(c); await until('its length', async () => /0:0[12]/.test(await a.text(c)) || /0:0[12]/.test(await a.text('.f-facts') ?? '')); await a.see('.ixf audio'); await a.page.evaluate(() => { const e = document.querySelector('.ixf audio'); e.preload = 'auto'; e.load(); }); await until('it can be played', () => a.page.evaluate(() => document.querySelector('.ixf audio').readyState >= 1)); await shot('a6-content'); });
  await step('the help of the three is silent, and opens nothing, until one taps', async () => {
    await a.button('Canvas'); for (const n of ['bell', 'camera', 'ear']) { await a.page.click(`[data-n="${n}"] > .h`); const s = (await starts()).length, o = await a.page.evaluate(() => window.seen.streams.length); await a.page.keyboard.press('F1'); await a.see('.helpbox'); await wait(1500); assert.equal((await starts()).length, s, n); assert.equal(await a.page.evaluate(() => window.seen.streams.length), o, n); await shot(`a7-help-${n}`); await a.page.keyboard.press('Escape'); await wait(300); }
  });
  assert.deepEqual(a.errors.filter(e => !/net::|Failed to load/.test(e)), []); if (await a.text('.saved') !== 'Saved') { await a.button('Save'); await until('Saved', async () => await a.text('.saved') === 'Saved'); } await a.close(); await a.end();

  const state = path.join(profile, 'state.json'), s = JSON.parse(fs.readFileSync(state, 'utf8')); s.sound = { name: 'Other speakers', volume: 0.7, mute: false }; fs.writeFileSync(state, JSON.stringify(s));
  await open(['--use-fake-device-for-media-stream=device-count=0']);
  await step('a PC without them: the nodes say it, the rest plays; the speakers of another day are missed aloud', async () => {
    await until('no camera', async () => /this PC has no camera/.test(await said())); await a.button('Outputs'); await until('the button tells', async () => /^Sound !$/.test((await a.text('.sound-out > .bt')).trim())); await a.page.click('.sound-out > .bt'); assert.match(await a.text('.sound-out .problem'), /"Other speakers" is not there now/); await shot('a8-missing'); await a.button('Canvas'); await until('it hums', async () => await value('hum', 'Playing') === 'on');
  });
  await a.close(); await a.end(); console.log(`${done} steps, all well`);
})().catch(e => { console.error(e); process.exitCode = 1; }).finally(async () => { await killAll(); fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); });
