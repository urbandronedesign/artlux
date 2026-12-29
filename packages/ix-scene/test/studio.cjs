// The page that draws, in a frame from another address with its rules (CSP), played by a small app with the real graph. Nobody sees a window. `--out <folder>` keeps the pictures.
const assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { build, serve, chrome, card } = require('./browser.cjs');
const here = path.join(__dirname, '..'), wait = ms => new Promise(q => setTimeout(q, ms)), J = JSON.stringify;
const outTo = process.argv.includes('--out') ? process.argv[process.argv.indexOf('--out') + 1] : null, only = process.argv.includes('--only') ? new RegExp(process.argv[process.argv.indexOf('--only') + 1], 'i') : null;

async function studio(assets) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ix-scene-studio-')), servers = [];
  let browser = null;
  const stop = async () => { await browser?.close().catch(() => {}); for (const s of servers) s.close(); fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); };
  try {
    await Promise.all([build(path.join(dir, 'app'), 'studio.html'), build(path.join(dir, 'studio'), 'index.html', path.join(here, 'src/studio-page')), build(path.join(dir, 'table'), 'index.html', path.join(here, 'src/table-page'))]);
    const { tablePolicy } = await import('../src/table-page/link.ts');
    const { studioPolicy } = await import('../src/studio-page/link.ts');
    const app = await serve(path.join(dir, 'app'), { assets }); servers.push(app);
    let rules = ''; const page = await serve(path.join(dir, 'studio'), {}, (q, a) => { a.setHeader('content-security-policy', rules); return false; }, '127.0.0.2'); servers.push(page);
    let glass = ''; const table = await serve(path.join(dir, 'table'), {}, (q, a) => { a.setHeader('content-security-policy', glass); return false; }, '127.0.0.3'); servers.push(table);
    glass = tablePolicy(table.url.slice(0, -1), app.url.slice(0, -1));
    rules = studioPolicy(page.url.slice(0, -1), app.url.slice(0, -1));
    browser = await require('puppeteer-core').launch({ executablePath: chrome(), headless: true, userDataDir: path.join(dir, 'profile'), protocolTimeout: 120000, defaultViewport: { width: 1280, height: 720 }, args: ['--no-first-run', ...card(), '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--site-per-process', '--disable-domain-blocking-for-3d-apis', '--js-flags=--expose-gc'] });
    const p = await browser.newPage(), errors = [];
    p.on('console', m => { if (['error', 'warn'].includes(m.type())) errors.push(`${m.type()}: ${m.text()}`); }); p.on('pageerror', e => errors.push(`thrown: ${e.message}`));
    const info = await browser.target().createCDPSession(), load = async () => new Map((await info.send('SystemInfo.getProcessInfo')).processInfo.filter(x => x.type === 'renderer').map(x => [x.id, x.cpuTime]));
    // Only a process of this browser, and only one that works without a break.
    await p.exposeFunction('endPage', async () => { const a = await load(); await wait(500); const [pid, busy] = [...await load()].map(([id, t]) => [id, t - (a.get(id) ?? t)]).sort((x, y) => y[1] - x[1])[0]; if (busy > 0.4) { process.kill(pid); await wait(300); } });
    await p.goto(`${app.url}studio.html?page=${encodeURIComponent(page.url + 'index.html')}&table=${encodeURIComponent(table.url + 'index.html')}`); await p.waitForFunction('window.ready === true');
    return { p, errors, stop, frame: () => p.frames().find(f => f.url().startsWith(page.url)) };
  } catch (e) { await stop(); throw e; }
}

async function main() {
  let failed = 0; const began = Date.now();
  const assets = fs.mkdtempSync(path.join(os.tmpdir(), 'ix-scene-assets-'));
  fs.copyFileSync(path.join(here, 'test/films/count.mp4'), path.join(assets, 'count.mp4')); fs.writeFileSync(path.join(assets, 'red.svg'), '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100"><rect width="200" height="100" fill="#f00"/></svg>');
  const t = await studio(assets), { p } = t, run = (f, ...a) => p.evaluate(`(${f})(window.app, ...${J(a)})`);
  const keep = async (name, node, w = 640) => { if (outTo) fs.writeFileSync(path.join(outTo, `${name}.png`), Buffer.from((await run((app, n, w) => app.png(app.look(n, w)), node, w)).split(',')[1], 'base64')); };
  const step = async (name, f) => { if (only && !only.test(name)) return; const at = Date.now(); try { const more = await f(); console.log(`ok  ${name}${more ? ` (${more})` : ''} ${((Date.now() - at) / 1000).toFixed(1)} s`); } catch (e) { failed++; console.log(`BAD ${name}\n    ${e.message.split('\n').slice(0, 14).join('\n    ')}`); } };
  const near = (a, b, by = 3) => assert.ok(a && a.every((v, i) => Math.abs(v - b[i]) <= by), `${J(a)} is not ${J(b)}`);
  try {
    await step('the starters are drawn, and the outputs come back into the graph', async () => {
      await run(app => { app.fresh(); app.open({ a: app.code('3D'), b: app.code('2D') }); app.eyes = { a: 640, b: 640 }; });
      await run(app => app.wait(() => app.look('a').image && app.look('b').image && !app.drawn.waiting.length)); await wait(800);
      const r = await run(app => ({ problems: app.problems, hands: app.hands.length, height: app.values['0/a'].Height, middle: app.values['0/b'].Middle, corner: app.pixel(app.look('a'), 0.02, 0.02) }));
      for (const n of ['a', 'b']) await keep(`starter-${n}`, n);
      assert.deepEqual(r.problems, []); assert.ok(Math.abs(r.height) > 0.001 && Math.abs(r.height) <= 0.8, J(r)); assert.ok(r.middle !== 0); near(r.corner, [0, 0, 0, 0], 0);
    });
    await step('the starter of the table is a thing in a Renderer', async () => {
      await run(app => { app.fresh(); app.open({ c: app.code('Table'), g: app.node('group-3d', {}, { Transform: { kind: 'transform', m: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -830, 0, -467, 1] } }), r: app.node('renderer-3d', { Width: 640, Height: 360 }) }, ['c.Entity > g.Entities', 'g.Entity > r.Scene']); app.eyes = { r: 640 }; });
      await run(app => app.wait(() => app.look('r').image && !app.drawn.waiting.length)); await wait(800); await keep('starter-table', 'r');
      assert.deepEqual(await run(app => app.problems), []);
    });
    await step('on the table: the code of a node, alone and in a Group, a Box one can touch, and the picture of a Renderer on it', async () => {
      const ball = colour => ({ code: `export default ({ THREE }) => ({ layer() { const group = new THREE.Group(), ball = new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), new THREE.MeshBasicMaterial({ color: '${colour}' })); ball.position.set(300, 50, 300); group.add(ball); let n = 0; return { group, update({ out }) { out('Images', ++n > 5 ? 5 : n); } }; } });`, pins: { outputs: [{ name: 'Images', kind: 'number', value: 0 }] }, space: 'Table' });
      const film = { code: `export default ({ THREE }) => ({ layer() { const m = new THREE.MeshBasicMaterial(), group = new THREE.Mesh(new THREE.PlaneGeometry(200, 200).rotateX(-Math.PI / 2), m); group.position.set(300, 5, 700); return { group, update({ inputs }) { m.map = inputs.Film; } }; } });`, pins: { inputs: [{ name: 'Film', kind: 'picture' }] }, space: 'Table' };
      await run((app, a, b, film) => {
        app.fresh(); const move = { kind: 'transform', m: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 1000, 0, 0, 1] };
        app.open({ a: app.code('Table', {}, a), b: app.code('Table', {}, b), film: app.code('Table', {}, film), flat: app.node('shader', { Width: 200, Height: 200, Code: 'void main() { fragColour = vec4(64., 128., 192., 255.) / 255.; }' }), g: app.node('group-3d', {}, { Transform: move }), box: app.node('box', {}, { Transform: { ...move, m: [...move.m.slice(0, 12), 830, 0, 700, 1] } }), touch: app.node('touch-3d'), table: app.node('table') },
          ['a.Entity > table.3D Scene', 'b.Entity > g.Entities', 'g.Entity > table.3D Scene', 'box.Entity > touch.Entities', 'touch.Entity > table.3D Scene', 'film.Entity > table.3D Scene', 'flat.Picture > film.Film']); app.tableOn();
      }, ball('#ff0000'), ball('#00ff00'), film);
      try {
        await run(app => app.wait(() => app.onTable?.ready && app.values['0/a'].Images === 5 && app.values['0/b'].Images === 5)); await wait(700);
        const shot = await p.screenshot({ encoding: 'base64' }); if (outTo) fs.writeFileSync(path.join(outTo, 'table.png'), Buffer.from(shot, 'base64'));
        const px = await p.evaluate(async (s, at) => { const i = new Image(); i.src = `data:image/png;base64,${s}`; await i.decode(); const c = new OffscreenCanvas(i.width, i.height).getContext('2d'); c.drawImage(i, 0, 0); return at.map(([x, y]) => [...c.getImageData(x, y, 1, 1).data]); }, shot, [[300, 300], [1300, 300], [300, 700], [830, 700]].map(([x, y]) => [Math.round(x * 720 / 934), Math.round(y * 720 / 934)]));
        assert.deepEqual(await run(app => app.tableSays), []); near(px[0], [255, 0, 0, 255], 1); near(px[1], [0, 255, 0, 255], 1); near(px[2], [64, 128, 192, 255], 2); assert.ok(px[3][0] > 60, J(px[3]));
        await run(app => { app.fingers.push({ kind: 'finger', id: 1, phase: 'down', at: { x: 830, y: 700 } }); }); await run(app => app.wait(() => app.values['0/touch'].Down === true && app.values['0/touch'].At.x === 830 && app.values['0/touch'].At.y === 700));
        await run(app => { app.fingers.push({ kind: 'finger', id: 1, phase: 'move', at: { x: 90, y: 40 } }); }); await run(app => app.wait(() => app.values['0/touch'].At.x === 90 && app.values['0/touch'].Down === true)); await run(app => { app.fingers.push({ kind: 'finger', id: 1, phase: 'move', at: { x: 830, y: 700 } }); });
        // It has pulled, so it taps nothing, also back where it began. One that stays there does.
        const lift = id => run((app, id) => { app.fingers.push({ kind: 'finger', id, phase: 'up', at: { x: 830, y: 700 } }); }, id), taps = () => run(app => app.hands.filter(h => h.kind === 'press' && h.pin === 'Tapped').length);
        await lift(1); await run(app => app.wait(() => app.values['0/touch'].Down === false)); assert.equal(await taps(), 0); await run(app => { app.fingers.push({ kind: 'finger', id: 2, phase: 'down', at: { x: 830, y: 700 } }); }); await run(app => app.wait(() => app.values['0/touch'].Down === true)); await lift(2);
        await run(app => app.wait(() => app.values['0/touch'].Down === false && app.hands.some(h => h.kind === 'press' && h.pin === 'Tapped')));
        assert.deepEqual(await run(app => app.taken.at(-1)), { on: 'scene', run: 0, node: 'touch' });
      } finally { await run(app => app.tableOff()); }
    });
    await step('in a ForEach: five boxes on the table, a finger is heard by its own run only, also after one has gone; and a picture of each run', async () => {
      await run(app => {
        const N = app.node, w = l => l.map(s => s.split(' > ').map(x => { const i = x.indexOf('.'); return [x.slice(0, i), x.slice(i + 1)]; })).map(([from, to]) => ({ from, to })); app.fresh();
        app.open({ row: N('linear-spread', {}, { Centre: 800, Width: 1000, Count: 5 }), each: { use: 'block:each', at: [0, 0] }, table: N('table') }, ['row.Values > each.X', 'each.Thing > table.3D Scene']);
        app.now.blocks.each = { format: 2, id: 'each', name: 'ForEach', inputs: [{ name: 'X', kind: 'number', edge: 'split' }], outputs: [{ name: 'Clicks', kind: 'number' }, { name: 'Down', kind: 'switch' }, { name: 'Tapped', kind: 'event' }, { name: 'Thing', kind: 'entity' }, { name: 'Shown', kind: 'picture' }], region: { kind: 'each', size: [600, 300] },
          graph: { nodes: { in: { use: 'in', at: [0, 0] }, out: { use: 'out', at: [0, 0] }, place: N('transform-3d', {}, { 'Translate Z': 400 }), box: N('box', {}, { 'Size X': 120, 'Size Y': 60, 'Size Z': 120 }), touch: N('touch-3d'), count: N('counter'), flat: N('shader', { Width: 64, Height: 64, Code: 'uniform float Grey; // 0, 0 to 9\nvoid main() { fragColour = vec4(vec3(Grey / 10.), 1.); }' }) },
            wires: w(['in.X > place.Translate X', 'place.Transform > box.Transform', 'box.Entity > touch.Entities', 'touch.Entity > out.Thing', 'touch.Tapped > count.Up', 'touch.Tapped > out.Tapped', 'touch.Down > out.Down', 'count.Value > out.Clicks', 'in.Index > flat.Grey', 'flat.Picture > out.Shown']) } };
        app.tableOn();
      });
      const each = () => run(app => app.values['0/each']), at = (phase, id, i) => run((app, e) => { app.fingers.push(e); }, { kind: 'finger', id, phase, at: { x: 400 + 200 * i, y: 400 } });
      const until = async (what, f) => { for (let i = 0; ; i++) { if (f(await each())) return; if (i > 150) assert.fail(`${what}: ${J(await each())} ${J(await run(app => [app.tableSays, app.problems, app.taken]))}`); await wait(50); } };
      try {
        await run(app => app.wait(() => app.onTable?.ready && !app.onTable.waiting.length)); await wait(700); if (outTo) fs.writeFileSync(path.join(outTo, 'foreach-table.png'), Buffer.from(await p.screenshot({ encoding: 'base64' }), 'base64'));
        await at('down', 1, 2); await until('the third is down', v => J(v.Down) === '[false,false,true,false,false]'); await at('down', 2, 4); await until('and the fifth with another finger', v => J(v.Down) === '[false,false,true,false,true]'); const to = (await run(app => app.taken)).slice(-2);
        for (const [id, i] of [[1, 2], [2, 4]]) await at('move', id, i + 0.2); /* They pull: no tap. */ await at('up', 1, 2); await at('up', 2, 4); await until('both are up', v => !v.Down.includes(true)); for (const i of [2, 4]) { await at('down', 5 + i, i); await at('up', 5 + i, i); } await until('one tap each', v => J(v.Clicks) === '[0,0,1,0,1]' && v['Tapped Index'].length);  assert.ok(to.every(x => x.node === 'touch' && x.run >= 2 ** 40) && to[0].run !== to[1].run, J(to));
        await run(app => app.edit(n => { n.row.in.Count = { value: 4 }; n.row.in.Centre = { value: 700 }; n.row.in.Width = { value: 800 }; })); await until('four are left', v => v.Clicks.length === 4); await wait(300);
        await at('down', 3, 4); await at('up', 3, 4); await wait(400); assert.deepEqual((await each()).Clicks, [0, 0, 1, 0], 'nobody stands there now'); await at('down', 4, 0); await at('up', 4, 0); await until('the first', v => J(v.Clicks) === '[1,0,1,0]'); assert.deepEqual((await each())['Tapped Index'], [0]);
        const shown = (await each()).Shown; assert.equal(shown.length, 4); await run((app, l) => { app.on = Object.fromEntries(l.map((v, i) => [i, v])); }, shown); await run((app, l) => app.wait(() => l.every(v => app.pixel(app.link.lookAt(v))?.[3] === 255)), shown); await wait(300);
        const px = await run((app, l) => l.map(v => app.pixel(app.link.lookAt(v))), shown); px.forEach((c, i) => near(c, [25.5 * i, 25.5 * i, 25.5 * i, 255], 2)); assert.deepEqual(await run(app => [app.tableSays, app.problems]), [[], []]);
      } finally { await run(app => { app.on = {}; app.tableOff(); }); }
    });
    // While the clock of a visit is held, the app sends the same moment again with each image; so does the page of `see`.
    await step('the same moment again is the same picture: on the table, in a group and on a wall; what leaves is gone, also while the clock stands', async () => {
      const ball = (colour, x) => ({ code: `export default ({ THREE }) => ({ layer() { const group = new THREE.Mesh(new THREE.BoxGeometry(200, 20, 200), new THREE.MeshBasicMaterial({ color: '${colour}' })); group.position.set(${x}, 10, 300); return { group, update() {} }; } });` }), wall = { code: `export default ({ THREE }) => ({ layer() { return { group: new THREE.Mesh(new THREE.PlaneGeometry(9999, 9999), new THREE.MeshBasicMaterial({ color: '#4080c0' })) }; } });` };
      const film = { code: `export default ({ THREE }) => ({ layer() { const m = new THREE.MeshBasicMaterial(), group = new THREE.Mesh(new THREE.PlaneGeometry(200, 200).rotateX(-Math.PI / 2), m); group.position.set(300, 5, 700); return { group, update({ inputs }) { if (m.map !== inputs.Film) { m.map = inputs.Film; m.needsUpdate = true; } } }; } });`, pins: { inputs: [{ name: 'Film', kind: 'picture' }] } };
      await run((app, a, b, film, wall) => {
        app.fresh(); app.run = true; app.open({ a: app.code('Table', {}, a), b: app.code('Table', {}, b), film: app.code('Table', {}, film), flat: app.node('shader', { Width: 200, Height: 200, Code: 'void main() { fragColour = vec4(64., 128., 192., 255.) / 255.; }' }), g: app.node('group-3d', {}, { Transform: { kind: 'transform', m: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 700, 0, 0, 1] } }), w: app.code('2D', {}, wall), table: { use: 'artlux/table@1', at: [0, 0] } },
          ['a.Entity > table.3D Scene', 'b.Entity > g.Entities', 'g.Entity > table.3D Scene', 'film.Entity > table.3D Scene', 'flat.Picture > film.Film']); app.eyes = { w: 320 }; app.tableOn();
      }, ball('#ff0000', 300), ball('#00ff00', 600), film, wall);
      const at = async () => { const shot = await p.screenshot({ encoding: 'base64' }); return [...await p.evaluate(async s => { const i = new Image(); i.src = `data:image/png;base64,${s}`; await i.decode(); const c = new OffscreenCanvas(i.width, i.height).getContext('2d'); c.drawImage(i, 0, 0); return [[300, 300], [1300, 300], [300, 700]].map(([x, y]) => [...c.getImageData(Math.round(x * 720 / 934), Math.round(y * 720 / 934), 1, 1).data]); }, shot), await run(app => app.pixel(app.look('w')))]; };
      const right = [[255, 0, 0, 255], [0, 255, 0, 255], [64, 128, 192, 255], [64, 128, 192, 255]], same = (got, want, when) => got.forEach((x, i) => assert.ok(x && x.every((v, k) => Math.abs(v - want[i][k]) <= 2), `${when}, place ${i}: ${J(x)} is not ${J(want[i])}`)), images = n => run((app, n) => { const to = app.played + n; return app.wait(() => app.played >= to); }, n);
      try {
        await run(app => app.wait(() => app.onTable?.ready && !app.onTable.waiting.length && app.look('w').image)); for (let k = 0; ; k++) { await wait(200); try { same(await at(), right, 'before'); break; } catch (e) { if (k > 40) throw e; } }
        await run(app => { app.run = false; }); for (const n of [1, 2, 30]) { await images(n); await wait(150); same(await at(), right, `held ${n}`); }
        await run(app => { const p = structuredClone(app.now); p.root.wires = p.root.wires.filter(w => w.from[0] !== 'a'); app.now = p; }); await images(30); await wait(200); same(await at(), [[0, 0, 0, 255], ...right.slice(1)], 'one gone');
        await run(app => { const p = structuredClone(app.now); p.root.wires = p.root.wires.filter(w => w.from[0] !== 'b'); app.now = p; }); await images(30); await wait(200); same(await at(), [[0, 0, 0, 255], [0, 0, 0, 255], ...right.slice(2)], 'two gone');
        await run(app => { app.run = true; }); await images(20); await wait(200); same(await at(), [[0, 0, 0, 255], [0, 0, 0, 255], ...right.slice(2)], 'goes on');
        assert.deepEqual(await run(app => [app.tableSays, app.problems]), [[], []]);
      } finally { await run(app => { app.run = true; app.tableOff(); }); }
    });
    const plain = (space, inside, pins) => ({ code: `export default ({ THREE, assets, stage }) => ({ layer() {\n${inside}\n} });`, pins, space });
    const FLAT = c => `const group = new THREE.Mesh(new THREE.PlaneGeometry(9999, 9999), new THREE.MeshBasicMaterial({ color: '${c}' })); return { group };`;
    await step('the colours are those of the code, and a see-through half stays half; a fault of writing has the right line, the old one plays on', async () => {
      await run((app, a, b) => { app.fresh(); app.open({ a: app.code('2D', {}, a), b: app.code('2D', {}, b) }); app.eyes = { a: 320, b: 320 }; }, plain('2D', FLAT('#4080c0')), plain('2D', `const group = new THREE.Mesh(new THREE.PlaneGeometry(9999, 9999), new THREE.MeshBasicMaterial({ color: '#4080c0', transparent: true, opacity: 0.5 })); return { group };`));
      await run(app => app.wait(() => app.pixel(app.look('a'))?.[3] === 255 && app.pixel(app.look('b'))?.[3] > 100));
      let r = await run(app => [app.pixel(app.look('a')), app.pixel(app.look('b')), app.problems]);
      near(r[0], [64, 128, 192, 255], 1); near(r[1], [64, 128, 192, 128], 3); assert.deepEqual(r[2], []);
      const text = await run(app => app.now.root.nodes.a.set.Code);
      await run((app, c) => app.setTo('a', 'Code', c), `// one\n// two\n// three\nconst x = = 1;\n${text}`);
      await run(app => app.wait(() => app.problems.length));
      r = await run(app => ({ p: app.problems, px: app.pixel(app.look('a')) }));
      assert.equal(r.p[0].line, 4, J(r.p)); assert.equal(r.p[0].node, 'a'); near(r.px, [64, 128, 192, 255], 1);
      await run((app, c) => app.setTo('a', 'Code', c), text.replace('#4080c0', '#ff0000')); await run(app => app.wait(() => !app.problems.length && app.pixel(app.look('a'))?.[0] === 255));
      await run((app, c) => app.setTo('a', 'Code', c), text.replace('return { group };', 'return { group, update() {\n\n null.x; } };')); await run(app => app.wait(() => app.problems.length));
      assert.equal((await run(app => app.problems))[0].line, 4);
    });
    await step('a picture on an input: an image, a film on its moment, a live feed, a mix, another scene', async () => {
      const see = plain('2D', `const m = new THREE.MeshBasicMaterial(), group = new THREE.Mesh(new THREE.PlaneGeometry(stage.width, stage.height), m); return { group, update({ inputs, out }) { m.map = inputs.Film; group.visible = !!inputs.Film; out('Wide', inputs.Film?.userData.width ?? 0); } };`, { inputs: [{ name: 'Film', kind: 'picture' }], outputs: [{ name: 'Wide', kind: 'number', value: 0 }] });
      const flat = plain('2D', FLAT('#00ff00')), pictures = { a: { kind: 'image', file: 'assets/red.svg' }, b: { kind: 'film', player: '0/x/1', file: 'assets/count.mp4', time: 1000, playing: false }, c: { kind: 'live', from: 'ndi', source: '#0000ff' }, d: { kind: 'mix', a: { kind: 'fill', colour: { r: 1, g: 0, b: 0 } }, b: { kind: 'fill', colour: { r: 0, g: 0, b: 1 } }, amount: 0.5 } };
      await run((app, see, flat, pictures) => { app.fresh(); const nodes = { g: app.code('2D', {}, flat), e: app.code('2D', {}, see) }; for (const k in pictures) nodes[k] = { ...app.code('2D', {}, see), in: { Film: { value: pictures[k] } } }; app.open(nodes, ['g.Picture > e.Film']); app.eyes = { a: 320, b: 320, c: 320, d: 320, e: 320 }; }, see, flat, pictures);
      await run(app => app.wait(() => ['a', 'b', 'c', 'd', 'e'].every(k => app.pixel(app.look(k))?.[3] === 255) && app.drawn.still));
      const r = await run(app => ({ px: Object.fromEntries(['a', 'b', 'c', 'd', 'e'].map(k => [k, app.pixel(app.look(k))])), wide: app.values['0/a'].Wide, problems: app.problems })); await keep('film', 'b');
      near(r.px.a, [255, 0, 0, 255]); near(r.px.c, [0, 0, 255, 255]); near(r.px.d, [128, 0, 128, 255]); near(r.px.e, [0, 255, 0, 255]); assert.equal(r.wide, 200); assert.deepEqual(r.problems, []);
    });
    await step('the sheet for the outputs: each picture in its place, all else empty, answered after every image, also when the clock stands still', async () => {
      await run((app, a, b) => { app.fresh(); app.open({ a: app.code('2D', { Width: 300, Height: 200 }, a), b: app.code('2D', { Width: 100, Height: 100 }, b) }); app.link.sheet({ n: 7, width: 1000, height: 600, places: [{ key: '0/a', run: 0, node: 'a', x: 10, y: 20, w: 300, h: 200 }, { key: '0/b', run: 0, node: 'b', x: 500, y: 400, w: 100, h: 100 }] }); app.eyes = { b: 100 }; }, plain('2D', FLAT('#ff0000')), plain('2D', FLAT('#00ff00')));
      await run(app => app.wait(() => app.drawn?.sheet === 7 && app.pixel(app.look('b')) && !app.drawn.waiting.length)); await wait(300);
      const shot = await p.screenshot({ encoding: 'base64' }), px = await p.evaluate(async (s, at) => { const i = new Image(); i.src = `data:image/png;base64,${s}`; await i.decode(); const c = new OffscreenCanvas(i.width, i.height).getContext('2d'); c.drawImage(i, 0, 0); return at.map(([x, y]) => [...c.getImageData(x, y, 1, 1).data]); }, shot, [[10, 20], [309, 219], [9, 20], [310, 219], [500, 400], [599, 499], [600, 499], [50, 590]]);
      if (outTo) fs.writeFileSync(path.join(outTo, 'sheet.png'), Buffer.from(shot, 'base64'));
      const bg = [48, 80, 48, 255]; [[255, 0, 0, 255], [255, 0, 0, 255], bg, bg, [0, 255, 0, 255], [0, 255, 0, 255], bg, bg].forEach((c, i) => near(px[i], c, 1));
      const n = await run(app => { app.run = false; const n = app.images; return new Promise(q => setTimeout(() => { app.run = true; q(app.images - n); }, 500)); }); assert.ok(n > 10, `${n}`);
      await run(app => app.link.sheet(null)); await run(app => app.wait(() => app.drawn.sheet === 0)); await wait(100); assert.equal(await t.frame().evaluate(() => document.querySelectorAll('canvas').length), 0);
    });
    await step('a loop that never ends stops nothing else: found, ended, set aside after the second time, back with another text', async () => {
      await run((app, a, b) => { app.fresh(); app.open({ a: app.code('2D', {}, a), b: app.code('2D', {}, b) }); app.eyes = { a: 100, b: 100 }; }, plain('2D', FLAT('#ff0000')), plain('2D', `${FLAT('#00ff00').replace('return { group };', 'return { group, update({ t }) { while (globalThis.halt) {} } };')}`));
      await run(app => app.wait(() => app.pixel(app.look('a')) && app.pixel(app.look('b')) && !app.drawn.waiting.length));
      const good = await run(app => app.now.root.nodes.b.set.Code), before = await run(app => [app.hellos, app.played, app.frames]);
      await run((app, c) => app.setTo('b', 'Code', c), good.replace('globalThis.halt', 'true'));
      await run(app => app.wait(() => app.problems.some(x => x.node === 'b' && /never came to an end/.test(x.text)) && app.pixel(app.look('a')), 60000));
      const r = await run(app => ({ played: app.played, dead: app.dead, frames: app.frames, px: app.pixel(app.look('a')), blamed: app.link.blamed }));
      near(r.px, [255, 0, 0, 255], 1); assert.ok(r.played - before[1] > 300, J([before, r])); assert.equal(r.blamed, 'code:root/code-b');
      await run((app, c) => app.setTo('b', 'Code', c), good.replace('#00ff00', '#0000ff')); await run(app => app.wait(() => app.pixel(app.look('b'))?.[2] === 255 && !app.problems.length));
      return `${r.dead} stops, ${r.played - before[1]} images played, ${r.frames - before[2]} shown`;
    });
    await step('after the page has died the outputs are said again, and hold in between', async () => {
      await run((app, a) => { app.fresh(); app.open({ a: app.code('2D', {}, a) }); app.eyes = { a: 100 }; }, plain('2D', `${FLAT('#ff0000').replace('return { group };', "return { group, update({ out }) { out('Seven', 7); } };")}`, { outputs: [{ name: 'Seven', kind: 'number', value: 0 }] }));
      await run(app => app.wait(() => app.values['0/a'].Seven === 7)); const n = await run(app => app.hands.length); assert.equal(n, 1, 'only once while it does not change');
      const h = await run(app => app.hellos); await t.frame().goto('chrome://crash').catch(() => {}); await run((app, h) => app.wait(() => app.hellos > h && app.hands.length === 2, 20000), h);
      assert.equal(await run(app => app.values['0/a'].Seven), 7);
    });
    await step('200 versions of a text leave nothing on the graphics card', async () => {
      const at = k => plain('2D', `const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d'); g.fillStyle = 'rgb(${k} 0 0)'; g.fillRect(0, 0, 512, 512); const map = new THREE.CanvasTexture(c); map.colorSpace = 'srgb'; const group = new THREE.Mesh(new THREE.PlaneGeometry(9999, 9999), new THREE.MeshBasicMaterial({ map })); return { group };`);
      await run((app, a) => { app.fresh(); app.open({ a: app.code('2D', {}, a) }); app.eyes = { a: 100 }; }, at(1)); await run(app => app.wait(() => app.pixel(app.look('a')))); await wait(1500);
      const heap = async () => { const f = t.frame(); return f.evaluate(async () => { for (let i = 0; i < 3; i++) { globalThis.gc?.(); await new Promise(q => setTimeout(q, 100)); } return performance.memory.usedJSHeapSize; }); };
      const a = await run(app => app.measure), h0 = await heap();
      for (let k = 2; k <= 200; k++) { await run((app, c) => app.setTo('a', 'Code', c), at(k).code); await wait(25); }
      await run(app => app.wait(() => Math.abs(app.pixel(app.look('a'))?.[0] - 200) < 3)); await wait(6000); const b = await run(app => app.measure), h1 = await heap();
      assert.ok(b.textures <= a.textures + 3 && b.geometries <= a.geometries + 3 && b.programs <= a.programs + 3, `${J(a)} ${J(b)}`);
      return `textures ${a.textures} → ${b.textures}, shapes ${a.geometries} → ${b.geometries}, heap ${(h0 / 1e6).toFixed(0)} → ${(h1 / 1e6).toFixed(0)} MB`;
    });
    await step('the card is lost: the page comes back by itself, and the shader that was changed last plays as before', async () => {
      await run(app => { app.fresh(); app.open({ s: app.node('shader', { Width: 320, Height: 180, Code: 'void main() { fragColour = vec4(0., 1., 0., 1.); }' }), g: app.node('gradient-fx', { Width: 320, Height: 180 }) }); app.eyes = { s: 100, g: 100 }; });
      await run(app => app.wait(() => app.pixel(app.look('s'))?.[1] === 255 && app.pixel(app.look('g')))); await wait(3500);
      const h = await run(app => app.hellos);
      await run(app => app.setTo('s', 'Code', 'void main() { fragColour = vec4(1., 0., 0., 1.); }')); await run(app => app.wait(() => app.pixel(app.look('s'))?.[0] === 255));
      // As the driver does it; nothing heavy is drawn.
      await run(app => { app.link.sheet({ n: 3, width: 320, height: 180, places: [{ key: '0/s', run: 0, node: 's', x: 0, y: 0, w: 320, h: 180 }] }); }); await t.frame().waitForSelector('canvas');
      await t.frame().evaluate(() => { document.querySelector('canvas').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext(); });
      await run((app, h) => app.wait(() => app.hellos > h && app.problems.some(x => x.node === 's' && /too heavy/.test(x.text)) && app.pixel(app.look('s'))?.[1] === 255 && app.pixel(app.look('g')), 30000), h);
    });
    await step('a node that becomes too heavy later, with a pretended clock of the card: it is left out and said, the others go on, and it comes back', async () => {
      await run(app => { app.fit = true; app.fresh(); app.open({ s: app.node('shader', { Width: 320, Height: 180, Code: 'uniform float Red; // 0, 0 to 1\nvoid main() { fragColour = vec4(Red, fract(time), 0., 1.); }' }), g: app.node('gradient-fx', { Width: 320, Height: 180 }) }); app.eyes = { s: 100, g: 100 }; });
      await run(app => app.wait(() => app.pixel(app.look('s')) && app.pixel(app.look('g')))); await wait(1500);
      const can = await t.frame().evaluate(() => { const c = WebGL2RenderingContext.prototype, was = c.getQueryParameter; c.getQueryParameter = function (q, p) { const v = was.call(this, q, p); return window.slow && p === 0x8866 ? 1.4e9 : v; }; window.slow = true; return !!document.createElement('canvas').getContext('webgl2').getExtension('EXT_disjoint_timer_query_webgl2'); });
      if (!can) return 'not proven: this card has no clock';
      await run(app => app.wait(() => app.problems.some(x => x.node === 's' && /Too heavy/.test(x.text)), 15000)); const n = await run(app => app.images);
      await t.frame().evaluate(() => { window.slow = false; }); await wait(2500); assert.ok(await run(app => app.images) - n > 60);
      await run(app => app.edit(n => { n.s = { ...n.s, in: { Red: { value: 1 } } }; })); await run(app => app.wait(() => !app.problems.length && app.pixel(app.look('s'))?.[0] === 255, 20000));
    });
    await step('for pictures of a copy without a graphics card that clock says nothing: a slow answer leaves no black picture', async () => {
      if (process.argv.includes('--card')) return 'only without a card';
      await t.frame().evaluate(() => { window.slow = false; }); await run(app => { app.fit = undefined; app.fresh(); app.open({ s: app.node('shader', { Width: 320, Height: 180, Code: 'uniform float Red; // 0, 0 to 1\nvoid main() { fragColour = vec4(Red, fract(time), 0., 1.); }' }) }); app.eyes = { s: 100 }; });
      await run(app => app.wait(() => app.pixel(app.look('s')))); await wait(1500);
      const can = await t.frame().evaluate(() => { const c = WebGL2RenderingContext.prototype, was = c.getQueryParameter; c.getQueryParameter = function (q, p) { const v = was.call(this, q, p); return window.slow && p === 0x8866 ? 1.4e9 : v; }; window.slow = true; return !!document.createElement('canvas').getContext('webgl2').getExtension('EXT_disjoint_timer_query_webgl2'); });
      if (!can) return 'not proven: this card has no clock';
      await wait(3000); assert.deepEqual(await run(app => app.problems), []);
      await run(app => app.edit(n => { n.s = { ...n.s, in: { Red: { value: 1 } } }; })); await run(app => app.wait(() => app.pixel(app.look('s'))?.[0] === 255, 5000)); await t.frame().evaluate(() => { window.slow = false; });
    });
    await step('twenty previews at once and a 1080p sheet', async () => {
      await run(app => { app.fresh(); const nodes = {}, eyes = {}; for (let k = 0; k < 20; k++) { nodes[`n${k}`] = app.node(['noise-fx', 'cells-fx', 'plasma-fx', 'water-fx'][k % 4], { Width: 1280, Height: 720 }, { Time: k }); eyes[`n${k}`] = 200; } app.open(nodes); app.eyes = eyes; app.link.sheet({ n: 1, width: 1920, height: 1080, places: [{ key: '0/n0', run: 0, node: 'n0', x: 0, y: 0, w: 1920, h: 1080 }] }); });
      await run(app => app.wait(() => Array.from({ length: 20 }, (_, k) => app.look(`n${k}`, 200).image).every(Boolean), 30000)); await wait(1500); await run(app => { app.gaps = []; }); await wait(2000);
      const r = await run(app => ({ gaps: app.gaps.sort((a, b) => a - b), m: app.measure })); const mid = r.gaps[r.gaps.length >> 1]; if (process.argv.includes('--card')) assert.ok(mid < 20, `${mid}`);
      return `from image to image ${mid.toFixed(1)} ms, processor ${r.m.image.toFixed(1)} ms, card ${r.m.gpu?.toFixed(1)} ms`;
    });
    // What code of a project does to the page, to the others and to three.js. `other` is always there, and must never be blamed.
    const V = inside => plain('3D', `const group = new THREE.Group(); ${inside}`), other = plain('3D', "const group = new THREE.Mesh(new THREE.PlaneGeometry(99, 99), new THREE.MeshBasicMaterial({ color: '#ff0000' })); return { group, update() {} };");
    const both = bad => run((app, a, b) => { app.fresh(); app.open({ other: app.code('3D', {}, a), bad: app.code('3D', {}, b) }); app.eyes = { other: 100, bad: 100 }; }, other, bad);
    const found = async (bad, most) => {
      const h = await run(app => app.hellos); await both(bad);
      await run(app => app.wait(() => app.problems.some(x => x.node === 'bad' && /does not run/.test(x.text)) && !app.problems.some(x => x.node === 'other') && app.pixel(app.look('other'))?.[0] === 255, 110000));
      const r = await run(app => ({ hellos: app.hellos, rests: app.link.rests, blamed: app.link.blamed })); assert.equal(r.rests, false); assert.equal(r.blamed, 'code:root/code-bad');
      const n = r.hellos; await wait(6500); assert.equal(await run(app => app.hellos), n, 'the page stays now'); assert.ok(n - h <= most, `${n - h} new pages`); return `${n - h} new pages`;
    };
    await step('a loop while a scene is made: found at its second stop, the good one plays on', () => found(V('for (;;) {}'), 3));
    await step('a loop in a timer: it runs under the name of its code, so it is found at its second stop', () => found(V('setTimeout(() => setTimeout(() => { for (;;) {} }, 200), 1000); return { group, update() {} };'), 3));
    await step('a loop after an await, where nobody can be named: found by leaving out, the good one is never set aside', () => found({ code: 'export default async () => { await new Promise(r => setTimeout(r, 1500)); for (;;) {} };', space: '3D' }, 8));
    await step('code that loads the page again: counted and found, not for ever', () => found(V('setTimeout(() => location.reload(), 500); return { group, update() {} };'), 9));
    await step('a canvas or a style of a scene never lies on the outputs, also after its node is deleted', async () => {
      await both(V("const r = new THREE.WebGLRenderer(); r.setSize(innerWidth, innerHeight); document.body.appendChild(r.domElement); const s = document.createElement('style'); s.textContent = 'canvas { opacity: 0 }'; document.head.append(s); return { group, update() { document.body.style.background = 'red'; } };"));
      await run(app => app.link.sheet({ n: 5, width: 320, height: 180, places: [{ key: '0/other', run: 0, node: 'other', x: 0, y: 0, w: 320, h: 180 }] }));
      await run(app => app.wait(() => app.drawn?.sheet === 5 && !app.drawn.waiting.length && app.problems.some(x => x.node === 'bad')));
      const seen = async () => { await wait(300); assert.equal(await t.frame().evaluate(() => document.querySelectorAll('canvas').length), 1); const shot = await p.screenshot({ encoding: 'base64' }); near(await p.evaluate(async s => { const i = new Image(); i.src = `data:image/png;base64,${s}`; await i.decode(); const c = new OffscreenCanvas(i.width, i.height).getContext('2d'); c.drawImage(i, 0, 0); return [...c.getImageData(20, 20, 1, 1).data]; }, shot), [255, 0, 0, 255], 1); };
      await seen(); await run(app => app.edit(n => { delete n.bad; })); await seen(); await run(app => app.link.sheet(null));
    });
    await step('our own canvas made invisible, moved, or taken away: put back at once, and said; nothing stays after the node is deleted', async () => {
      await both(V("return { group, update() { for (const c of document.querySelectorAll('canvas')) { c.style.opacity = '0'; c.style.left = '500px'; c.className = 'x'; c.hidden = true; } } };"));
      await run(app => app.link.sheet({ n: 6, width: 320, height: 180, places: [{ key: '0/other', run: 0, node: 'other', x: 0, y: 0, w: 320, h: 180 }] }));
      await run(app => app.wait(() => app.drawn?.sheet === 6 && !app.drawn.waiting.length && app.problems.some(x => x.node === 'bad' && /how the picture stands/.test(x.text))));
      const look = () => t.frame().evaluate(() => { const c = document.querySelector('canvas'), s = getComputedStyle(c); return [s.opacity, s.left, s.display, c.className]; });
      assert.deepEqual(await look(), ['1', '0px', 'block', '']); await run(app => app.edit(n => { delete n.bad; })); await wait(300); assert.deepEqual(await look(), ['1', '0px', 'block', '']); await run(app => app.link.sheet(null));
    });
    await step('timers end with their node: nothing of them is left, and nothing is said any more', async () => {
      const n = await run(app => app.hellos);
      await both(V("setInterval(() => { globalThis.ticks = (globalThis.ticks ?? 0) + 1; document.body.append(document.createElement('p')); }, 50); return { group, update() {} };"));
      await run(app => app.wait(() => app.problems.some(x => x.node === 'bad' && /puts a <p>/.test(x.text)))); await run(app => { app.eyes = { other: 100 }; app.edit(n => { delete n.bad; }); }); await run(app => app.wait(() => !app.problems.length));
      const ticks = () => t.frame().evaluate(() => globalThis.ticks), a = await ticks(); assert.ok(a > 0); await wait(500); assert.equal(await ticks(), a); assert.deepEqual(await run(app => app.problems), []); assert.equal(await run(app => app.hellos), n, 'the same page');
    });
    await step('a scene that opens 17 graphics contexts: said, and the host keeps its own', async () => {
      await both(V('globalThis.many = Array.from({ length: 17 }, () => new THREE.WebGLRenderer()); return { group, update() {} };'));
      await run(app => app.wait(() => app.problems.some(x => x.node === 'bad' && /more than 6 are open/.test(x.text)) && app.pixel(app.look('other'))?.[0] === 255)); const r = await run(app => [app.hellos, app.images]); await wait(3500);
      const q = await run(app => [app.hellos, app.images]); assert.equal(q[0], r[0]); assert.ok(q[1] - r[1] > 30);
    });
    await step('settings of three.js that belong to all are put back', async () => {
      const up = { code: "export default ({ THREE }) => ({ layer() { const group = new THREE.Group(); return { group, update({ out }) { out('Up', new THREE.Object3D().up.z + (THREE.ColorManagement.enabled ? 0 : 10) + (THREE.Object3D.DEFAULT_MATRIX_AUTO_UPDATE ? 0 : 100)); } }; } });", pins: { outputs: [{ name: 'Up', kind: 'number', value: -1 }] } };
      await run((app, a, b) => { app.fresh(); app.open({ a: app.code('3D', {}, a), b: app.code('3D', {}, b) }); app.eyes = { a: 100, b: 100 }; }, up, V('const all = () => { THREE.Object3D.DEFAULT_UP.set(0, 0, 1); THREE.ColorManagement.enabled = false; THREE.Object3D.DEFAULT_MATRIX_AUTO_UPDATE = false; }; all(); return { group, update: all };'));
      await run(app => app.wait(() => app.problems.some(x => x.node === 'b' && /belongs to all scenes: it was put back/.test(x.text)))); await wait(500);
      assert.equal(await run(app => app.values['0/a'].Up), 0);
    });
    await step('ShaderChunk, ShaderLib, UniformsLib and the names of colours are put back, and the others are drawn as before', async () => {
      await both({ code: "export default ({ THREE }) => { const all = () => { THREE.ShaderChunk.fog_vertex = ''; THREE.ShaderLib.basic.fragmentShader = 'x'; THREE.UniformsLib.common.opacity.value = 0; THREE.UniformsLib.common.diffuse.value.set(0); THREE.Color.NAMES.red = 0; globalThis.sees = [THREE.ShaderChunk, THREE.ShaderLib, THREE.UniformsLib, THREE.Color]; }; all(); return { layer() { all(); return { group: new THREE.Group() }; } }; };", space: '3D' });
      await run(app => app.wait(() => app.problems.some(x => x.node === 'bad' && /ShaderChunk.*ShaderLib.*UniformsLib/.test(x.text)) && !app.drawn.waiting.length));
      assert.deepEqual(await t.frame().evaluate(() => { const [c, l, u, k] = globalThis.sees; return [c.fog_vertex.length > 10, l.basic.fragmentShader.length > 100, u.common.opacity.value, u.common.diffuse.value.r, k.NAMES.red]; }), [true, true, 1, 1, 0xff0000]);
      await run(app => app.edit(n => { n.late = { ...n.other, set: { ...n.other.set, Code: n.other.set.Code.replace('#ff0000', 'red') } }; })); await run(app => { app.eyes = { late: 100 }; }); await run(app => app.wait(() => app.pixel(app.look('late'))?.[0] === 255));
    });
    await step('the card is lost three times with shaders that nobody edited: none is blamed', async () => {
      await run(app => { app.fresh(); app.open({ s: app.node('shader', { Width: 320, Height: 180, Code: 'void main() { fragColour = vec4(0., 1., 0., 1.); }' }), g: app.node('gradient-fx', { Width: 320, Height: 180 }) }); app.eyes = { s: 100, g: 100 }; app.link.sheet({ n: 3, width: 320, height: 180, places: [{ key: '0/s', run: 0, node: 's', x: 0, y: 0, w: 320, h: 180 }] }); });
      for (let k = 0; k < 3; k++) { await run(app => app.wait(() => app.drawn?.sheet === 3 && !app.drawn.waiting.length)); await wait(500); const h = await run(app => app.hellos); await t.frame().evaluate(() => { document.querySelector('canvas').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext(); }); if (k < 2) await run((app, h) => app.wait(() => app.hellos > h, 20000), h); else await run(app => app.wait(() => app.link.rests)); }
      const r = await run(app => app.problems); assert.equal(r.length, 1, J(r)); assert.match(r[0].text, /The graphics card gave up 3 times/);
      await run(app => app.link.again()); await run(app => app.wait(() => !app.problems.length && app.pixel(app.look('s'))?.[1] === 255, 20000)); await run(app => app.link.sheet(null));
    });
    await step('nothing unexpected in the console', async () => { const e = t.errors.filter(x => !/willReadFrequently|WebGL|GL_|CONTEXT_LOST|GPU/i.test(x)); assert.deepEqual(e, []); });
  } finally { await t.stop(); fs.rmSync(assets, { recursive: true, force: true }); }
  console.log(`${failed ? `${failed} BAD` : 'all good'}, ${((Date.now() - began) / 1000).toFixed(0)} s`); process.exit(failed ? 1 : 0);
}
main().catch(e => { console.error(e); process.exit(1); });
