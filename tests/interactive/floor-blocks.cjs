// The blocks for a floor and the patches that draw by themselves, in the real app, hidden: two screens of 1920 x 1080 and no table, somebody put on the floor of the page Controls.
//   node tests/interactive/floor-blocks.cjs [--no-build] [before lesson many buttons three shader nearest strip]. IX_SHOTS=<folder> keeps pictures.
// `before` is a project that was saved with two blocks that are gone from the Library now: it must open, play and be changed as before.
// Why here: the tests of the blocks and of the help draw nothing. What a ThreeJS, a Shader or a lamp that reads a picture does is seen only in the app.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), assert = require('node:assert/strict'), { pathToFileURL } = require('node:url');
const { build, launch, killAll, until, wait, root } = require('./app-driver.cjs');
const tmp = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'ix-floor-'))), only = process.argv.slice(2).filter(x => !x.startsWith('--'));
let a = null, done = 0;
const shot = async name => { if (process.env.IX_SHOTS) { fs.mkdirSync(process.env.IX_SHOTS, { recursive: true }); await a.shot(path.join(process.env.IX_SHOTS, `${name}.png`)); } };
const from = p => import(pathToFileURL(path.join(root, p)));
/** How many pixels of a screen are not ground: 0 when nothing is drawn but the dark. */
const bright = o => a.page.evaluate(o => { const c = document.querySelector(`[data-output="${o}"] canvas.preview`); if (!c?.width) return -1; const g = new OffscreenCanvas(c.width, c.height).getContext('2d'); g.drawImage(c, 0, 0); const d = g.getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (Math.max(d[i], d[i + 1], d[i + 2]) > 140) n++; return n; }, o);
const onBoth = what => until(what, async () => await bright('left') > 0 && await bright('right') > 0, 12000);
const press = async (fx, fy) => { const p = await a.page.evaluate((fx, fy) => { const r = document.querySelector('.glass.floor').getBoundingClientRect(); return [r.left + r.width * fx, r.top + r.height * fy]; }, fx, fy); await a.page.mouse.click(...p); };
const come = async () => { await a.button('Controls'); await a.see('.glass.floor'); for (const [x, y] of [[0.2, 0.3], [0.5, 0.6], [0.75, 0.35]]) await press(x, y); };

(async () => {
  if (!process.argv.includes('--no-build')) build();
  const { saveProject } = await from('packages/ix-project/src/index.ts'), look = await from('packages/ix-blocks/test/floor-look.ts'), { HELP, LESSONS } = await from('packages/ix-help/src/index.ts'), { openProject } = await from('packages/ix-project/src/index.ts');
  const before = () => { const dir = path.join(root, 'packages/ix-blocks/test/before-the-five'), files = {}; for (const f of fs.readdirSync(dir, { recursive: true }).map(f => String(f).replaceAll('\\', '/'))) if (f.endsWith('.json')) files[f] = fs.readFileSync(path.join(dir, f), 'utf8'); return openProject(files).project; };
  const screen = name => ({ kind: 'screen', name, width: 1920, height: 1080 });
  /** The room of the brief: the same picture on two screens, and no table. */
  const twice = p => {
    const q = structuredClone(p), wire = q.root.wires.find(w => w.to[0] === 'wall');
    delete q.root.nodes.table; q.root.wires = q.root.wires.filter(w => w.to[0] !== 'table' && w.from[0] !== 'table');
    q.room.outputs = { left: screen('Left'), right: screen('Right') }; q.root.nodes.wall.set = { Output: 'left' };
    if (wire) { q.root.nodes.wall2 = { use: 'artlux/screen@1', at: [1200, 500], set: { Output: 'right' } }; q.root.wires.push({ from: wire.from, to: ['wall2', 'Picture'] }); }
    return q;
  };
  const CASES = {
    before: [before, 'both'],
    lesson: [() => LESSONS.find(l => l.id === 'floor').project, 'preview'],
    many: [() => twice(look.room('how-many', ['Count'])), 'both'],
    buttons: [() => twice(look.room('large-buttons', ['Points', 'Ids'], { 'Button 3': 'Maybe' })), 'both'],
    three: [() => HELP['how:people-three'].project, 'preview'],
    shader: [() => HELP['how:people-shader'].project, 'preview'],
    nearest: [() => HELP['how:people-shader-nearest'].project, 'preview'],
    strip: [() => HELP['how:strip-where'].project, 'lamps'],
  };
  for (const [name, [make, kind]] of Object.entries(CASES)) {
    if (only.length && !only.includes(name)) continue;
    const dir = path.join(tmp, name);
    for (const [f, text] of Object.entries(saveProject({ ...make(), name }))) { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), text); }
    a = await launch(path.join(tmp, `profile-${name}`), [dir]);
    try {
      await a.titled(new RegExp(`${name} - `)); await a.lean(); await a.button('Outputs'); await a.page.click('.to-dock');
      await come(); await wait(1500); await shot(`app-${name}`);
      if (kind === 'both') await onBoth('a picture on both screens');
      if (kind === 'preview') await until('a picture on the screen', async () => await a.page.evaluate(() => [...document.querySelectorAll('[data-output] canvas.preview')].some(c => { const g = new OffscreenCanvas(c.width, c.height).getContext('2d'); g.drawImage(c, 0, 0); const d = g.getImageData(0, 0, c.width, c.height).data; for (let i = 0; i < d.length; i += 4) if (d[i] > 140) return true; return false; })), 12000);
      // The row of lights of each strip of the project itself: the picture of a screen beside it would be light also when a strip is dark.
      if (kind === 'lamps') for (const [id, o] of Object.entries(make().room.outputs)) if (o.kind === 'strip') await until(`light on the strip ${id}`, async () => await a.page.evaluate(id => { const c = document.querySelector(`[data-output="${id}"] canvas`); return !!c && c.getContext('2d').getImageData(0, 0, c.width, c.height).data.some((v, i) => i % 4 === 0 && v > 140); }, id), 12000);
      // It can be changed, and nothing offers it another version: it says where it came from.
      if (name === 'before') {
        await a.button('Canvas'); await a.lean(); await a.near('door'); await a.page.click('.cv .n[data-n="door"] > .h .nm'); await until('where it comes from', async () => /It is not in the Library any more/.test(await a.text('.insp .origin') ?? ''));
        assert.doesNotMatch(await a.text('.insp .origin'), /Version \d+ is there|See what changes/); await shot('app-before-details');
        await a.page.mouse.click(...await a.center('.cv .n[data-n="door"] > .h .nm'), { count: 2 }); await until('inside the block, its zone', async () => await a.has('.cv .n[data-n="zone"]'));
      }
      assert.deepEqual(a.errors, []); done++; console.log(`ok  ${name}`);
    } catch (e) { process.exitCode = 1; await Promise.race([shot(`FAILED-${name}`).catch(() => {}), wait(2000)]); console.log(`BAD ${name}: ${e.message.split('\n')[0]}`, a.errors, a.log().slice(-800)); }
    await a.close();
  }
  console.log(`${done} done`);
})().catch(e => { console.error(e); process.exitCode = 1; }).finally(async () => { await killAll(); fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); process.exit(process.exitCode ?? 0); });
