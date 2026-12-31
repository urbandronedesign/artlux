// The pond (examples/interactive-floor) in the real app, hidden: people on the simulated floor of the page Controls, each stone, three at once, a hand on the wall, then nobody.
//   IX_CARD=1 node tests/interactive/floor-example.cjs [--no-build]. IX_SHOTS=<folder> keeps a picture of each screen at each step.
// It needs the graphics card: drawn by the processor the app refuses the shader of the wall as too heavy, and the wall is black. So without IX_CARD=1 it does nothing.
// What the piece does is checked in app-floor-example.test.ts. Here: that the app opens it without a word, and that the screens show it.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), assert = require('node:assert/strict');
const { build, launch, killAll, until, wait, root } = require('./app-driver.cjs');
const tmp = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'ix-pond-'))), dir = path.join(tmp, 'Pond'); let a = null;
/** The picture of a screen as the app draws it, as a PNG. */
const picture = o => a.page.evaluate(o => document.querySelector(`[data-output="${o}"] canvas.preview`)?.toDataURL('image/png') ?? null, o);
const shot = async name => { if (!process.env.IX_SHOTS) return; fs.mkdirSync(process.env.IX_SHOTS, { recursive: true }); for (const o of ['floor', 'wall']) { const u = await picture(o); if (u) fs.writeFileSync(path.join(process.env.IX_SHOTS, `app-${name}-${o}.png`), Buffer.from(u.split(',')[1], 'base64')); } await a.shot(path.join(process.env.IX_SHOTS, `app-${name}-window.png`)); };
/** A screen in brief: the mean colour of the upper half of its picture. */
const mean = o => a.page.evaluate(o => { const c = document.querySelector(`[data-output="${o}"] canvas.preview`); if (!c?.width) return null; const g = new OffscreenCanvas(32, 18).getContext('2d'); g.drawImage(c, 0, 0, 32, 18); const d = g.getImageData(0, 0, 32, 9).data; const m = [0, 0, 0]; for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) m[k] += d[i + k] * 4 / d.length; return m.map(Math.round); }, o);
const far = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
/** A click on the floor of Controls: x, y as parts of the floor from its top left. A person stands there, and stays. */
const spot = (x, y) => a.page.evaluate((x, y) => { const r = document.querySelector('.glass.floor').getBoundingClientRect(); return [r.left + r.width * x, r.top + r.height * y]; }, x, y);
const stand = async (x, y) => a.page.mouse.click(...await spot(x, y));
const away = () => a.page.evaluate(() => [...document.querySelectorAll('.floor-tools button')].at(-1).click());
/** The three stones, as parts of the floor: from -810 to 810 of 1778 units across, at 200 of 1000 down from the middle. */
const STONE = [0.5 - 540 / 1777.8, 0.5, 0.5 + 540 / 1777.8], DOWN = 0.7;
async function step(name, f) { const t = Date.now(); try { await f(); } catch (e) { e.message = `${name}: ${e.message}`; if (a) { await Promise.race([shot('FAILED').catch(() => {}), wait(2000)]); console.error(a.errors, a.log().slice(-2000)); } throw e; } console.log(`ok  ${name} (${((Date.now() - t) / 1000).toFixed(1)} s)`); }

(async () => {
  if (process.env.IX_CARD !== '1') return console.log('SKIPPED, nothing was walked: the pond needs the graphics card (IX_CARD=1).');
  if (!process.argv.includes('--no-build')) build();
  fs.cpSync(path.join(root, 'examples/interactive-floor'), dir, { recursive: true });
  a = await launch(path.join(tmp, 'profile'), [dir]); await a.titled(/^Pond - /, 20000); await a.lean(); await a.button('Outputs'); await a.page.click('.to-dock'); await a.see('[data-output="wall"] canvas.preview');
  await a.button('Controls'); await a.see('.glass.floor'); const seen = {};
  const settle = async (name, ms = 7000) => { await wait(ms); seen[name] = await mean('wall'); await shot(name); };

  await step('nobody: water and the quiet wall, on both screens', async () => { await until('a picture on both', async () => { const f = await mean('floor'), w = await mean('wall'); return f && w && far(f, [0, 0, 0]) > 8 && far(w, [0, 0, 0]) > 8; }, 60000); await settle('1-nobody', 3000); });
  await step('one walker: they are pulled along', async () => { await stand(0.2, 0.25); const m = a.page.mouse; await m.move(...await spot(0.2, 0.25)); await m.down(); for (let i = 1; i <= 24; i++) { await m.move(...await spot(0.2 + i * 0.022, 0.25 + Math.sin(i / 5) * 0.08)); await wait(60); } await shot('2-walker'); await m.up(); await away(); await wait(800); });
  for (const [k, name] of ['3-rose', '4-gold', '5-jade'].entries()) await step(`somebody on the stone ${name.slice(2)}: the wall changes`, async () => { await stand(STONE[k], DOWN); await settle(name); await away(); await wait(1500); });
  await step('the three pictures are three, and none is the quiet one', async () => { const l = ['1-nobody', '3-rose', '4-gold', '5-jade'].map(n => seen[n]); for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) assert.ok(far(l[i], l[j]) > 6, `${i} and ${j}: ${JSON.stringify(l)}`); });
  await step('one on each stone: the fourth picture', async () => { for (const x of STONE) { await stand(x, DOWN); await wait(200); } await settle('6-three'); assert.ok(['1-nobody', '3-rose', '4-gold', '5-jade'].every(n => far(seen[n], seen['6-three']) > 6), JSON.stringify(seen)); });
  await step('a hand on the wall: rings and a koi', async () => { await a.button('Touch'); await a.see('[data-screen="wall"]'); const r = await a.page.evaluate(() => { const r = document.querySelector('[data-screen="wall"]').getBoundingClientRect(); return [r.left + r.width * 0.62, r.top + r.height * 0.4]; }), m = a.page.mouse; await m.move(...r); await m.down(); await wait(2500); await shot('7-touch'); await m.up(); await wait(3000); await shot('7-touch-koi'); });
  await step('all away, and 20 s: the wall is quiet again', async () => { await a.button('People'); await a.see('.glass.floor'); await away(); await wait(12000); assert.ok(far(await mean('wall'), seen['1-nobody']) > 6, 'not yet'); await until('quiet', async () => far(await mean('wall'), seen['1-nobody']) < 6, 60000); await shot('8-quiet'); });
  const size = await a.page.evaluate(() => ['floor', 'wall'].map(o => { const c = document.querySelector(`[data-output="${o}"] canvas.preview`); return `${c.width} x ${c.height}`; })); console.log(`    the pictures of the app: ${size.join(', ')}`);
  assert.deepEqual(a.errors, []); await a.button('Canvas'); await a.lean(); await a.button('Fit'); await wait(600); if (process.env.IX_SHOTS) await a.shot(path.join(process.env.IX_SHOTS, 'app-canvas.png'));
  await a.close(); await a.end(); a = null;
})().catch(e => { console.error(`BAD ${e.message}`); process.exitCode = 1; }).finally(async () => { await killAll(); fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); process.exit(process.exitCode ?? 0); });
