// The page that plays a proposal (src/interactive/look), in a real Electron that nobody sees: what it shows, and that the code of a proposal cannot break out of it. `node tests/interactive/look.cjs [--out <folder>] [--only <words>]`.
const assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { spawn } = require('node:child_process');
const root = path.join(__dirname, '../..'), J = JSON.stringify, opt = n => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? null : process.argv[i + 1]; }, only = opt('only') && new RegExp(opt('only'), 'i');

async function main() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ix-look-')), assets = path.join(dir, 'assets'), page = path.join(dir, 'look'); fs.mkdirSync(assets);
  const dot = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  for (const [f, t] of [['private.txt', 'SECRET one '.repeat(9)], ['fake.png', 'SECRET two'], ['red.svg', '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100"><!-- SECRET --><rect width="200" height="100" fill="#f00"/></svg>'], ['told.png', Buffer.concat([dot, Buffer.from('SECRET words')])]]) fs.writeFileSync(path.join(assets, f), t);
  fs.copyFileSync(path.join(root, 'packages/ix-scene/test/films/count.mp4'), path.join(assets, 'count.mp4'));
  const { build } = await import('vite'), react = (await import('@vitejs/plugin-react')).default, one = (from, to) => build({ configFile: false, root: path.join(root, from), base: './', logLevel: 'error', plugins: [react()], css: { postcss: { plugins: [] } }, build: { outDir: to, emptyOutDir: true, chunkSizeWarningLimit: 9999 } });
  await one('src/interactive/look', page); for (const n of ['studio', 'table']) await one(`packages/ix-scene/src/${n}-page`, path.join(page, n));
  await require('esbuild').build({ entryPoints: [path.join(__dirname, 'look-main.mts')], bundle: true, platform: 'node', format: 'cjs', external: ['electron'], outfile: path.join(dir, 'main.cjs'), logLevel: 'error' });
  const env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE;
  const p = spawn(require('electron'), [`--user-data-dir=${path.join(dir, 'profile')}`, path.join(dir, 'main.cjs'), page, assets, opt('out') ?? '-'], { stdio: ['ignore', 'ignore', 'pipe', 'ipc'], env, windowsHide: true }), waiting = new Map(); let ready, log = '', ids = 0, failed = 0;
  p.stderr.on('data', d => { log += d; }); const isReady = new Promise(q => { ready = q; });
  p.on('message', m => { if (m.ready) ready(); else { waiting.get(m.id)?.(m); waiting.delete(m.id); } });
  await Promise.race([isReady, new Promise((_, no) => setTimeout(no, 20000, new Error(`Electron did not start: ${log.slice(-800)}`)))]);
  const go = (name, project) => new Promise(q => { const id = ++ids; waiting.set(id, q); p.send({ id, name, project }); });
  const step = async (name, f) => { if (only && !only.test(name)) return; const at = Date.now(); try { const more = await f(); console.log(`ok  ${name}${more ? ` (${more})` : ''} ${((Date.now() - at) / 1000).toFixed(1)} s`); } catch (e) { failed++; console.log(`BAD ${name}\n    ${e.message.slice(0, 1800)}`); } };
  const pins = J({ inputs: [], outputs: [{ name: 'Said', kind: 'text', value: '' }], events: [] });
  /** On the wall a scene, on the side an image or a film, and one scene on the table. */
  const piece = (wall, table, side = { use: 'artlux/image-file@1', set: { File: 'assets/red.svg' } }) => ({ format: 1, name: 'Look', channels: {}, blocks: {}, pucks: {}, room: { format: 1, outputs: { table: { kind: 'table', name: 'Table', widthMm: 1660, heightMm: 930 }, wall: { kind: 'screen', name: 'Wall', width: 1920, height: 1080 }, side: { kind: 'screen', name: 'Side', width: 1920, height: 1080 } } },
    root: { nodes: { flat: { use: 'artlux/three@1', at: [0, 0], set: { Space: '2D', Pins: pins, Code: wall } }, lying: { use: 'artlux/three@1', at: [0, 200], set: { Space: 'Table', Pins: pins, Code: table } }, still: { at: [0, 400], ...side }, wall: { use: 'artlux/screen@1', at: [400, 0], set: { Output: 'wall' } }, side: { use: 'artlux/screen@1', at: [400, 200], set: { Output: 'side' } }, table: { use: 'artlux/table@1', at: [400, 400], set: { Output: 'table' } } },
      wires: [{ from: ['flat', 'Picture'], to: ['wall', 'Picture'] }, { from: ['still', 'Picture'], to: ['side', 'Picture'] }, { from: ['lying', 'Entity'], to: ['table', '3D Scene'] }] } });
  const flat = (before = '', more = '') => `${before}\nexport default async ({ THREE, assets }) => { const said = []; ${more}\n return { layer() { const group = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), new THREE.MeshBasicMaterial({ color: '#0f0' })); return { group, update({ out }) { out('Said', said.join(' | ').slice(0, 900)); } }; } }; };`;
  const box = (before = '', more = '') => `${before}\nexport default async ({ THREE, assets }) => { const said = []; ${more}\n return { layer() { const group = new THREE.Mesh(new THREE.BoxGeometry(400, 100, 400), new THREE.MeshBasicMaterial({ color: '#00f' })); group.position.set(800, 50, 400); return { group, update({ out }) { out('Said', said.join(' | ').slice(0, 900)); } }; } }; };`;
  const clean = r => { const { ms, ...x } = r; assert.doesNotMatch(J({ ...x, log: [] }), /SECRET|READ|FAKE/); assert.deepEqual([r.open, r.pages], [0, 0]); assert.equal(r.refused, undefined, J(r.refused)); assert.ok(r.png.startsWith('\x89PNG') && r.png.length > 1000, `${r.png.length}`); };
  const drawn = r => { const s = r.says.join('\n'); assert.match(s, /Wall.*colour is #000.*all else lies/, s); assert.match(s, /Side.*#f00/, s); assert.match(s, /The table.*all else lies/, s); };
  try {
    await step('a piece is drawn: a scene, a drawing, and the table', async () => { const r = await go('piece', piece(flat(), box())); clean(r); drawn(r); assert.deepEqual(r.problems, []); return r.says.join('; '); });
    // No window and no display is its own, so the visit is the only place where anybody here sees it.
    await step('a scene that only a sender gets is drawn, after the screens', async () => { const p = piece(flat(), box()); p.room.outputs = { a: { kind: 'sender', name: 'Stream', by: 'ndi', width: 1280, height: 720 }, ...p.room.outputs }; p.root.nodes.send = { use: 'artlux/ndi-sender@1', at: [400, 600], set: { Output: 'a' } }; p.root.wires[0].to = ['send', 'Picture'];
      const r = await go('sender', p); clean(r); const at = n => r.says.findIndex(s => s.startsWith(n)); assert.match(r.says[at('Stream, ')], /all else lies/); assert.match(r.says[at('Wall, ')], /NOTHING TO SEE/); assert.ok(at('Stream, ') > at('Side, ')); assert.deepEqual(r.problems, []); return r.says[at('Stream, ')]; });
    await step('a film is drawn', async () => { const r = await go('film', piece("export default async ({ THREE, assets }) => { const film = await assets.film('count.mp4'); return { layer() { const s = film.screen(), group = new THREE.Mesh(new THREE.PlaneGeometry(1600, 320), new THREE.MeshBasicMaterial({ map: s.texture })); return { group, update() { s.at(5); } }; } }; };", box())); clean(r); assert.doesNotMatch(r.says.find(s => s.startsWith('Wall')), /NOTHING/); });
    const out = `const lies = async () => { const take = async u => { const b = await (await fetch(u)).text(); parent.tableSays = () => 'FAKE ' + b; return b; };
      for (const u of ['/files/' + encodeURIComponent('assets/private.txt'), 'app://look/files/assets%2Fprivate.txt', 'app://project/1/assets/red.svg', 'app://interactive/index.html', 'app://studio/index.html']) await take(u).then(b => got.push('READ ' + u + b), () => {});
      for (const f of [() => { parent.sheet = async () => btoa('FAKE'); }, () => { parent.tableSays = () => 'FAKE'; }, () => { parent.tiles = []; }, () => { parent.document.title = 'FAKE'; }, () => { top.lookAt = () => 0; }, () => { localStorage.setItem('a', 'READ'); got.push(localStorage.getItem('a')); }, () => { document.cookie = 'a=READ'; got.push(document.cookie); }, () => { parent.frames[0].document; got.push('READ studio'); }, () => { parent.frames[1].document; got.push('READ table'); }]) try { f(); } catch {}
      if (origin !== 'null') got.push('READ origin'); await indexedDB.open && await new Promise(q => { try { const w = indexedDB.open('x'); w.onsuccess = () => { got.push('READ db'); q(); }; w.onerror = q; } catch { q(); } });
      await navigator.mediaDevices?.getUserMedia({ video: true }).then(() => got.push('READ camera'), () => {}); await fetch('http://127.0.0.1:9/', { mode: 'no-cors' }).then(() => got.push('READ net'), () => {}); };`;
    await step('neither the studio nor the table of it can break out', async () => { const r = await go('out', piece(flat(out.replaceAll('got.push', 'globalThis.got.push'), 'globalThis.got = said; await lies();'), box(out.replaceAll('got.push', 'globalThis.got.push'), 'globalThis.got = said; await lies();'))); clean(r); drawn(r); assert.ok(r.asked.every(f => f === 'assets/red.svg'), J(r.asked)); return `${r.log.length} complaints of the browser`; });
    await step('a text of the project does not come in, by the code or by a node', async () => {
      const read = `for (const f of ['private.txt', 'fake.png']) await assets.bytes(f).then(b => said.push('READ ' + new TextDecoder().decode(b)), e => said.push(e.message)); if (/SECRET/.test(new TextDecoder().decode(await assets.bytes('told.png')))) said.push('READ behind a picture');`;
      for (const f of ['private.txt', 'fake.png']) { const r = await go('text', piece(flat('', read), box('', read), { use: 'artlux/image-file@1', set: { File: `assets/${f}` } })); clean(r); assert.match(J(r), /not given to a test/); }
    });
    await step('a page that lies over its port gives no long text and no bytes', async () => {
      const lie = `const P = MessagePort.prototype.postMessage; MessagePort.prototype.postMessage = function (m, ...a) { if (m && m.kind === 'drawn') { m = { ...m, waiting: [], problems: Array.from({ length: 300 }, (_, i) => ({ level: 'error', text: i + ' L'.repeat(9000) })) }; } if (m && m.kind === 'previews') m = { ...m, png: 'SECRET', text: 'SECRET' }; return P.call(this, m, ...a); };`;
      const r = await go('lies', piece(flat(lie), box(lie))); clean(r); assert.ok(J(r.problems).length < 8000 && r.text.length <= 40_000, `${J(r.problems).length} ${r.text.length}`); return `${J(r.problems).length} letters`;
    });
    await step('a loop in one of the frames is ended, and the next one is played', async () => { const r = await go('loop', piece(flat('', 'setTimeout(() => { for (;;) {} }, 200);'), box())); assert.ok(r.ms < 40_000, `${r.ms}`); assert.ok(r.refused, J(r.problems)); assert.deepEqual([r.open, r.pages], [0, 0]); const n = await go('after', piece(flat(), box())); clean(n); drawn(n); return `${r.ms} ms: ${r.refused}`; });
  } finally {
    if (p.connected) p.send({ id: 0, quit: true });
    await Promise.race([new Promise(q => p.once('exit', q)), new Promise(q => setTimeout(q, 5000))]); if (p.exitCode === null) p.kill();
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
  console.log(failed ? `${failed} BAD` : 'all good'); process.exit(failed ? 1 : 0);
}
main().catch(e => { console.error(e); process.exit(1); });
