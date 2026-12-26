// The picture of a ThreeJS node (Space 2D or 3D) on the table: drawn by the page of the studio, shown by that of the table, in the real pages. Nobody sees a window.
//   node tests/interactive/code-on-table.cjs [--out=<folder for the pictures>] [--card]
// By the processor, not the graphics card (`--card`: on the card, one test at a time).
const assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { open } = require('./own-page/open.cjs'), J = JSON.stringify, wait = ms => new Promise(q => setTimeout(q, ms));
const to = process.argv.find(a => a.startsWith('--out='))?.slice(6), W = 1660, H = 930;

/** Left red, right blue, a white square that goes round; a tap says where. */
const FLAT = (left = '#ff0000') => `export default async function make({ stage }) {
  return { layer() {
    const p = stage.paper();
    return { group: p.mesh,
      update({ t, inputs, out }) { const { ctx, width: w, height: h } = p; ctx.fillStyle = '${left}'; ctx.fillRect(0, 0, w / 2, h); ctx.fillStyle = '#0000ff'; ctx.fillRect(w / 2, 0, w / 2, h);
        ctx.fillStyle = '#ffffff'; ctx.fillRect(w / 2 + 0.3 * h * Math.cos(t / 500) - 20, h / 2 + 0.3 * h * Math.sin(t / 500) - 20, 40, 40); p.changed(); out('Images', Math.round(t)); },
      finger(f, emit) { emit('Finger', [f.kind, Math.round(f.x), Math.round(f.y)].join(' ')); } };
  } };
}`;
/** A green ball in the middle that is tapped. */
const DEEP = `export default async function make({ THREE }) {
  return { layer() {
    const ball = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), new THREE.MeshBasicMaterial({ color: '#00ff00' })), group = new THREE.Group(); ball.userData.touch = true; group.add(ball);
    return { group, update({ t }) { ball.rotation.y = t / 1000; }, tap(hit, emit) { emit('Finger', 'tap'); } };
  } };
}`;
const PINS = J({ inputs: [], outputs: [{ name: 'Images', kind: 'number', value: 0 }], events: ['Finger'] });
const n = (use, set, values, more) => ({ use: use === 'out' || use.includes(':') ? use : `artlux/${use}@1`, at: [0, 0], ...(set && { set }), ...(values && { in: Object.fromEntries(Object.entries(values).map(([k, value]) => [k, { value }])) }), ...more });
const code = (Code, Space = '2D', Width = 960, Height = 540) => n('three', { Code, Space, Pins: PINS, Width, Height });
const w = list => list.split(';').map(x => x.split('>').map(p => { const [a, ...b] = p.trim().split('.'); return [a, b.join('.')]; })).map(([from, to]) => ({ from, to }));
/** With a puck in the middle that has a button. */
const project = (nodes, wires) => ({ format: 1, name: 'Test', root: { nodes: Object.fromEntries(Object.entries({ ...nodes, puck: n('puck:menu'), table: n('table', { Output: 'table' }, undefined, { name: 'Table' }) }).map(([k, x], i) => [k, { ...x, at: [0, i * 100] }])), wires: w(`${wires};puck.Puck UI>table.Puck UI`) }, blocks: {},
  pucks: { menu: { format: 1, id: 'menu', name: 'PuckUI', inputs: [], outputs: [{ name: 'Puck UI', kind: 'picture' }], graph: { nodes: { go: n('button', { 'On Page': 'Menu' }, undefined, { name: 'Start' }), page: n('puck-page', undefined, { Page: 'Menu' }), out: n('out') }, wires: w('page.Puck UI>out.Puck UI') } } },
  channels: {}, room: { format: 1, outputs: { table: { kind: 'table', name: 'Table', widthMm: W, heightMm: H } } } });
const R2 = (set = {}) => n('renderer-2d', { Size: 'Own', Width: 960, Height: 540, ...set });

(async () => {
  const { decode } = await import('./own-page/png.mjs'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ix-code-table-')), servers = []; let own = null, bad = 0; if (to) fs.mkdirSync(to, { recursive: true });
  try {
    own = await open(dir, servers); const { p, errors } = own;
    const run = (f, ...a) => p.evaluate(`(${f})(window.app, ...${J(a)})`), until = async (what, f, ms = 25000) => { const t = Date.now(); for (;;) { const v = await run(f); if (v) return v; if (Date.now() - t > ms) throw new Error(`${what}: not after ${ms / 1000} s. ${J(await run(a => ({ problems: a.problems, waiting: a.waiting, faults: a.faults.slice(0, 3), dead: a.dead })))}`); await wait(50); } };
    /** The table as it is seen: `at(x, y)` in mm gives [r, g, b]. */
    const see = async name => { const b = await p.screenshot(); if (to && name) fs.writeFileSync(path.join(to, `${name}.png`), b); const i = decode(Buffer.from(b)); return (x, y) => { const k = (Math.round(y / H * i.height) * i.width + Math.round(x / W * i.width)) * 4; return [...i.data.subarray(k, k + 3)]; }; };
    const near = (got, want, by = 12) => assert.ok(got.every((v, i) => Math.abs(v - want[i]) <= by), `${got} is not ${want}`), start = async q => { errors.length = 0; await run((a, q) => a.open(q, true, []), q); await until('it is drawn', a => a.ready); await wait(300); };
    const good = async () => { const r = await run(a => ({ all: [...a.problems.flat(), ...a.faults], dead: a.dead })); assert.deepEqual([...r.all, ...errors], []); assert.equal(r.dead, 0); };
    const press = async (id, x, y, hold = 120) => { await run((a, id, x, y) => { a.heard.length = a.taken.length = 0; a.finger = { id, x, y }; }, id, x, y); await wait(hold); await run(a => { a.finger = null; }); await wait(400); return run(a => ({ taken: a.taken, press: a.heard.filter(h => h.kind === 'press') })); };
    const RED = [255, 0, 0], BLUE = [0, 0, 255], GREEN = [0, 255, 0], BLACK = [0, 0, 0];
    const test = async (name, f) => { try { const more = await f(); console.log(`ok   ${name}${more ? `: ${more}` : ''}`); } catch (e) { bad++; console.log(`BAD  ${name}\n     ${e.message.split('\n').slice(0, 10).join('\n     ')}\n     ${errors.slice(0, 3).join('\n     ')}`); } };

    await test('2D, straight into Background: colours, place, movement', async () => {
      await start(project({ a: code(FLAT()) }, 'a.Picture>table.Background')); const at = await see('straight-2d'); near(at(200, 200), RED); near(at(1500, 800), BLUE);
      const one = await run(a => a.images); await wait(1000); await good(); return `${await run(a => a.images) - one} images of the table in a second, by the processor`;
    });
    await test('a finger on it, in the pixels of its picture', async () => {
      const r = await press(7, W * 0.25, H * 0.75), said = r.press.map(h => h.data); assert.deepEqual(r.taken.map(t => [t.on, t.node]), [['scene', 'a']]); assert.equal(said.at(0), 'down 240 405'); assert.equal(said.at(-1), 'up 240 405'); return said.length + ' words';
    });
    await test('the button of the puck above it still belongs to the puck', async () => { const b = await button(own, run), r = await press(8, b.x, b.y); assert.deepEqual(r.press.map(h => [h.node, h.pin]), [['go', 'Pressed']]); assert.equal(r.taken[0].on, 'page'); });
    await test('3D, straight: a ball that is tapped', async () => {
      await start(project({ a: code(DEEP, '3D') }, 'a.Picture>table.Background')); near((await see('straight-3d'))(W / 2 + 150, H / 2 - 60), GREEN);
      const r = await press(9, W / 2 + 150, H / 2 - 60); assert.deepEqual(r.press.map(h => h.data), ['tap']); assert.deepEqual((await press(10, 60, 60)).press, []); await good();
    });
    const BOX = { m: [0.5, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0.5, 0, -400, 0, 0, 1], kind: 'transform' };
    await test('through DrawPicture, Mask, Renderer 2D, Blur and Blend, two of them at once', async () => {
      await start(project({ a: code(FLAT()), b: code(DEEP, '3D'), da: n('draw-picture', undefined, { At: { x: -444, y: 0 }, Height: 500 }), disc: n('circle', undefined, { Radius: 200, At: { x: -444, y: 0 } }), mask: n('mask-2d'), r: R2(), db: n('draw-picture', undefined, { At: { x: 444, y: 0 }, Height: 500 }), r2: R2(), blur: n('blur-fx', undefined, { Strength: 0 }), mix: n('blend-fx', undefined, { Fader: 1, Mode: 'Add' }) },
        'a.Picture>da.Picture;da.Layer>mask.Layers;disc.Layer>mask.Mask;mask.Layer>r.Layers;b.Picture>db.Picture;db.Layer>r2.Layers;r2.Picture>blur.Picture;r.Picture>mix.Picture;blur.Picture>mix.Picture 2;mix.Picture>table.Background'));
      const at = await see('through'); const x = u => W / 2 + u / 1000 * H; near(at(x(-444 - 100), H / 2 - 60), RED); near(at(x(-444 + 100), H / 2 - 60), BLUE); near(at(x(-444 - 190), H / 2 - 190), BLACK); near(at(x(444 + 50), H / 2 - 40), GREEN, 30);
      const a = await press(11, x(-444 - 100), H / 2); assert.match(a.press[0].data, /^down 37[0-4] 270$/); const b = await press(12, x(444 + 50), H / 2 - 40); assert.ok(b.press.some(h => h.node === 'b' && h.data === 'tap'), J(b)); await good();
    });
    await test('on a Quad in a Renderer 3D, and as the picture of a code in the space Table', async () => {
      const LIES = `export default async function make({ THREE }) { return { layer() { const m = new THREE.MeshBasicMaterial(), q = new THREE.Mesh(new THREE.PlaneGeometry(300, 200), m); q.rotation.x = -Math.PI / 2; q.position.set(300, 1, 250); const group = new THREE.Group(); group.add(q); return { group, update({ inputs }) { if (m.map !== inputs.Film) { m.map = inputs.Film; m.needsUpdate = true; } } }; } }; }`;
      await start(project({ a: code(FLAT()), q: n('quad', undefined, { Size: 700 }), cam: n('camera'), r: n('renderer-3d', { Size: 'Own', Width: 960, Height: 540 }), lies: n('three', { Code: LIES, Space: 'Table', Pins: J({ inputs: [{ name: 'Film', kind: 'picture', value: null }], outputs: [], events: [] }) }) }, 'a.Picture>q.Picture;q.Entity>r.Scene;cam.Camera>r.Camera;r.Picture>table.Background;a.Picture>lies.Film;lies.Entity>table.3D Scene'));
      const at = await see('on-things'); near(at(220, 250), RED, 40); near(at(380, 250), BLUE, 40); await good();
    });
    await test('a code with an error: said on its node, and the table goes on; repaired, it is there', async () => {
      const q = project({ a: code('export default async function make() { return { layer() { throw new Error("no luck"); } } }'), b: code(FLAT()), da: n('draw-picture', undefined, { At: { x: -444, y: 0 } }), db: n('draw-picture', undefined, { At: { x: 444, y: 0 } }), r: R2() }, 'a.Picture>da.Picture;b.Picture>db.Picture;da.Layer>r.Layers;db.Layer>r.Layers;r.Picture>table.Background');
      await start(q); const x = u => W / 2 + u / 1000 * H, before = await see('error'); near(before(x(444 - 100), H / 2 - 60), RED); near(before(x(-444), H / 2 - 60), BLACK); const said = await run(a => a.problems); assert.match(said[0].join(), /no luck/); assert.deepEqual(said[1], []);
      q.root.nodes.a = code(FLAT('#ffff00')); await run((a, q) => a.edit(q), q); await until('it is repaired', a => !a.problems.flat().length); await wait(600); near((await see())(x(-444 - 100), H / 2 - 60), [255, 255, 0]);
    });
    await test('another text 36 times, then it goes: nothing stays on the card', async () => {
      const q = project({ a: code(FLAT()) }, 'a.Picture>table.Background'); await start(q); await wait(1200); const one = await run(a => a.measure.textures);
      const change = async (from, to) => { for (let k = from; k < to; k++) { q.root.nodes.a = code(`${FLAT(k % 2 ? '#00ffff' : '#ff0000')}\n// ${k}`, '2D', 960 + k % 3 * 16, 540); await run((a, q) => a.edit(q), q); await wait(120); } await wait(2500); return run(a => a.measure.textures); };
      // The three sizes stay in the pool for a while, so the first round may add some.
      const some = await change(0, 12), many = await change(12, 36); near((await see())(200, 200), [0, 255, 255]); assert.ok(many <= some, `${some}, then ${many} textures`); await good();
      q.root.wires.shift(); await run((a, q) => a.edit(q), q); await wait(17000); const gone = await run(a => a.measure.textures); near((await see())(200, 200), BLACK); assert.ok(gone < one, `${one}, then ${gone}`); return `${one} textures, ${some} after 12 changes, ${many} after 36, ${gone} when it is gone`;
    });
    await test('a slow code, and one that never ends: the table and its puck go on', async () => {
      const q = project({ a: code(FLAT().replace('update({', 'update({ dt, ').replace('p.changed();', 'p.changed(); const e = performance.now() + 300; while (performance.now() < e);')) }, 'a.Picture>table.Background'); await start(q); const b = await button(own, run);
      let one = await run(a => a.images); await wait(1500); const slow = await run(a => a.images) - one; assert.ok((await press(13, b.x, b.y)).press.some(h => h.node === 'go')); near((await see('slow'))(200, 200), RED);
      q.root.nodes.a = code(FLAT().replace('p.changed();', 'p.changed(); if (t - since > 0) for (;;);').replace('update({ t,', 'update({ t, since,')); await run((a, q) => a.edit(q), q); await wait(2000); one = await run(a => a.images); await wait(1500); const never = await run(a => a.images) - one; assert.ok((await press(14, b.x, b.y)).press.some(h => h.node === 'go')); near((await see('never-ends'))(200, 200), RED);
      assert.ok(slow > 30 && never > 30, `${slow}, ${never}`); return `${slow} and ${never} images of the table in 1.5 s`;
    });
  } finally { await own?.browser.close().catch(() => {}); for (const s of servers) s.close(); fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); }
  console.log(bad ? `${bad} BAD` : 'all good'); process.exitCode = bad ? 1 : 0;
})().catch(e => { console.error(e); process.exit(1); });
/** Where the button of the puck stands, in mm. */
async function button(own) { const f = own.p.frames().find(f => f.url().startsWith('http://127.0.0.3')); return f.evaluate(([W, H]) => { const b = document.querySelector('[data-node=go]').getBoundingClientRect(); return { x: (b.left + b.width / 2) / innerWidth * W, y: (b.top + b.height / 2) / innerHeight * H }; }, [W, H]); }
