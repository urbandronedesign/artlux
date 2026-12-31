// People in a room without a table, in the real app, hidden: two screens of 1920 x 1080, somebody is put on the floor of the page Controls, and light is where they stand, on both. node tests/interactive/people-room.cjs [--no-build]. IX_SHOTS=<folder> keeps pictures.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), assert = require('node:assert/strict'), { pathToFileURL } = require('node:url');
const { build, launch, killAll, until, wait, root } = require('./app-driver.cjs');
const tmp = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'ix-people-'))), dir = path.join(tmp, 'Room'); let a = null, done = 0;
const shot = async name => { if (process.env.IX_SHOTS) await a.shot(path.join(process.env.IX_SHOTS, `${name}.png`)); };
async function step(name, f) { try { await f(); } catch (e) { e.message = `${name}: ${e.message}`; if (a) { await Promise.race([shot('FAILED').catch(() => {}), wait(2000)]); console.error(a.errors, a.log()); } throw e; } done++; console.log(`ok  ${name}`); }
/** Where the light is on a screen, from 0 to 1. Null: it is dark. */
const light = o => a.page.evaluate(o => { const c = document.querySelector(`[data-output="${o}"] canvas.preview`); if (!c?.width) return null; const g = new OffscreenCanvas(c.width, c.height).getContext('2d'); g.drawImage(c, 0, 0); const d = g.getImageData(0, 0, c.width, c.height).data; let n = 0, x = 0, y = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 120) { n++; x += i / 4 % c.width; y += Math.floor(i / 4 / c.width); } return n ? [x / n / c.width, y / n / c.height] : null; }, o);
const lit = (what, x) => until(what, async () => { const l = [await light('left'), await light('right')]; return x === null ? l.every(p => !p) : l.every(p => p && Math.abs(p[0] - x) < 0.04 && Math.abs(p[1] - 0.5) < 0.06); });
const page = name => a.button(name), floor = f => a.page.evaluate(f => { const r = document.querySelector('.glass.floor').getBoundingClientRect(); return [r.left + r.width * f, r.top + r.height / 2]; }, f);

(async () => {
  if (!process.argv.includes('--no-build')) build();
  const { saveProject } = await import(pathToFileURL(path.join(root, 'packages/ix-project/src/index.ts'))), screen = name => ({ kind: 'screen', name, width: 1920, height: 1080 }), wire = (a, b) => ({ from: a.split('.'), to: b.split('.') });
  fs.mkdirSync(dir, { recursive: true });
  const files = saveProject({ format: 1, name: 'Room', blocks: {}, pucks: {}, channels: {}, room: { format: 1, outputs: { left: screen('Left'), right: screen('Right') } }, root: {
    nodes: { who: { use: 'artlux/people@1', at: [0, 0] }, spots: { use: 'artlux/circle@1', at: [300, 0], in: { Radius: { value: 90 } } }, sheet: { use: 'artlux/renderer-2d@1', at: [600, 0] }, l: { use: 'artlux/screen@1', at: [900, 0], set: { Output: 'left' } }, r: { use: 'artlux/screen@1', at: [900, 300], set: { Output: 'right' } } },
    wires: [wire('who.Points', 'spots.At'), wire('spots.Layer', 'sheet.Layers'), wire('sheet.Picture', 'l.Picture'), wire('sheet.Picture', 'r.Picture')] } });
  for (const [f, text] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), text); }
  a = await launch(path.join(tmp, 'profile'), [dir]); await a.titled(/Room - /); await a.lean(); await page('Outputs'); await a.page.click('.to-dock'); await a.see('[data-output="right"] canvas.preview');

  await step('nobody: both screens are dark, and Controls opens with People', async () => { await page('Controls'); await a.see('.glass.floor'); await lit('dark', null); await shot('p1-nobody'); });
  await step('somebody stands at a quarter of the floor: light there on both screens', async () => { await a.page.mouse.click(...await floor(0.25)); await lit('light at 0.25', 0.25); await shot('p2-stands'); });
  await step('they are pulled, and the light goes along', async () => { await a.page.mouse.move(...await floor(0.25)); await a.page.mouse.down(); await a.page.mouse.move(...await floor(0.75), { steps: 6 }); await lit('light at 0.75', 0.75); await a.page.mouse.up(); await shot('p3-walks'); });
  await step('all away: dark again', async () => { await a.page.evaluate(() => [...document.querySelectorAll('.floor-tools button')].at(-1).click()); await lit('dark', null); });
  assert.deepEqual(a.errors, []); console.log(`${done} steps`);
})().catch(e => { console.error(e); process.exitCode = 1; }).finally(async () => { await killAll(); fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); process.exit(process.exitCode ?? 0); });
