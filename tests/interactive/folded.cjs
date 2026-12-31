// Floor and wall as one picture, in the real app, hidden: a made tracking program on 127.0.0.1 sends the third surface, SOL_MUR. The page *Sensor* folds one picture over two
// screens of 1920 x 1080, and a person who walks from the floor up over the edge is lit on the floor screen, then on both, then on the wall screen: no jump, and the same number.
// node tests/interactive/folded.cjs [--no-build]. IX_SHOTS=<folder> keeps pictures.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), dgram = require('node:dgram'), assert = require('node:assert/strict'), { pathToFileURL } = require('node:url');
const { build, launch, killAll, until, wait, root } = require('./app-driver.cjs');
const tmp = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'ix-folded-'))), dir = path.join(tmp, 'Corner'); let a = null, done = 0, ticking = null;
const shot = async name => { if (process.env.IX_SHOTS) await a.shot(path.join(process.env.IX_SHOTS, `${name}.png`)); };
async function step(name, f) { try { await f(); } catch (e) { e.message = `${name}: ${e.message}`; if (a) { await Promise.race([shot('FAILED').catch(() => {}), wait(2000)]); console.error(a.errors, a.log()); } throw e; } done++; console.log(`ok  ${name}`); }
const pictures = async (name, sel) => { if (!process.env.IX_SHOTS) return;
  for (const [width, height] of [[1440, 900], [1280, 720]]) { await a.page.setViewport({ width, height }); await wait(800); if (sel) await a.page.evaluate(s => document.querySelector(s)?.scrollIntoView({ block: 'center' }), sel); await wait(200); await shot(`${name}-${width}x${height}`); }
  await a.page.setViewport(null); await wait(500); };
/** The light on a screen: how many points are lit, their middle from 0 to 1, and how wide they reach, in pixels of the 1920. */
const light = o => a.page.evaluate(o => { const c = document.querySelector(`[data-output="${o}"] canvas.preview`); if (!c?.width) return null; const g = new OffscreenCanvas(c.width, c.height).getContext('2d'); g.drawImage(c, 0, 0); const d = g.getImageData(0, 0, c.width, c.height).data; let n = 0, x = 0, y = 0, lo = 1e9, hi = -1; for (let i = 0; i < d.length; i += 4) if (d[i] > 120) { const px = i / 4 % c.width; n++; x += px; y += Math.floor(i / 4 / c.width); lo = Math.min(lo, px); hi = Math.max(hi, px); } return n ? { n, x: x / n / c.width, y: y / n / c.height, wide: (hi - lo + 1) / c.width * 1920 } : null; }, o);
const at = (p, q) => q === null ? !p : !!p && Math.abs(p.x - q[0]) < 0.03 && Math.abs(p.y - q[1]) < 0.05;
const lit = (what, floor, wall) => until(what, async () => at(await light('left'), floor) && at(await light('right'), wall), 15000).catch(async e => { throw new Error(`${e.message}: floor ${JSON.stringify(await light('left'))}, wall ${JSON.stringify(await light('right'))}`); });

// ── the tracking program ──
const text = s => { const b = Buffer.alloc((Math.floor(s.length / 4) + 1) * 4); b.write(s); return b; };
const msg = (address, v, t = 'f') => { const n = Buffer.alloc(4); if (t === 'f') n.writeFloatBE(v); else n.writeInt32BE(v); return Buffer.concat([text(address), text(`,${t}`), n]); };
/** One surface, with a person of two dots or nobody. */
const surface = (s, w, h, spot) => [msg(`/${s}/specs/Scalex`, w), msg(`/${s}/specs/Scaley`, h), ...[-0.1, 0.1].flatMap((dx, k) => [msg(`/${s}/blobs/blob${k}/id`, spot ? k + 1 : 0, 'i'), ...spot ? [msg(`/${s}/blobs/blob${k}/tx`, spot[0] + dx), msg(`/${s}/blobs/blob${k}/ty`, spot[1])] : []])];
const sock = dgram.createSocket('udp4');
const freePort = () => new Promise(res => { const s = dgram.createSocket('udp4'); s.bind(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => res(port)); }); });
/** The floor and the wall of the room, each this large: one plane of twice the height. */
const W = 5.825, H = 3.125;
let port = 0, folds = false, stands = null;
const tick = () => { for (const b of folds ? surface('SOL_MUR', W, 2 * H, stands) : [...surface('MUR', W, H, null), ...surface('SOL', W, H, stands)]) sock.send(b, port, '127.0.0.1'); };

(async () => {
  if (!process.argv.includes('--no-build')) build();
  port = await freePort(); process.env.ARTLUX_IX_SENSOR = String(port);
  const { saveProject, openProject } = await import(pathToFileURL(path.join(root, 'packages/ix-project/src/index.ts'))), screen = name => ({ kind: 'screen', name, width: 1920, height: 1080 }), wire = (x, y) => ({ from: x.split('.'), to: y.split('.') });
  const nodes = { who: { use: 'artlux/people@1', set: { Where: 'Floor and wall' }, at: [0, 0] }, spots: { use: 'artlux/circle@1', at: [300, 0], in: { Radius: { value: 90 } } }, sheet: { use: 'artlux/renderer-2d@1', set: { Size: 'As the screen' }, at: [600, 0] },
    floor: { use: 'artlux/screen@1', at: [900, 0], set: { Output: 'left' } }, wall: { use: 'artlux/screen@1', at: [900, 200], set: { Output: 'right' } },
    // A place on the wall half, a quarter of the picture above the edge.
    zone: { use: 'artlux/trigger-zone@1', name: 'Window', set: { Where: 'Floor and wall' }, at: [0, 400], in: { At: { value: { x: 178, y: -250 } }, Width: { value: 260 }, Height: { value: 260 } } } };
  const wires = [wire('who.Points', 'spots.At'), wire('spots.Layer', 'sheet.Layers'), wire('sheet.Picture', 'floor.Picture'), wire('sheet.Picture', 'wall.Picture')];
  // Who came and who went, as two bars on a third screen: the person keeps their number as long as neither grows again.
  for (const [k, pin, y] of [['came', 'Entered', -200], ['went', 'Left', 200]]) {
    Object.assign(nodes, { [k]: { use: 'artlux/counter@1', at: [300, 700 + y], in: { Max: { value: 1000 } } }, [`${k}Wide`]: { use: 'artlux/multiply@1', at: [600, 700 + y], in: { B: { value: 100 } } }, [`${k}Bar`]: { use: 'artlux/rectangle@1', at: [900, 700 + y], in: { At: { value: { x: 0, y } }, Height: { value: 100 } } } });
    wires.push(wire(`who.${pin}`, `${k}.Up`), wire(`${k}.Value`, `${k}Wide.A`), wire(`${k}Wide.Result`, `${k}Bar.Width`), wire(`${k}Bar.Layer`, 'tally.Layers'));
  }
  Object.assign(nodes, { tally: { use: 'artlux/renderer-2d@1', at: [1200, 700] }, out: { use: 'artlux/screen@1', at: [1500, 700], set: { Output: 'count' } } }); wires.push(wire('tally.Picture', 'out.Picture'));
  const files = saveProject({ format: 1, name: 'Corner', blocks: {}, pucks: {}, channels: {}, room: { format: 1, outputs: { left: screen('Left'), right: screen('Right'), count: screen('Tally') } }, root: { nodes, wires } });
  for (const [f, t] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), t); }
  a = await launch(path.join(tmp, 'profile'), [dir]); await a.titled(/Corner - /); await a.lean(); await a.button('Outputs'); await a.page.click('.to-dock'); await a.see('[data-output="right"] canvas.preview');
  const read = () => { const r = openProject(Object.fromEntries(fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter(e => e.isFile() && !e.name.endsWith('.tmp') && !e.name.startsWith('.')).map(e => { const f = path.join(e.parentPath, e.name); return [path.relative(dir, f).replace(/\\/g, '/'), fs.readFileSync(f, 'utf8')]; }))); assert.ok(r.ok, r.reason); return r.project; };
  const saved = async (what, f) => { await a.menu('save'); await until(what, async () => f(read()), 15000); };
  const view = () => a.page.evaluate(() => { const e = document.querySelector('.sensor-page .sx-view'); e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(), [s, x, y] = e.dataset.view.split(' ').map(Number); return { s, x: r.left + x, y: r.top + y, people: Number(e.dataset.people), zones: JSON.parse(e.dataset.zones) }; });
  const areas = p => Object.values(p.room.areas ?? {});
  const panel = () => a.text('.sensor-page .sx-areas');
  ticking = setInterval(tick, 40);

  const said = () => a.page.evaluate(() => /Your tracking program does not send SOL_MUR\. Take two pictures\./.test(document.querySelector('.toast')?.textContent ?? ''));
  let asked = 0;
  const told = () => until(`the sentence ${++asked}`, said, 15000).catch(async e => { throw new Error(`${e.message}: ${await panel()} | ${await a.text('.toast')}`); });
  /** A button of this page, once it stands still: a line that arrives above it moves it, and a click beside it is lost. */
  const press = async label => { let was = ''; await until(`"${label}" stands still`, async () => { const is = await a.page.evaluate(t => { const b = [...document.querySelectorAll('.sensor-page button')].find(b => b.textContent === t); if (!b) return ''; const r = b.getBoundingClientRect(); return `${r.x} ${r.y}`; }, label), still = is !== '' && is === was; was = is; if (!still) await wait(400); return still; }); await a.button(label); };
  const folded = p => areas(p).find(x => x.name === 'Floor and wall');
  let two = null;
  await step('a tracking program without SOL_MUR is told to take two pictures, and nothing is laid', async () => {
    await a.button('Sensor');
    // Both lines of the surfaces first: each that comes moves the buttons below it, and a click beside one is lost.
    for (const s of ['SOL', 'MUR']) await a.see(`.sensor-page [data-surface="${s}"]`);
    await pictures('not-adjusted', '.sensor-page .sx-areas');
    await press('One picture, folded'); await told(); await saved('nothing laid', p => !areas(p).length && !p.room.outputs.left.pieces);
    // The other way, as before: two areas. The folded one can still be taken later.
    await press('Two pictures'); await saved('two areas', p => areas(p).length === 2); two = areas(read());
    // With areas there, the button stands under them. The first sentence is gone, so that this one is new.
    await until('the first sentence is gone', async () => !(await said()), 15000); await press('One picture, folded'); await told(); await saved('still two', p => areas(p).length === 2 && !p.room.outputs.left.pieces);
  });
  await step('one picture, folded: a third area over both screens, the wall above the floor, in one step, and the two stay as they were', async () => {
    folds = true; await until('heard', async () => /^Floor and wall \(SOL_MUR\) 5\.825 × 6\.25 m · 0 dots/.test(await a.text('[data-surface="SOL_MUR"]') ?? ''), 15000);
    // The other two surfaces go from the list a little after their last word, and the button moves up with them.
    await until('only SOL_MUR is listed', async () => !(await a.has('.sensor-page [data-surface="SOL"]')) && !(await a.has('.sensor-page [data-surface="MUR"]')), 20000);
    await press('One picture, folded');
    await saved('laid', p => areas(p).length === 3);
    const p = read(), x = folded(p);
    assert.deepEqual([x.name, x.kind, x.from, x.screens, x.place.width, x.place.height], ['Floor and wall', 'people', 'SOL_MUR', ['left', 'right'], W, 2 * H]);
    assert.deepEqual(areas(p).filter(y => y !== x), two);
    assert.deepEqual([p.room.outputs.left.picture, p.room.outputs.left.pieces[0].part, p.room.outputs.right.pieces[0].part], [{ width: 1920, height: 2160 }, [0, 0.5, 1, 0.5], [0, 0, 1, 0.5]]);
    await a.menu('undo'); await saved('one undo takes all of it', q => areas(q).length === 2 && !q.room.outputs.left.pieces && !q.room.outputs.right.pieces);
    await a.menu('redo'); await saved('and back', q => areas(q).length === 3 && !!q.room.outputs.left.pieces);
    await a.button('Floor and wall');
    await until('it says what to do', async () => /Wire the same picture into both screens.*/.test(await panel() ?? '') && /All of it is people, on the wall too: dots closer than 0\.80 m are one person\. One picture cannot be both\./.test(await panel() ?? ''), 15000);
    assert.match(await panel(), /Floor and Wall were laid for a picture of one screen, and an empty Where still listens there\. Remove them, or choose Floor and wall in Where\./);
    assert.doesNotMatch(await a.text('.sensor-page'), /Walk the marks/);
  });
  const x = 1.2, u = 0.5 + x / W;
  await step('somebody comes, walks from the floor up over the edge and on: no jump, the same number, in both screens', async () => {
    stands = [x, -H / 2]; await lit('on the floor, in the middle of its screen', [u, 0.5], null);
    const tally = () => light('count'); await until('one came', async () => Math.abs((await tally())?.wide - 100) < 20, 15000);
    const seen = [], both = async () => {
      const [f, w] = [await light('left'), await light('right')], n = (f?.n ?? 0) + (w?.n ?? 0);
      assert.ok(n, `dark at ${stands[1]}`);
      // The place in the whole folded picture, from 0 at the top of the wall: the middle of all that is lit on the two.
      seen.push({ x: ((f?.n ?? 0) * (f?.x ?? 0) + (w?.n ?? 0) * (w?.x ?? 0)) / n, y: ((f?.n ?? 0) * (0.5 + (f?.y ?? 0) / 2) + (w?.n ?? 0) * ((w?.y ?? 0) / 2)) / n, both: !!f && !!w, n });
    };
    for (let y = -H / 2; y <= H / 2 + 1e-9; y += 0.04) { stands = [x, y]; await wait(40); await both(); if (Math.abs(y) < 0.02) { await wait(600); await both(); await shot('over-the-edge'); } }
    stands = [x, H / 2]; await lit('on the wall, in the middle of its screen', null, [u, 0.5]);
    assert.ok(seen.some(s => s.both), 'never on both screens');
    const steps = seen.slice(1).map((s, i) => seen[i].y - s.y);
    assert.ok(Math.max(...steps) < 0.07 && Math.min(...steps) > -0.02, `a jump: ${seen.map(s => s.y.toFixed(3))}`);
    assert.ok(seen.every(s => Math.abs(s.x - u) < 0.02), `sideways: ${seen.map(s => s.x.toFixed(3))}`);
    // As much light at the edge as away from it: nothing is lost or doubled there.
    assert.ok(Math.max(...seen.map(s => s.n)) / Math.min(...seen.map(s => s.n)) < 1.15, `light: ${seen.map(s => s.n)}`);
    assert.ok(Math.abs((await tally()).wide - 100) < 20 && (await tally()).y < 0.5, 'one came and nobody went');
  });
  await step('the live view draws the fold and the zone on the wall half, which fills, and is pulled there', async () => {
    // The middle of the zone, in metres: 1000 units of the picture are both halves.
    stands = [178 / 1000 * 2 * H, 250 / 1000 * 2 * H];
    await until('inside', async () => { const v = await view(); return v.zones[0]?.[5] === 1 && v.people === 1; }, 15000);
    assert.deepEqual((await view()).zones.map(z => z.slice(0, 5)), [['Window', 178, -250, 260, 260]]);
    await pictures('folded-page', '.sensor-page .sx-view');
    await a.page.evaluate(() => document.querySelector('.sensor-page .sx-areas').scrollIntoView({ block: 'start' })); await pictures('folded-panel', '.sensor-page .sx-areas [data-fold]');
    await wait(300); const v = await view(), k = v.s * 2 * H / 1000, from = [v.x + 178 * k, v.y - 250 * k];
    await a.page.mouse.move(...from); await a.page.mouse.down(); await a.page.mouse.move(from[0], from[1] + 100 * k, { steps: 5 }); await a.page.mouse.move(from[0], from[1] + 500 * k, { steps: 8 }); await a.page.mouse.up();
    // Pulled down over the edge: it now lies on the floor half.
    await saved('moved', p => { const q = p.root.nodes.zone.in.At.value; return Math.abs(q.y - 250) < 8 && Math.abs(q.x - 178) < 8; });
    await a.menu('undo'); await saved('one undo', p => p.root.nodes.zone.in.At.value.y === -250);
  });
  await step('hands in place of people: each dot is one, also on the floor half', async () => {
    stands = [x, -H / 2];
    const pick = v => a.page.evaluate(v => { const s = document.querySelector('.sensor-page select[aria-label="It sees"]'); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(s, v); s.dispatchEvent(new Event('change', { bubbles: true })); }, v);
    await pick('touch'); await saved('hands', p => folded(p).kind === 'touch');
    await until('two hands', async () => /2 dots → 2 hands$/.test(await a.text('[data-surface="SOL_MUR"]') ?? '') && /each dot is one hand/.test(await panel() ?? ''), 15000);
    await pick('people'); await saved('people', p => folded(p).kind === 'people');
    await until('one person', async () => /2 dots → 1 person/.test(await a.text('[data-surface="SOL_MUR"]') ?? ''), 15000);
  });
  await step('the third surface stops: dark, the page says why, and nothing breaks; it comes again', async () => {
    folds = false; await lit('dark', null, null); await until('the sentence', async () => /Your tracking program does not send SOL_MUR/.test(await panel() ?? ''), 15000);
    folds = true; await lit('again', [u, 0.5], null);
  });
  assert.deepEqual(a.errors, []); console.log(`${done} steps`);
})().catch(e => { console.error(e); process.exitCode = 1; }).finally(async () => { clearInterval(ticking); sock.close(); await killAll(); fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); process.exit(process.exitCode ?? 0); });
