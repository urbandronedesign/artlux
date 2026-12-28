// A Timeline with a film, an image and a live feed, in the real app, hidden: node tests/interactive/timeline.cjs [--no-build]. IX_SHOTS=<folder> keeps pictures.
// NDI is a fake (fake-ndi.cjs): the real one announces itself on the network. IX_SPOUT_SEND=<send.exe of native/spout-preview> adds a real Spout sender with a name of its own.
process.env.ARTLUX_IX_FAKE_NDI = require('node:path').join(__dirname, 'fake-ndi.cjs');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), assert = require('node:assert/strict'), { pathToFileURL } = require('node:url'), { spawn } = require('node:child_process');
const { build, launch, killAll, until, wait, root } = require('./app-driver.cjs');
const began = Date.now(), tmp = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'ix-line-'))), at = (...p) => path.join(tmp, ...p), profile = at('profile'), dir = at('Pièce'), SPOUT = `ix-walk-${process.pid}`;
let a = null, done = 0, sender = null;
const shot = async name => { if (process.env.IX_SHOTS) await a.shot(path.join(process.env.IX_SHOTS, `${name}.png`)); };
async function step(name, f) { const t = Date.now(); try { await f(); } catch (e) { e.message = `${name}: ${e.message}`; if (a) { await Promise.race([shot('FAILED').catch(() => {}), wait(2000)]); console.error(a.errors, a.log()); } throw e; } done++; console.log(`ok  ${name} (${((Date.now() - t) / 1000).toFixed(1)} s)`); }

/** In the preview of an output, from 0 to 1. */
const pixel = (output, x, y) => a.page.evaluate((o, x, y) => { const c = document.querySelector(`[data-output="${o}"] canvas.preview`); if (!c?.width) return null; const e = new OffscreenCanvas(c.width, c.height), g = e.getContext('2d'); g.drawImage(c, 0, 0); return [...g.getImageData(Math.floor(x * (c.width - 1)), Math.floor(y * (c.height - 1)), 1, 1).data].slice(0, 3); }, output, x, y);
const says = output => a.page.evaluate(o => { const e = document.querySelector(`[data-output="${o}"] .preview-says`); return e && !e.hidden ? e.textContent : ''; }, output);
const like = (c, d, off = 12) => !!c && c.every((v, i) => Math.abs(v - d[i]) <= off);
const BLUE = [0, 0, 255], YELLOW = [255, 255, 0], RED = [255, 0, 0], GREEN = [0, 255, 0];

(async () => {
  if (!process.argv.includes('--no-build')) build();
  const { saveProject } = await import(pathToFileURL(path.join(root, 'packages/ix-project/src/index.ts')));
  const clip = (id, input, start, length, more) => ({ id, in: input, start, length, ...more });
  const tracks = { inputs: ['Sea', 'Card', 'Camera'], tracks: [
    { id: 'front', name: 'Front', kind: 'pictures', clips: [clip('c1', 'Card', 5000, 2000)] },
    { id: 'back', name: 'Back', kind: 'pictures', clips: [clip('b1', 'Sea', 0, 3000), clip('b2', 'Camera', 3000, 5000)] }] };
  fs.mkdirSync(path.join(dir, 'assets'), { recursive: true });
  fs.copyFileSync(path.join(__dirname, 'data/grey.mp4'), path.join(dir, 'assets/grey.mp4')); fs.copyFileSync(path.join(root, 'packages/ix-help/assets/hills.jpg'), path.join(dir, 'assets/hills.jpg'));
  const wire = (f, fp, t, tp) => ({ from: [f, fp], to: [t, tp] }), node = (use, x, y, set) => ({ use: `artlux/${use}@1`, at: [x, y], ...(set && { set }) });
  const files = saveProject({ format: 1, name: 'Pièce', blocks: {}, pucks: {}, channels: {}, room: { format: 1, outputs: { wall: { kind: 'screen', name: 'Wall', width: 1920, height: 1080 }, side: { kind: 'screen', name: 'Side', width: 1920, height: 1080 }, lamps: { kind: 'strip', name: 'Lamps', count: 60, host: '127.0.0.1', universe: 0, channel: 1, order: 'rgb', protocol: 'artnet' }, told: { kind: 'strip', name: 'Told', count: 10, host: '127.0.0.1', universe: 1, channel: 1, order: 'rgb', protocol: 'artnet' } } },
    root: { nodes: { film: node('video-file', 0, 0, { File: 'assets/grey.mp4' }), card: node('image-file', 0, 160, { File: 'assets/hills.jpg' }), cam: node('ndi-receiver', 0, 320, { Source: 'TEST (camera)' }), spout: node('spout-receiver', 0, 480, { Source: SPOUT }),
      line: node('timeline', 300, 0, { Length: 8000, Loop: true, Tracks: JSON.stringify(tracks) }), wall: node('screen', 600, 0, { Output: 'wall' }), side: node('screen', 600, 160, { Output: 'side' }), lamps: node('led-strip', 600, 320, { Output: 'lamps' }),
      lit: node('value-to-colour', 300, 480), told: node('led-strip', 600, 480, { Output: 'told' }) },
    wires: [wire('film', 'Film', 'line', 'Sea'), wire('card', 'Picture', 'line', 'Card'), wire('cam', 'Picture', 'line', 'Camera'), wire('line', 'Picture', 'wall', 'Picture'), wire('line', 'Picture', 'lamps', 'Picture'), wire('spout', 'Picture', 'side', 'Picture'), wire('cam', 'Running', 'lit', 'Value'), wire('lit', 'Colour', 'told', 'Colour')] } });
  for (const [f, text] of Object.entries(files)) fs.writeFileSync(path.join(dir, f), text);
  a = await launch(profile, [dir]); await a.titled(/^Pièce - /).catch(async e => { throw new Error(`${e.message}: ${await a.page.evaluate(() => document.body.innerText)}`); }); await a.see('.rail'); await a.button('Outputs'); await a.see('[data-output="wall"] canvas.preview');
  await shot('l1-start');

  await step('it plays: the film, then the live feed, with the image over it', async () => {
    await until('the film', async () => { const c = await pixel('wall', 0.5, 0.5); return c && c[0] > 15 && c[0] < 200 && Math.abs(c[0] - c[2]) < 6; });
    await until('the feed, by its two halves', async () => like(await pixel('wall', 0.1, 0.5), BLUE) && like(await pixel('wall', 0.9, 0.5), YELLOW), 12000); await shot('l2-feed');
    await until('the lamps read it', async () => { const l = await pixel('lamps', 0.1, 0), r = await pixel('lamps', 0.9, 0); return like(l, BLUE, 30) && like(r, YELLOW, 30); }, 12000);
    await until('Running of the feed is on', async () => (await pixel('told', 0.5, 0))?.[0] > 200);
  });
  await step('Spout: a sender that is not there is said, and is seen as soon as it is', async () => {
    await until('said', async () => (await says('side')) === `${SPOUT} does not send now.`, 6000); assert.deepEqual(await a.page.evaluate(() => window.ix.senders('ndi')), { names: ['TEST (camera)', 'TEST (dies)'], why: null });
    if (!process.env.IX_SPOUT_SEND) { console.log('    (no Spout sender: set IX_SPOUT_SEND)'); return; }
    sender = spawn(process.env.IX_SPOUT_SEND, [SPOUT, '1920', '1080', '100'], { windowsHide: true, stdio: 'ignore' });
    await until('its picture', async () => like(await pixel('side', 0.2, 0.5), RED) && like(await pixel('side', 0.8, 0.5), GREEN)); assert.equal(await says('side'), ''); assert.ok((await a.page.evaluate(() => window.ix.senders('spout'))).names.includes(SPOUT));
    sender.kill(); await until('gone again', async () => (await says('side')) === `${SPOUT} does not send now.`, 6000);
  });
  const clock = async () => { const m = /^(\d+):([\d.]+)$/.exec((await a.text('.tl .clock')) ?? ''); return m ? (Number(m[1]) * 60 + Number(m[2])) * 1000 : null; };
  /** Presses on the ruler and drags the head to `ms`, in `steps`. */
  const wind = async (ms, steps = 6) => {
    const [x0, y, scale] = await a.page.evaluate(() => { const r = document.querySelector('.tl-ruler').getBoundingClientRect(), c = document.querySelector('.clip[data-i="b1"]').getBoundingClientRect(); return [c.x, r.y + r.height / 2, c.width / 3000]; }), m = a.page.mouse;
    await m.move(x0 + 20, y); await m.down(); await m.move(x0 + ms * scale, y, { steps }); await m.up();
  };
  /** grey.mp4: each image is a little brighter than the one before (20 + 2 n in the film, which counts from 16 to 235). */
  const greyAt = ms => Math.round(((4 + 2 * Math.floor(ms / 40 + 1e-6)) * 255) / 219);
  await step('the editor: small pictures of the film, the feed in its clip, the time of the piece', async () => {
    await a.lean(); await a.button('Timeline'); await a.see('.tl .clip[data-i="b1"]'); await until('it plays', async () => (await a.page.evaluate(() => document.querySelector('.tl .play').getAttribute('aria-label'))) === 'Stop');
    const strip = id => a.page.evaluate(i => { const c = document.querySelector(`.clip[data-i="${i}"] canvas.thumbs`); if (!c || !c.width) return null; const g = new OffscreenCanvas(c.width, c.height).getContext('2d'); g.drawImage(c, 0, 0); return [0.02, 0.5, 0.98].map(x => [...g.getImageData(Math.floor(x * (c.width - 1)), c.height >> 1, 1, 1).data]); }, id);
    await until('the film gets brighter along its clip', async () => { const s = await strip('b1'); return s && s.every(c => c[3] === 255) && s[0][0] + 20 < s[1][0] && s[1][0] + 20 < s[2][0]; });
    await until('the card', async () => (await strip('c1'))?.[0][3] === 255); await until('the feed', async () => { const s = await strip('b2'); return s && like(s[0].slice(0, 3), BLUE) && like(s[2].slice(0, 3), YELLOW); });
    await shot('l3-editor');
  });
  await step('wound by hand: it stands, and the screen shows exactly that image', async () => {
    await a.page.click('.tl .play'); await until('it stands', async () => (await a.page.evaluate(() => document.querySelector('.tl .play').getAttribute('aria-label'))) === 'Play');
    await a.page.click('.to-dock'); await a.button('Outputs'); await a.see('[data-output="wall"] canvas.preview'); await shot('l4-docked'); // The editor sees by three images in one place that it stands.
    await wait(200);
    for (const ms of [2400, 700, 1500, 40]) {
      await wind(ms); await a.page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))); const now = await clock(); assert.ok(Math.abs(now - ms) < 60, `${now} for ${ms}`);
      const t = performance.now(); let c = null; await until(`image of ${now} ms`, async () => { c = await pixel('wall', 0.5, 0.5); return c && Math.abs(c[0] - greyAt(now)) <= 1; }, 4000).catch(e => { throw new Error(`${e.message}: ${c}, not ${greyAt(now)}`); });
      console.log(`    ${now} ms: ${c[0]} for ${greyAt(now)}, after ${Math.round(performance.now() - t)} ms`); await wait(300); assert.ok(Math.abs((await pixel('wall', 0.5, 0.5))[0] - greyAt(now)) <= 1);
    }
    await wait(300); assert.equal(await a.page.evaluate(() => document.querySelector('.tl .play').getAttribute('aria-label')), 'Play');
    await wind(6000); await until('the card over the feed', async () => { const c = await pixel('wall', 0.5, 0.5); return c && !like(c, BLUE) && !like(c, YELLOW); }); await shot('l5-card');
    await wind(4000); await until('the feed alone', async () => like(await pixel('wall', 0.1, 0.5), BLUE));
  });
  await step('a file of this PC is dropped on a track: it is copied into the project, and a clip shows it', async () => {
    const from = at('Vagues d’été.jpg'); fs.copyFileSync(path.join(root, 'packages/ix-help/assets/hills.jpg'), from); fs.appendFileSync(from, 'other');
    const count = () => a.page.evaluate(() => document.querySelectorAll('.tl .clip').length), before = await count(), [x, y] = await a.page.evaluate(() => { const r = document.querySelector('.lane[data-t="front"]').getBoundingClientRect(); return [r.x + 40, r.y + r.height / 2]; }), cdp = await a.page.createCDPSession(), data = { items: [], files: [from], dragOperationsMask: 1 };
    for (const type of ['dragEnter', 'dragOver', 'drop']) await cdp.send('Input.dispatchDragEvent', { type, x, y, data });
    await until('its clip', async () => await count() === before + 1); assert.ok(fs.readdirSync(path.join(dir, 'assets')).some(f => /^Vagues/.test(f))); await shot('l6-dropped');
    await a.menu('undo'); await until('undone', async () => await count() === before);
  });
  await step('a change, saved and opened again: as it was, and the editor stands where it stood', async () => {
    const at = () => a.page.evaluate(() => { const l = document.querySelector('.clip[data-i="c1"]').getBoundingClientRect(), b = document.querySelector('.clip[data-i="b1"]').getBoundingClientRect(); return Math.round((l.x - b.x) / b.width * 3000); }), before = await at();
    await a.drag('.clip[data-i="c1"] .cap', -60, 0); const after = await at(); assert.ok(after < before - 100, `${before} ${after}`); const high = await a.page.evaluate(() => Math.round(document.querySelector('.tl').getBoundingClientRect().height));
    await a.button('Save'); await until('Saved', async () => (await a.text('.saved')) === 'Saved'); await wait(700);
    await a.close(); await a.end(); assert.deepEqual(a.errors, []);
    a = await launch(profile, [dir]); await a.titled(/^Pièce - /); await a.see('.tl .clip[data-i="c1"]'); await wait(300); assert.ok(Math.abs(await at() - after) < 40, `${await at()} ${after}`); assert.equal(await a.page.evaluate(() => Math.round(document.querySelector('.tl').getBoundingClientRect().height)), high);
    await until('it plays again', async () => like(await pixel('wall', 0.1, 0.5), BLUE) && like(await pixel('wall', 0.9, 0.5), YELLOW), 12000);
  });
  await step('nobody looks: nothing is received, but for a sender whose Running is wired', async () => {
    const open = () => a.main.run('electron.app.getAppMetrics().filter(m => m.name && /live pictures/.test(m.name)).map(m => m.name).join()');
    await a.button('Canvas'); await a.page.click('.dock [title="Close"]'); await until('the Spout process ends', async () => !/spout/.test(await open()), 20000); assert.match(await open(), /ndi/);
  });
  await a.close(); await a.end(); assert.deepEqual(a.errors, []);
  console.log(`${done} steps, all true, in ${((Date.now() - began) / 1000).toFixed(1)} s`);
})().then(() => 0, e => { console.error(`NOT TRUE: ${e.stack}`); return 1; }).then(async code => { sender?.kill(); await killAll(); fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); process.exit(code); });
