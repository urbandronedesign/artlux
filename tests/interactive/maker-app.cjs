// The sounds that are computed, in the real app: hidden, without a speaker. The scene is the recipe of the skill. node tests/interactive/maker-app.cjs [--no-build]. IX_SHOTS=<folder> keeps pictures.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), assert = require('node:assert/strict'), { pathToFileURL } = require('node:url');
const { build, launch, killAll, until, wait, root } = require('./app-driver.cjs');
const tmp = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'ix-maker-app-'))), profile = path.join(tmp, 'profile'), dir = path.join(tmp, 'Piece'); let a = null, done = 0;
const shot = async name => { if (process.env.IX_SHOTS) await a.shot(path.join(process.env.IX_SHOTS, `${name}.png`)); };
async function step(name, f) { try { await f(); } catch (e) { e.message = `${name}: ${e.message}`; if (a) { await Promise.race([shot('FAILED').catch(() => {}), wait(2000)]); console.error(a.errors, a.log().slice(-3000)); } throw e; } done++; console.log(`ok  ${name}`); }
const value = (n, pin) => a.text(`[data-node="${n}"][data-pin="${pin}"] .v`), num = async (n, pin) => Number.parseFloat(await value(n, pin));

(async () => {
  if (!process.argv.includes('--no-build')) build();
  const load = f => import(pathToFileURL(path.join(root, f))), { saveProject } = await load('packages/ix-project/src/index.ts'), { SCENES } = await load('packages/ix-mcp/src/skills.ts');
  const { add } = SCENES.find(s => s.name.startsWith('A boat in front of wind')), nodes = {}, wires = []; for (const e of add) if (e.do === 'connect') wires.push({ from: e.from, to: e.to }); else nodes[e.id] = { ...e.node, at: [Object.keys(nodes).length % 6 * 260, Math.floor(Object.keys(nodes).length / 6) * 420] };
  nodes.wall.set = { Output: 'wall' };
  fs.mkdirSync(profile, { recursive: true }); fs.writeFileSync(path.join(profile, 'chat.json'), '{"off":true,"open":false}');
  for (const [f, text] of Object.entries(saveProject({ format: 1, name: 'Piece', blocks: {}, pucks: {}, channels: {}, room: { format: 1, outputs: { wall: { kind: 'screen', name: 'Wall', width: 1280, height: 720 } } }, root: { nodes, wires } }))) { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), text); }
  a = await launch(profile, [dir]); await a.titled(/Piece - /); await a.lean(); await a.button('Fit');
  // From here on each sound that begins has an ear of the test on it.
  await a.page.evaluate(() => { const l = window.ears = [], Own = window.AudioWorkletNode; window.AudioWorkletNode = class extends Own { constructor(ctx, name, o) { super(ctx, name, o); const an = ctx.createAnalyser(); an.fftSize = 32768; this.connect(an); l.push({ kind: o.processorOptions.kind, sink: typeof ctx.sinkId === 'object' ? ctx.sinkId.type : ctx.sinkId, state: () => ctx.state, level: () => { const d = new Float32Array(an.fftSize); an.getFloatTimeDomainData(d); return Math.sqrt(d.reduce((s, x) => s + x * x, 0) / d.length); } }); } }; });
  await step('the four of the scene play, and none has a fault', async () => { for (const n of ['wind', 'turbine', 'water', 'engine']) await until(n, async () => await value(n, 'Playing') === 'on', 20000); assert.deepEqual(a.errors.filter(e => /sound|worklet|Content Security/i.test(e)), []); });
  await step('Gust, Angle and Rise move', async () => { for (const [n, pin] of [['wind', 'Gust'], ['turbine', 'Angle'], ['water', 'Rise']]) { const was = await num(n, pin); await until(`${pin} moves`, async () => Math.abs(await num(n, pin) - was) > 0.01); } });
  await step('samples come out of the thread of the sound card, and nobody hears the test', async () => {
    await a.page.click('[data-n="wind"] > .h'); await a.page.keyboard.press('Delete'); await until('gone', async () => !await a.has('[data-n="wind"]')); await a.menu('undo'); const ear = await until('a new one', () => a.page.evaluate(() => { const e = window.ears.at(-1); return e && { kind: e.kind, sink: e.sink, state: e.state() }; }));
    assert.deepEqual(ear, { kind: 'wind', sink: 'none', state: 'running' }); await until('a level', async () => await a.page.evaluate(() => window.ears.at(-1).level()) > 0.01); console.log(`     wind, before its volume: ${(20 * Math.log10(await a.page.evaluate(() => window.ears.at(-1).level()))).toFixed(1)} dB`);
  });
  await step('its help opens', async () => { await a.page.click('[data-n="wind"] > .h'); await a.page.keyboard.press('F1'); await a.see('.helpbox'); await wait(2000); await shot('maker-help'); await a.page.keyboard.press('Escape'); await wait(300); });
  await step('its picture', async () => { await a.button('Outputs'); await a.see('[data-output="wall"] canvas.preview'); /* The processor makes the shaders of the sea. */ await until('a picture', () => a.page.evaluate(() => { const c = document.querySelector('[data-output="wall"] canvas.preview'); if (!c?.width) return false; const g = new OffscreenCanvas(c.width, c.height).getContext('2d'); g.drawImage(c, 0, 0); return g.getImageData(c.width >> 1, c.height >> 2, 1, 1).data[2] > 100; }), 90000); if (process.env.IX_SHOTS) fs.writeFileSync(path.join(process.env.IX_SHOTS, 'maker-scene.png'), Buffer.from((await a.page.evaluate(() => document.querySelector('[data-output="wall"] canvas.preview').toDataURL())).split(',')[1], 'base64')); });
  await a.close(); await a.end(); a = null; console.log(`${done} steps, all well`);
})().catch(e => { console.error(e); process.exitCode = 1; }).finally(async () => { await killAll(); fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); });
