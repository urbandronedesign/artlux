// The sound of a film in the real app, hidden and into no speaker: an old Timeline stays silent, Sound turns it on, Blackout silences it, and the tone comes with its flash, in the preview and in a window of the Chromium output.
// node tests/interactive/film-sound.cjs [--no-build]. IX_SHOTS=<folder> keeps pictures.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), assert = require('node:assert/strict'), { pathToFileURL } = require('node:url');
Object.assign(process.env, { ARTLUX_IX_OUTPUT: 'browser', ARTLUX_NVWARP_PRETEND: '1' }); if (process.env.IX_CARD !== '1') process.env.ARTLUX_IX_SOFTWARE = '1';
const { build, launch, killAll, until, wait, root } = require('./app-driver.cjs'), tmp = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'ix-film-sound-'))), dir = path.join(tmp, 'Piece'); let a = null;
const shot = async name => { if (process.env.IX_SHOTS) await a.shot(path.join(process.env.IX_SHOTS, `${name}.png`)); }, ok = t => console.log(`ok   ${t}`);
/** In a page: when a picture turns white, by the clock that all pages of this PC share. */
const FLASHES = `(get => { const f = window.flashes = [], c = new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true }); let was = true; window.flashNow = s => { c.drawImage(s, 0, 0, 1, 1); const on = c.getImageData(0, 0, 1, 1).data[0] > 128; if (on && !was) f.push(performance.timeOrigin + performance.now()); was = on; }; if (get) { const go = () => { requestAnimationFrame(go); const s = get(); if (s?.width) window.flashNow(s); }; go(); } })`;
/** In the window of the app: what the sound card is told, and when that is heard. */
const listen = () => a.page.evaluate(() => {
  const w = window.ears = { tones: [], map: -Infinity, ctx: null, gains: [], end: null }, start = AudioBufferSourceNode.prototype.start, join = AudioNode.prototype.connect, first = new WeakMap(); let old = -Infinity, turn = 0;
  AudioNode.prototype.connect = function (to, ...x) { if (to instanceof AudioDestinationNode) w.end = this; return join.call(this, to, ...x); };
  setInterval(() => { if (!w.ctx) return; const now = performance.now(), d = w.ctx.currentTime - now / 1000; if (now - turn > 1000) { old = w.now ?? d; w.now = d; turn = now; } w.now = Math.max(w.now ?? d, d); w.map = Math.max(old, w.now); }, 8);
  AudioBufferSourceNode.prototype.start = function (when = 0, at = 0, long = Infinity) {
    w.ctx = this.context; const b = this.buffer, d = b.getChannelData(0); let i = first.get(b); if (i === undefined) first.set(b, i = d.findIndex(v => Math.abs(v) > 0.08));
    // The tone in this piece, if it has one: when the card plays it.
    const t = i / b.sampleRate; /* It may begin a hair later, when the clocks are brought together. */ if (i > 0 && t >= at - 0.005 && t < at + long) { const heard = when + t - at; setTimeout(() => w.tones.push(performance.timeOrigin + (heard - w.map + w.ctx.outputLatency) * 1000), Math.max(0, (heard - w.ctx.currentTime) * 1000 + 30)); }
    return start.call(this, when, at, long);
  };
});
const pairs = (tones, flashes) => flashes.map(f => tones.reduce((b, t) => (Math.abs(t - f) < Math.abs(b) ? t - f : b), 1e9)).filter(d => Math.abs(d) < 400), say = l => { const s = l.toSorted((x, y) => x - y); return { n: s.length, least: s[0], middle: s[s.length >> 1], most: s.at(-1) }; }, text = s => `${s.middle.toFixed(0)} ms in the middle, from ${s.least.toFixed(0)} to ${s.most.toFixed(0)}, of ${s.n}`;
(async () => {
  if (!process.argv.includes('--no-build')) build();
  const { saveProject } = await import(pathToFileURL(path.join(root, 'packages/ix-project/src/index.ts'))); fs.mkdirSync(path.join(dir, 'assets'), { recursive: true }); for (const f of ['aac.mp4', 'hap.mov', 'none.mp4', 'alac.mov']) fs.copyFileSync(path.join(__dirname, 'films', f), path.join(dir, 'assets', f));
  // Another film to measure with, such as a long one: a flash and a tone at each full second.
  const mine = process.env.IX_FILM ?? path.join(__dirname, 'films/aac.mp4'); fs.copyFileSync(mine, path.join(dir, 'assets', path.basename(mine)));
  // As a project from before films had sound.
  const files = saveProject({ format: 1, name: 'Piece', blocks: {}, pucks: {}, channels: {}, room: { format: 1, outputs: { wall: { kind: 'screen', name: 'Wall', width: 640, height: 480 } } }, root: {
    nodes: { film: { use: 'artlux/video-file@1', at: [0, 0], set: { File: `assets/${path.basename(mine)}` } }, play: { use: 'artlux/timeline@1', at: [300, 0], set: { Length: Number(process.env.IX_LENGTH ?? 3000), Loop: true } }, wall: { use: 'artlux/screen@1', at: [600, 0], set: { Output: 'wall' } } },
    wires: [{ from: ['film', 'Film'], to: ['play', 'Film 1'] }, { from: ['play', 'Picture'], to: ['wall', 'Picture'] }] } });
  for (const [f, t] of Object.entries(files)) { const p = path.join(dir, f); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, t); }
  a = await launch(path.join(tmp, 'profile'), [dir]); await a.titled(/Piece - /); await a.lean(); await a.button('Fit'); await listen(); const tones = () => a.page.evaluate(() => window.ears.tones);
  await a.button('Outputs'); await a.page.click('.to-dock'); await a.see('[data-output="wall"] canvas.preview'); await a.button('Canvas'); await a.page.evaluate(`${FLASHES}(() => document.querySelector('[data-output="wall"] canvas.preview'))`);
  await until('the film plays', async () => (await a.page.evaluate(() => window.flashes.length)) > 1, 20000); assert.equal(await a.page.evaluate(() => window.ears.ctx), null); ok('a Timeline from before: its film plays, and the sound card is not even opened');
  await a.page.click('[data-n="play"] > .h'); await a.see('.insp'); await shot('1-off');
  await a.page.evaluate(() => { const l = [...document.querySelectorAll('.insp label, .insp .row')].find(e => /^Sound/.test(e.textContent.trim())); if (!l) throw new Error(document.querySelector('.insp').textContent); (l.querySelector('input') ?? l.querySelector('button') ?? l).click(); });
  await until('tones', async () => (await tones()).length > 1, 15000); await shot('2-on'); ok('Sound on: one hears it');
  const measure = async (flashes, n) => { const f0 = (await flashes()).length + 1; await until('flashes', async () => (await flashes()).length >= f0 + n, 40000); await wait(300); return say(pairs(await tones(), (await flashes()).slice(f0))); };
  const here = await measure(() => a.page.evaluate(() => window.flashes), 8); console.log(`     preview: the tone against its flash: ${text(here)}`);
  await a.button('Outputs'); await a.page.evaluate(() => [...document.querySelectorAll('[data-output="wall"] button')].find(x => x.ariaLabel === 'A window of its own' || x.textContent.trim() === 'A window of its own').click()); await until('the output', () => /\[browser-output\] up/.test(a.log()), 20000);
  const p = await (await until('its page', async () => (await a.browser.targets()).find(t => t.url().startsWith('app://output/')), 10000)).asPage(); await p.evaluate(`${FLASHES}(null); { const give = OffscreenCanvas.prototype.transferToImageBitmap; OffscreenCanvas.prototype.transferToImageBitmap = function () { const b = give.call(this); if (b.width > 1) window.flashNow(b); return b; }; }`);
  const there = await measure(() => p.evaluate(() => window.flashes), 8); console.log(`     Chromium output: ${text(there)}`);
  console.log(`     the card adds ${(await a.page.evaluate(() => window.ears.ctx.outputLatency * 1000)).toFixed(0)} ms`);
  // Blackout: what comes out falls to nothing, and the film goes on underneath.
  await a.page.evaluate(() => { const { ctx, end } = window.ears, m = ctx.createAnalyser(), d = new Float32Array(2048); m.fftSize = 2048; end.connect(m); window.peak = 0; setInterval(() => { m.getFloatTimeDomainData(d); for (const x of d) window.peak = Math.max(window.peak, Math.abs(x)); }, 20); });
  const loudest = async ms => { await a.page.evaluate(() => { window.peak = 0; }); await wait(ms); return a.page.evaluate(() => window.peak); }; assert.ok(await loudest(3000) > 0.3); await a.button('Blackout'); await wait(700); assert.ok(await loudest(3000) < 1e-3, 'silent'); await a.button('Sound'); await a.see('.sound-out .ask'); assert.match(await a.text('.sound-out .ask'), /Blackout is on/); await shot('3-blackout'); await a.button('Sound');
  const n = (await tones()).length; await wait(3200); assert.ok((await tones()).length > n, 'it goes on'); await a.button('Blackout'); await wait(700); assert.ok(await loudest(3000) > 0.3, 'and is back'); ok('Blackout: silent, and back in the middle of the film');
  // Content says what each film has.
  await a.button('Content'); for (const [f, re] of [['aac.mp4', /Sound: AAC, 48 kHz, mono/], ['hap.mov', /Sound: Uncompressed 16 bit/], ['none.mp4', /No sound/], ['alac.mov', /Apple Lossless.*Save the film with AAC/]]) { const c = `.ixf .f-list [data-key="file:assets/${f}"]`; await a.see(c); await a.page.click(c); await until(`${f} says it`, async () => re.test(await a.text('.f-details') ?? '')); if (f === 'hap.mov') { await a.see('.f-details audio'); await shot('4-content'); } } ok('Content: how the sound of each film is made, and one can listen to a HAP film');
  for (const [what, s] of [['preview', here], ['output', there]]) { assert.ok(s.n >= 6, `${what}: ${JSON.stringify(s)}`); if (!process.env.IX_ONLY_SAY) assert.ok(Math.abs(s.middle) < 40, `${what}: ${text(s)}`); }
  assert.deepEqual(a.errors.filter(e => !/net::|Failed to load/.test(e)), []); await a.button('Save').catch(() => {}); await until('Saved', async () => await a.text('.saved') === 'Saved'); await a.close(); await a.end(); a = null; console.log('all well');
})().catch(async e => { console.error(e); if (a) { await Promise.race([shot('FAILED').catch(() => {}), wait(2000)]); console.error(a.errors, a.log().slice(-2500)); } process.exitCode = 1; }).finally(async () => { await killAll(); fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); });
