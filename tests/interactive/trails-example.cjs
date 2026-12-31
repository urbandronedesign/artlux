// The trails (examples/interactive-trails) in the real app, hidden: nobody, one walker, several, a hand on the wall with the mouse while people stand on
// the floor, a crowd, then all away. The screens are asked for their pixels: two people have two colours, and the trails are gone after their Life.
//   node tests/interactive/trails-example.cjs [--no-build]. It draws with the processor (IX_CARD=1: on the card). IX_SHOTS=<folder> keeps pictures at full size:
// give IX_CARD=1 with it, or the walk is too slow to see its own trails.
// What the piece does is checked in app-trails-example.test.ts.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), assert = require('node:assert/strict');
const { build, launch, killAll, until, wait, root } = require('./app-driver.cjs');
const tmp = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'ix-trails-'))), dir = path.join(tmp, 'Trails'); let a = null;
/** A screen: how much of it is lit, and the colours of what is bright, as hues (0 to 360) with their share. */
const seen = o => a.page.evaluate(o => {
  const c = document.querySelector(`[data-output="${o}"] canvas.preview`); if (!c?.width) return null;
  const g = new OffscreenCanvas(c.width, c.height).getContext('2d'); g.drawImage(c, 0, 0); const d = g.getImageData(0, 0, c.width, c.height).data, hues = new Array(36).fill(0); let lit = 0, mean = 0;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i], gr = d[i + 1], b = d[i + 2], most = Math.max(r, gr, b), least = Math.min(r, gr, b); mean += r + gr + b;
    if (most < 90) continue; lit++; if (most - least < 60) continue;
    const h = most === r ? ((gr - b) / (most - least) + 6) % 6 : most === gr ? (b - r) / (most - least) + 2 : (r - gr) / (most - least) + 4; hues[Math.floor(h * 6) % 36]++;
  }
  return { lit: lit / (c.width * c.height), mean: mean / (c.width * c.height) / 3, hues };
}, o);
/** Groups of hues that stand apart: how many colours one sees. A small group does not count. */
const colours = hues => { const all = hues.reduce((s, v) => s + v, 0), on = hues.map(v => v > all * 0.02 && v > 8); let n = 0; on.forEach((v, i) => { if (v && !on[(i + 35) % 36]) n++; }); return n; };
const picture = o => a.page.evaluate(o => document.querySelector(`[data-output="${o}"] canvas.preview`)?.toDataURL('image/png') ?? null, o);
const shot = async (name, outputs = ['floor']) => { if (!process.env.IX_SHOTS) return; fs.mkdirSync(process.env.IX_SHOTS, { recursive: true }); for (const o of outputs) { const u = await picture(o); if (u) fs.writeFileSync(path.join(process.env.IX_SHOTS, `${name}-${o}.png`), Buffer.from(u.split(',')[1], 'base64')); } };
const spot = (sel, x, y) => a.page.evaluate((sel, x, y) => { const r = document.querySelector(sel).getBoundingClientRect(); return [r.left + r.width * x, r.top + r.height * y]; }, sel, x, y);
const away = () => a.button('All away');
const walk = async n => { await a.page.evaluate(() => { const i = document.querySelector('[aria-label="Walk about"]'); i.focus(); i.select?.(); }); await a.page.keyboard.type(String(n)); await a.page.keyboard.press('Enter'); };
const people = async () => Number(await a.page.evaluate(() => document.querySelector('[data-fact="people"] p')?.textContent));
async function step(name, f) { const t = Date.now(); try { await f(); } catch (e) { e.message = `${name}: ${e.message}`; if (a) { await Promise.race([shot('FAILED', ['floor', 'wall']).catch(() => {}), wait(2000)]); console.error(a.errors, a.log().slice(-2000)); } throw e; } console.log(`ok  ${name} (${((Date.now() - t) / 1000).toFixed(1)} s)`); }

(async () => {
  if (!process.argv.includes('--no-build')) build();
  fs.cpSync(path.join(root, 'examples/interactive-trails'), dir, { recursive: true });
  a = await launch(path.join(tmp, 'profile'), [dir]); await a.titled(/^Trails - /, 20000); await a.lean(); await a.button('Outputs'); await a.page.click('.to-dock'); await a.see('[data-output="wall"] canvas.preview');
  // Pictures to keep are taken at the size of the screens of the room: the whole window is then so large that only the card (IX_CARD=1) keeps up.
  if (process.env.IX_SHOTS) await a.page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1920 / 442 });
  await a.button('Controls'); await a.see('.glass.floor');
  // Exact places: with *Like a real sensor* somebody is lost now and then, and two who are near are one, so no count would hold.
  await a.page.evaluate(() => [...document.querySelectorAll('.floor-tools label')].find(e => e.textContent.trim() === 'Like a real sensor').click());

  await step('nobody: a night that is nearly black, with a few specks', async () => {
    await until('both drawn', async () => { const f = await seen('floor'), w = await seen('wall'); return f && w && f.mean > 1 && w.mean > 1; }, 90000); await wait(2000);
    for (const o of ['floor', 'wall']) { const s = await seen(o); assert.ok(s.mean < 14, `${o} is dark: ${s.mean}`); assert.ok(s.lit < 0.001, `${o}: ${s.lit}`); }
    await shot('1-nobody', ['floor', 'wall']);
  });
  await step('one walker: one trail of one colour', async () => {
    const m = a.page.mouse; await m.move(...await spot('.glass.floor', 0.12, 0.5)); await m.down();
    for (let i = 1; i <= 40; i++) { await m.move(...await spot('.glass.floor', 0.12 + i * 0.019, 0.5 + Math.sin(i / 7) * 0.24)); await wait(70); }
    await shot('2-one-walker');
    // A screen may be asked while it is between two pictures: ask until it shows one.
    const s = await until('the trail', async () => { const s = await seen('floor'); return s.lit > 0.002 && s; });
    assert.equal(colours(s.hues), 1, `${s.hues}`); await m.up(); await away();
  });
  await step('two people who stand: two colours', async () => {
    await wait(5000); for (const x of [0.25, 0.75]) await a.page.mouse.click(...await spot('.glass.floor', x, 0.5));
    await wait(3000); assert.equal(await people(), 2); await until('two colours', async () => colours((await seen('floor')).hues) === 2); await shot('2b-two-standing'); await away();
  });
  await step('five walk about: several colours, and the wall stays quiet', async () => {
    await walk(5); await wait(9000); await shot('3-five-walkers'); const s = await seen('floor'); assert.ok(colours(s.hues) >= 3, `${s.hues}`); assert.ok((await seen('wall')).lit < 0.001, 'a walker is no hand'); await walk(0); await away(); await wait(1000);
  });
  await step('a hand on the wall with the mouse, while people stand on the floor', async () => {
    for (const [x, y] of [[0.2, 0.35], [0.5, 0.65], [0.8, 0.3]]) await a.page.mouse.click(...await spot('.glass.floor', x, y));
    await a.button('Touch'); await a.see('[data-screen="wall"]');
    const m = a.page.mouse; await m.move(...await spot('[data-screen="wall"]', 0.15, 0.6)); await m.down();
    for (let i = 1; i <= 40; i++) { await m.move(...await spot('[data-screen="wall"]', 0.15 + i * 0.017, 0.6 - Math.sin(i / 40 * Math.PI * 2) * 0.25)); await wait(70); }
    await shot('4-one-hand', ['wall', 'floor']); const s = await until('a trail on the wall', async () => { const s = await seen('wall'); return s.lit > 0.002 && s; }), f = await until('the people stay on the floor', async () => { const f = await seen('floor'); return f.lit > 0.002 && f; });
    assert.equal(colours(s.hues), 1, `${s.hues}`);
    // Not one of the colours of the floor.
    const top = h => h.indexOf(Math.max(...h)); for (let i = 0; i < 36; i++) if (f.hues[i] > 100) assert.ok(Math.min(Math.abs(i - top(s.hues)), 36 - Math.abs(i - top(s.hues))) > 0, 'the colour of the hand is its own');
    await m.up();
  });
  await step('three hands on the wall: three fingers', async () => {
    const t = a.page.touchscreen, at = async (x, y) => spot('[data-screen="wall"]', x, y), hands = [];
    for (const [x, y] of [[0.2, 0.3], [0.5, 0.75], [0.8, 0.3]]) hands.push({ x, y, touch: await t.touchStart(...await at(x, y)) });
    for (let i = 1; i <= 30; i++) { for (const [k, h] of hands.entries()) await h.touch.move(...await at(h.x + Math.sin(i / 10 + k * 2) * 0.12, h.y + Math.sin(i / 7 + k) * 0.17)); await wait(50); }
    await shot('4-three-hands', ['wall']); const s = await seen('wall'); assert.ok(colours(s.hues) >= 3, `${s.hues}`);
    for (const h of hands) await h.touch.end();
    await a.button('People'); await a.see('.glass.floor'); await away();
  });
  await step('a crowd of 30', async () => {
    await walk(30); await wait(12000); assert.ok(await people() >= 28, `${await people()}`); await shot('5-crowd'); const s = await seen('floor'); assert.ok(colours(s.hues) >= 4 && s.hues.filter(v => v > 8).length >= 14, `${s.hues}`); });
  await step('all away: what is left fades, and nothing vanishes at once', async () => {
    await walk(0); await away(); await wait(700); const just = await seen('floor'); await shot('6-just-left'); assert.ok(just.lit > 0.002, `still there: ${just.lit}`);
    await wait(3000); assert.ok((await seen('floor')).lit < just.lit / 2, 'fading');
    await until('quiet again', async () => { const s = await seen('floor'); return s.lit < 0.001; }, 30000); await shot('7-quiet');
  });
  const size = await a.page.evaluate(() => [...document.querySelectorAll('[data-output] canvas.preview')].map(c => `${c.width} x ${c.height}`)); console.log(`    the pictures of the app: ${size.join(', ')}`);
  assert.deepEqual(a.errors, []);
  if (process.env.IX_SHOTS) {
    await a.page.setViewport(null); await walk(5); await wait(6000); await a.shot(path.join(process.env.IX_SHOTS, 'window.png'));
    await a.button('Canvas'); await a.lean(); await a.button('Fit'); await wait(800); await a.shot(path.join(process.env.IX_SHOTS, 'canvas.png'));
  }
  await a.close(); await a.end(); a = null;
})().catch(e => { console.error(`BAD ${e.message}`); process.exitCode = 1; }).finally(async () => { await killAll(); fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); process.exit(process.exitCode ?? 0); });
