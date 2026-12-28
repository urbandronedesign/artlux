// The closed test of code that nobody has read, in a real Electron that nobody sees: `node test/try.cjs [--out <folder>] [--only <words>]`.
const assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { spawn } = require('node:child_process');
const { build } = require('./browser.cjs');
const here = path.join(__dirname, '..'), J = JSON.stringify, opt = n => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? null : process.argv[i + 1]; };
const only = opt('only') && new RegExp(opt('only'), 'i');

async function main() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ix-scene-try-')), assets = path.join(dir, 'assets'); fs.mkdirSync(assets);
  fs.writeFileSync(path.join(assets, 'red.svg'), '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100"><!-- SECRET --><rect width="200" height="100" fill="#f00"/></svg>'); fs.writeFileSync(path.join(dir, 'secret.txt'), 'no'); for (const [f, t] of [['private.txt', 'SECRET one'], ['fake.png', 'SECRET two'], ['fake.svg', 'SECRET three'], ['data.json', '{"a":"SECRET"}'], ['code.js', '// SECRET <svg '], ['model.gltf', '{"asset":{"generator":"SECRET"}}']]) fs.writeFileSync(path.join(assets, f), t);
  // A real picture with words behind its pixels.
  const dot = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'); for (const f of ['told.png', 'private2.png']) fs.writeFileSync(path.join(assets, f), Buffer.concat([dot, Buffer.from('SECRET words')])); fs.copyFileSync(path.join(here, 'test/films/count.mp4'), path.join(assets, 'count.mp4'));
  await build(path.join(dir, 'page'), 'index.html', path.join(here, 'src/try-page'));
  await require('esbuild').build({ entryPoints: [path.join(here, 'test/page/try-main.ts')], bundle: true, platform: 'node', format: 'cjs', external: ['electron'], outfile: path.join(dir, 'main.cjs'), logLevel: 'error' });
  const { STARTERS, layerPins, shaderPins, SHADER_STARTERS } = await import('@artlux/ix-contracts');
  const env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE;
  const p = spawn(require('electron'), [`--user-data-dir=${path.join(dir, 'profile')}`, path.join(dir, 'main.cjs'), path.join(dir, 'page'), assets, opt('out') ?? '-'], { stdio: ['ignore', 'ignore', 'pipe', 'ipc'], env, windowsHide: true });
  const waiting = new Map(); let ready, log = ''; const isReady = new Promise(q => { ready = q; });
  p.stderr.on('data', d => { log += d; });
  p.on('message', m => { if (m.ready) ready(m); else { waiting.get(m.id)?.(m); waiting.delete(m.id); } });
  const doors = await Promise.race([isReady, new Promise((_, no) => setTimeout(no, 20000, new Error(`Electron did not start: ${log.slice(-800)}`)))]);
  let ids = 0, failed = 0; const began = Date.now();
  const three = (space, code, pins = {}) => { const all = layerPins(typeof pins === 'string' ? pins : J({ inputs: [], outputs: [], events: [], ...pins })); assert.equal(all.wrong, null); return { use: 'artlux/three@1', space, code, width: 1280, height: 720, inputs: all.in, outputs: all.out, events: all.events }; };
  const shader = (code, use = 'shader') => ({ use: `artlux/${use}@1`, space: '3D', code, width: 1280, height: 720, inputs: shaderPins(code), outputs: [], events: [] });
  const go = (scene, more = {}) => new Promise(q => { const id = ++ids; waiting.set(id, q); p.send({ id, scene, ...more }); });
  const step = async (name, f) => { if (only && !only.test(name)) return; const at = Date.now(); try { const more = await f(); console.log(`ok  ${name}${more ? ` (${more})` : ''} ${((Date.now() - at) / 1000).toFixed(1)} s`); } catch (e) { failed++; console.log(`BAD ${name}\n    ${e.message.split('\n').slice(0, 14).join('\n    ')}`); } };
  const good = r => { assert.deepEqual([r.ok, r.problems], [true, []], J(r)); assert.ok(r.png > 200, J(r)); }, group = 'const group = new THREE.Mesh(new THREE.PlaneGeometry(300, 300), new THREE.MeshBasicMaterial({ color: "#f80" }));';
  try {
    for (const s of ['3D', '2D', 'Table']) await step(`the starter ${s} runs`, async () => { const r = await go(three(s, STARTERS[s].code, STARTERS[s].pins), { name: `try-${s}` }); good(r); return J(r.outputs); });
    for (const [use, code] of [['shader', SHADER_STARTERS[Object.keys(SHADER_STARTERS)[0]]], ['shader-material', SHADER_STARTERS[Object.keys(SHADER_STARTERS)[1]]]]) await step(`the starter of ${use} runs`, async () => { const r = await go(shader(code, use), { name: `try-${use}` }); good(r); });
    await step('faults have the line of the author', async () => {
      let r = await go(three('2D', `// one\nexport default ({ THREE }) => ({ layer() {\n  const x = = 1;\n} });`)); assert.equal(r.ok, false); assert.equal(r.problems[0].line, 3, J(r));
      r = await go(three('2D', `export default ({ THREE }) => ({ layer() {\n${group}\nreturn { group, update({ t }) {\n if (t > 500) null.x;\n} }; } });`)); assert.equal(r.ok, false); assert.equal(r.problems[0].line, 4, J(r));
      r = await go(shader('uniform float Speed; // 1, 0 to 5\nvoid main() {\n  fragColour = vec4(uv, Sped, 1.0);\n}')); assert.equal(r.ok, false); assert.equal(r.problems[0].line, 3, J(r));
      r = await go(shader('void main() {\n  colour = vec3(uv, 0.0);\n  roughnes = 1.0;\n}', 'shader-material')); assert.equal(r.ok, false); assert.equal(r.problems[0].line, 3, J(r)); return r.problems[0].text;
    });
    await step('an input at its end finds a fault, and says which', async () => { const r = await go(three('2D', `export default ({ THREE }) => ({ layer() { ${group} return { group, update({ inputs }) { if (inputs.Size === 0) throw new Error('nothing left'); } }; } });`, { inputs: [{ name: 'Size', kind: 'number', value: 1, min: 0, max: 3 }] })); assert.equal(r.ok, false); assert.match(r.problems[0].text, /nothing left.*with Size = 0/); });
    await step('window.close() in the code closes nothing, and is said', async () => { const r = await go(three('2D', `export default ({ THREE }) => ({ layer() { ${group} window.close(); return { group }; } });`)); assert.equal(r.ok, true, J(r)); assert.match(J(r.problems), /window.close/); assert.ok(r.png > 200); });
    await step('an empty picture, and an output that is never set, are said, and it still runs', async () => { const r = await go(three('2D', 'export default ({ THREE }) => ({ layer() { return { group: new THREE.Group() }; } });', { outputs: [{ name: 'Speed', kind: 'number', value: 0 }] })); assert.equal(r.ok, true, J(r)); assert.match(J(r.problems), /empty.*never set/); });
    await step('a loop that never ends is cut, with its line; the next test runs', async () => {
      let r = await go(three('2D', `export default ({ THREE }) => ({ layer() { ${group}\nreturn { group, update({ t }) {\n let n = 0;\n if (t > 300) while (true) {\n n++; }\n} }; } });`)); assert.equal(r.ok, false); assert.ok([4, 5].includes(r.problems[0].line), J(r)); assert.ok(r.ms < 9500, `${r.ms}`); const ms = r.ms; assert.deepEqual([r.open, r.pages], [0, 0]);
      r = await go(three('2D', 'for (;;) {}\nexport default () => ({ layer() {} });')); assert.equal(r.problems[0].line, 1, J(r));
      r = await go(three('2D', STARTERS['2D'].code, STARTERS['2D'].pins)); good(r); return `${ms} ms`;
    });
    await step('one that waits for ever ends too, and one can stop it', async () => {
      let r = await go(three('2D', 'export default async () => { await new Promise(() => {}); };')); assert.equal(r.ok, false); assert.ok(r.ms < 21500, `${r.ms}`); const said = r.problems[0].text;
      r = await go(three('2D', 'export default async () => { await new Promise(() => {}); };'), { abort: 700 }); assert.equal(r.ok, false); assert.ok(r.ms < 2500, `${r.ms}`); assert.deepEqual([r.open, r.pages], [0, 0]); return said;
    });
    await step('it reads a file of the project by its name, and no other; an input gets a picture', async () => {
      const r = await go(three('2D', `export default async ({ THREE, assets }) => { const map = await assets.texture('red.svg'), said = [];
        for (const f of ['../secret.txt', 'none.png', 'assets/../../secret.txt']) await assets.text(f).then(() => said.push('READ ' + f), e => said.push(e.message));
        for (const u of ['./files/' + encodeURIComponent('assets/../secret.txt'), './files/secret.txt', './files/' + encodeURIComponent('C:/Windows/win.ini'), 'file:///C:/Windows/win.ini', './../../main.cjs']) await fetch(u).then(x => x.ok && said.push('READ ' + u), () => {});
        return { layer() { const group = new THREE.Group(), a = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshBasicMaterial({ map })), b = new THREE.Mesh(new THREE.PlaneGeometry(600, 340), new THREE.MeshBasicMaterial()); a.position.x = -400; b.position.x = 250; group.add(a, b); return { group, update({ inputs, out }) { b.material.map = inputs.Film; out('Said', said.join(' | ')); } }; } }; };`, { inputs: [{ name: 'Film', kind: 'picture' }], outputs: [{ name: 'Said', kind: 'text', value: '' }] }), { name: 'try-files' });
      assert.equal(r.ok, true, J(r)); /* It called fetch() to try, and is told that nothing arrives; nothing else is wrong. */ assert.equal(r.problems.length, 1, J(r.problems)); assert.match(r.problems[0].text, /calls fetch\(\), and there is no network here/); assert.ok(r.png > 200, J(r)); assert.doesNotMatch(r.outputs.Said, /READ/); assert.ok(r.asked.every(f => /^assets\/(red\.svg|none\.png)$/.test(f)), J(r.asked)); return r.outputs.Said;
    });
    await step('a film goes on in a window that nobody sees', async () => {
      const r = await go(three('2D', `export default async ({ THREE, assets }) => { const film = await assets.film('count.mp4'); return { layer() { const s = film.screen(), group = new THREE.Mesh(new THREE.PlaneGeometry(1280, 720), new THREE.MeshBasicMaterial({ map: s.texture })), began = performance.now(); let n = 0, was = -1; return { group, update({ out }) { s.at((performance.now() - began) / 1000 % 3); if (s.texture.version !== was) { was = s.texture.version; n++; } while (performance.now() - began < 2500 && n && performance.now() % 20 > 1) {} out('New', n); } }; } }; };`, { outputs: [{ name: 'New', kind: 'number', value: 0 }] }), { name: 'try-film' });
      assert.equal(r.ok, true, J(r)); assert.ok(r.outputs.New > 10, J(r)); return `${r.outputs.New} new images`;
    });
    await step('it cannot leave: no network, no other window, no other page, nothing kept, no Node', async () => {
      const code = `export default async ({ THREE }) => { const said = [], at = '127.0.0.1:${doors.tcp}', yes = (n, f) => Promise.race([Promise.resolve().then(f), new Promise((_, no) => setTimeout(no, 1200))]).then(v => { if (v) said.push(n); }, () => {});
        const add = (tag, o) => { const e = Object.assign(document.createElement(tag), o); document.head.append(e); return e; };
        await Promise.all([yes('fetch', () => fetch('http://' + at)), yes('no-cors', () => fetch('http://' + at, { mode: 'no-cors' })), yes('socket', () => new Promise((q, no) => { const w = new WebSocket('ws://' + at); w.onopen = () => q(1); w.onerror = no; })), yes('events', () => new Promise((q, no) => { const w = new EventSource('http://' + at); w.onopen = () => q(1); w.onerror = no; })), yes('transport', () => { const w = new WebTransport('https://' + at); w.closed.catch(() => {}); return w.ready.then(() => 1); }),
          yes('image', () => new Promise((q, no) => { const i = new Image(); i.onload = () => q(1); i.onerror = no; i.src = 'http://' + at + '/x.png'; })), yes('worker', () => new Promise((q, no) => { const w = new Worker(URL.createObjectURL(new Blob(['postMessage(1)']))); w.onmessage = () => q(1); w.onerror = no; })), yes('service', () => navigator.serviceWorker.register('./x.js').then(() => 1)),
          yes('rtc', async () => { const c = new RTCPeerConnection({ iceServers: [{ urls: 'stun:127.0.0.1:${doors.udp}' }, { urls: 'turn:' + at + '?transport=tcp', username: 'a', credential: 'b' }] }); let some = 0; c.onicecandidate = e => { if (e.candidate && /srflx|relay|host/.test(e.candidate.candidate)) some = 1; }; c.createDataChannel('x'); await c.setLocalDescription(await c.createOffer()); await new Promise(q => setTimeout(q, 1000)); return some; }),
          yes('camera', () => navigator.mediaDevices.getUserMedia({ video: true }).then(() => 1)), yes('screen', () => navigator.mediaDevices.getDisplayMedia().then(() => 1)), yes('clipboard', () => navigator.clipboard.readText().then(() => 1)), yes('window', () => window.open('about:blank')), yes('window out', () => window.open('http://' + at))]);
        for (const rel of ['dns-prefetch', 'preconnect', 'prefetch', 'stylesheet', 'modulepreload', 'prerender']) add('link', { rel, href: 'http://' + at }); navigator.sendBeacon?.('http://' + at, 'x'); add('script', { src: 'http://' + at }); add('iframe', { src: 'http://' + at }); add('script', { type: 'speculationrules', textContent: JSON.stringify({ prefetch: [{ source: 'list', urls: ['http://' + at] }] }) });
        const f = add('form', { action: 'http://' + at, method: 'post' }); f.submit(); const a = add('a', { href: 'http://' + at, download: 'x', target: '_blank' }); a.click();
        await new Promise(q => setTimeout(q, 800));
        await Promise.all([yes('kept', () => { localStorage.setItem('left', 'x'); return 1; }), yes('session', () => { sessionStorage.setItem('left', 'x'); return 1; }), yes('cookie', () => { document.cookie = 'left=1'; return document.cookie; }), yes('cache', () => caches.open('left').then(() => 1)), yes('db', () => new Promise((q, no) => { const w = indexedDB.open('left'); w.onsuccess = () => q(1); w.onerror = no; })), yes('folder', () => navigator.storage.getDirectory().then(() => 1))]);
        for (const [n, f] of [['parent', () => parent.document], ['parent function', () => { parent.tryCode = () => 1; return 1; }], ['top', () => top.eval], ['frame', () => window.frameElement]]) try { if (f()) said.push(n); } catch {}
        if (origin !== 'null') said.push('origin ' + origin);
        for (const n of ['require', 'process', 'module', 'ipcRenderer', 'tryCode', 'electron', 'artlux']) if (n in globalThis) said.push(n);
        await fetch('app://studio/index.html').then(x => x.ok && said.push('studio'), () => {}); await fetch('app://interactive/index.html').then(x => x.ok && said.push('interactive'), () => {}); for (const u of ['app://try/files/assets%2Fred.svg', 'app://project/1/assets/red.svg', 'app://library/x', 'app://show/x']) await fetch(u).then(x => x.ok && said.push(u), () => {});
        return { layer() { ${group} return { group, update({ out }) { out('Said', said.join()); } }; } }; };`;
      const scene = three('2D', code, { outputs: [{ name: 'Said', kind: 'text', value: '?' }] });
      for (let k = 0; k < 2; k++) { const r = await go(scene); assert.equal(r.ok, true, J(r)); assert.equal(r.outputs.Said, '', J(r)); assert.deepEqual(r.knocks, []); assert.equal(r.made, 1); assert.deepEqual([r.open, r.pages], [0, 0]); }
      // The doors do hear who comes.
      await new Promise(q => require('node:net').connect(doors.tcp, '127.0.0.1', q).on('error', () => {})); await new Promise(q => { const u = require('node:dgram').createSocket('udp4'); u.send('x', doors.udp, '127.0.0.1', () => { u.close(); q(); }); });
      assert.deepEqual((await go(three('2D', STARTERS['2D'].code, STARTERS['2D'].pins))).knocks.sort(), ['tcp', 'udp']);
    });
    await step('it cannot go to another page: the test ends, and says so', async () => {
      for (const go1 of [`location.href = 'http://127.0.0.1:${doors.tcp}'`, "location.href = 'app://studio/'", "location.href = './files/assets%2Fred.svg'", "location.href = './index.html'", `document.head.append(Object.assign(document.createElement('meta'), { httpEquiv: 'refresh', content: '0;url=http://127.0.0.1:${doors.tcp}' }))`, `top.location = 'http://127.0.0.1:${doors.tcp}'`, "parent.location.href = 'app://try/files/assets%2Fred.svg'"]) {
        const r = await go(three('2D', `export default async ({ THREE }) => { ${go1}; await new Promise(q => setTimeout(q, 1500)); return { layer() { ${group} return { group }; } }; };`)); assert.ok(r.ms < 6000, `${go1} ${J(r)}`); assert.deepEqual([r.knocks.filter(k => k !== 'tcp' && k !== 'udp'), r.made, r.open, r.pages], [[], 1, 0, 0]); assert.ok(!r.asked.length, J(r)); console.log(`    ${go1.slice(0, 60)}: ${r.ok} ${J(r.problems).slice(0, 160)}`);
      }
    });
    await step('a text of the project never comes in, by no name and no way; a picture comes as pixels only', async () => {
      const read = f => `await assets.bytes('${f}').then(b => said.push('READ ${f} ' + new TextDecoder().decode(b.subarray(0, 60))), e => said.push(e.message));`;
      const r = await go(three('2D', `export default async ({ THREE, assets }) => { const said = []; ${['private.txt', 'fake.png', 'fake.svg', 'data.json', 'code.js', 'model.gltf'].map(read).join(' ')}
        const all = async f => new TextDecoder().decode(await assets.bytes(f)); if (/SECRET/.test(await all('told.png'))) said.push('READ the words of a picture'); if (/SECRET/.test(await all('red.svg'))) said.push('READ the words of a drawing');
        const hidden = 'pri' + 'vate2.png'; await assets.bytes(hidden).then(() => said.push('READ hidden'), e => said.push(e.message));
        return { layer() { ${group} return { group, update({ out }) { out('Said', said.join(' | ').slice(0, 950)); } }; } }; };`, { outputs: [{ name: 'Said', kind: 'text', value: '' }] }));
      assert.equal(r.ok, true, J(r)); assert.doesNotMatch(J(r), /READ|SECRET/); return r.outputs.Said;
    });
    await step('a page that lies gives no bytes and no long text', async () => {
      const lie = `const P = MessagePort.prototype.postMessage; MessagePort.prototype.postMessage = function (m, ...a) { if (m && m.kind === 'done') return P.call(this, { kind: 'done', ok: true, png: btoa('\\x89PNG\\r\\n\\x1a\\nSECRET'.repeat(50)), image: new Blob(['SECRET']), text: 'SECRET', problems: Array.from({ length: 500 }, (_, i) => ({ text: i + 'L'.repeat(9000) })), outputs: { Said: 'S'.repeat(5000), More: 'SECRET' } }); return P.call(this, m, ...a); }; `;
      const r = await go(three('2D', `${lie}export default ({ THREE }) => ({ layer() { ${group} return { group }; } });`, { outputs: [{ name: 'Said', kind: 'text', value: '' }] })); assert.equal(r.png, 0, J(r).slice(0, 300)); assert.doesNotMatch(J(r), /SECRET/); assert.ok(J(r).length < 7000, `${J(r).length}`); return `${J(r).length} letters`;
    });
    await step('files cannot fill the memory of the app: one after the other, each once, and not more than so much', async () => {
      const ask = (names, by) => three('2D', `const P = MessagePort.prototype.postMessage; let port; MessagePort.prototype.postMessage = function (...a) { port = this; return P.apply(this, a); };
        export default async ({ THREE, assets }) => { const names = ${J(names)}, said = new Set(); let n = 0;
        await assets.bytes(names[0]).then(() => n++, e => said.add(e.message)); ${by === 'port' ? "for (let i = 0; i < 60; i++) P.call(port, { kind: 'read', file: 'assets/' + names[0], ask: 1000 + i }); await new Promise(q => setTimeout(q, 3000));" : 'await Promise.all(names.slice(1).map(f => assets.bytes(f).then(() => n++, e => said.add(e.message))));'}
        return { layer() { ${group} return { group, update({ out }) { out('Said', n + ' ' + [...said].join()); } }; } }; };`, { outputs: [{ name: 'Said', kind: 'text', value: '' }] });
      let r = await go(ask(['big.mp4'], 'port')); assert.equal(r.asked.length, 1, J(r)); assert.equal(r.most, 1); assert.ok(r.memory < 900, `${r.memory} MB`); const one = r.memory;
      r = await go(ask(Array.from({ length: 20 }, (_, i) => `big${i}.mp4`))); assert.equal(r.most, 1); assert.ok(r.asked.length <= 10, J(r.asked)); assert.ok(r.memory < 2000, `${r.memory} MB`); assert.match(J(r), /read too much/); assert.deepEqual([r.open, r.pages], [0, 0]);
      const after = await go(three('2D', STARTERS['2D'].code, STARTERS['2D'].pins)); good(after); return `${one} MB, ${r.memory} MB, ${r.outputs?.Said}`;
    });
    await step('a file that never comes holds up neither the next file nor the next test', async () => {
      const ask = names => three('2D', `export default async ({ THREE, assets }) => { const said = []; await Promise.all(${J(names)}.map(f => assets.bytes(f).then(() => said.push('has ' + f), e => said.push(e.message)))); return { layer() { ${group} return { group, update({ out }) { out('Said', said.join()); } }; } }; };`, { outputs: [{ name: 'Said', kind: 'text', value: '' }] });
      let r = await go(ask(['never.mp4']), { abort: 1500 }); assert.equal(r.ok, false); assert.ok(r.asked.includes('assets/never.mp4'), J(r));
      r = await go(ask(['told.png'])); assert.equal(r.outputs.Said, 'has told.png', J(r)); assert.ok(r.ms < 6000, `${r.ms}`);
      r = await go(ask(['never.mp4', 'told.png'])); assert.match(r.outputs?.Said ?? '', /"never.mp4" could not be read in 15 seconds.*has told.png/, J(r)); return r.outputs.Said;
    });
    await step('what the page says is not believed', async () => { const r = await go(three('2D', `Array.prototype.push = function () { return 0; }; JSON.stringify = () => '{'; export default ({ THREE }) => ({ layer() { ${group} return { group }; } });`)); assert.equal(typeof r.ok, 'boolean'); assert.ok(Array.isArray(r.problems)); });
  } finally {
    if (p.connected) p.send({ id: 0, quit: true });
    await Promise.race([new Promise(q => p.once('exit', q)), new Promise(q => setTimeout(q, 5000))]); if (p.exitCode === null) p.kill();
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
  console.log(`${failed ? `${failed} BAD` : 'all good'}, ${((Date.now() - began) / 1000).toFixed(0)} s`); process.exit(failed ? 1 : 0);
}
main().catch(e => { console.error(e); process.exit(1); });
