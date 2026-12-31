// An assistant in the real app, hidden: a client of MCP over HTTP on one side, the author with the mouse on the other. node tests/interactive/assistant.cjs [--no-build]
// IX_CLAUDE=<claude.exe>: also the real Claude Code connects, with settings of its own in the temporary folder. IX_SHOTS=<folder> keeps pictures.
process.env.IX_OUT ??= 'dist/interactive-test-assistant';
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), http = require('node:http'), assert = require('node:assert/strict'), { spawnSync } = require('node:child_process');
const { build, launch, killAll, until, wait } = require('./app-driver.cjs');
const tmp = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'ix-assistant-app-'))), profile = path.join(tmp, 'profile'), file = path.join(profile, 'assistant.json');
const shot = (a, name) => a.shot(process.env.IX_SHOTS && path.join(process.env.IX_SHOTS, `assistant-${name}.png`));
let a = null, done = 0, id = 0;
async function step(name, f) { const t = Date.now(); try { await f(); } catch (e) { e.message = `${name}: ${e.message}`; if (a) { await Promise.race([shot(a, 'FAILED').catch(() => {}), wait(2000)]); console.error(a.errors, a.log()); } throw e; } done++; console.log(`ok  ${name} (${((Date.now() - t) / 1000).toFixed(1)} s)`); }
/** Never the port of the app itself: whoever runs this may have it open. */
const freePort = () => new Promise(r => { const s = http.createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => r(port)); }); });
const says = () => a.text('.bt.assistant'), panel = () => a.page.evaluate(() => document.querySelector('#assistant-panel').matches(':popover-open'));
const show = async on => { if (await panel() !== on) await a.page.click('.bt.assistant'); await until(on ? 'the panel' : 'no panel', async () => (await panel()) === on); };
/** The switch, as a person does it: open the panel, click, close it. */
const turn = async (on, word) => { await show(true); await a.page.click('#assistant-panel .switch input'); await until(word, async () => (await says()) === word); await show(false); };
/** As Claude Code finds it: the port in its settings, the key in the file it is told of. */
const door = () => { const { port } = JSON.parse(fs.readFileSync(file, 'utf8')); return { port, key: JSON.parse(fs.readFileSync(path.join(profile, `claude-key-${port}.json`), 'utf8')).Authorization.slice(7) }; };
const keys = () => fs.readdirSync(profile).filter(f => f.startsWith('claude-key'));
const post = (method, params = {}, more = {}) => new Promise((res, rej) => { const { key, port } = door(), q = http.request({ host: '127.0.0.1', port, method: 'POST', path: '/mcp', agent: false, headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', ...more } }, r => { let t = ''; r.setEncoding('utf8').on('data', d => { t += d; }).on('end', () => res({ status: r.statusCode, body: t ? JSON.parse(t) : null })); }); q.on('error', rej); q.end(JSON.stringify({ jsonrpc: '2.0', id: ++id, method, params })); });
const use = async (name, args = {}) => { const r = await post('tools/call', { name, arguments: args }); assert.equal(r.status, 200); assert.equal(r.body.result.isError, false, r.body.result.content[0].text); return r.body.result.content[0].text; };
const rev = async () => /rev (\w+)/.exec(await use('look'))[1];
const nodes = () => a.page.evaluate(() => [...document.querySelectorAll('.cv [data-n]')].map(e => e.dataset.n).sort());
/** The buttons sleep for a second when a proposal has just come. */
const awake = () => until('the buttons are awake', () => a.page.evaluate(() => { const b = [...document.querySelectorAll('.assistant-line button')]; return b.length > 1 && b.every(x => !x.disabled); }));
const add = async (n, why) => use('edit', { rev: await rev(), why, edits: [{ do: 'addNode', graph: 'root', id: n, node: { use: 'artlux/lfo@1', name: n } }] });

(async () => {
  if (!process.argv.includes('--no-build')) build();
  fs.mkdirSync(profile, { recursive: true }); fs.writeFileSync(file, JSON.stringify({ port: await freePort() }));
  a = await launch(profile);
  await step('off at the start: no port, no key', async () => {
    await a.see('.start'); await a.menu('new'); await a.button('With a table'); await a.see('.bt.assistant'); assert.equal(await says(), 'Assistant'); assert.equal(await a.has('.assistant-line'), false); assert.ok(!fs.readFileSync(file, 'utf8').includes('key')); assert.equal(await panel(), false);
  });
  await step('the panel: one switch, and it listens, on this PC only; what each program needs', async () => {
    await show(true); await shot(a, 'off'); await a.page.click('#assistant-panel .switch input'); await until('on', async () => (await says()) === 'Assistant: on'); await shot(a, 'on');
    const t = await a.text('#assistant-panel'); for (const w of ['LlmOnLan', 'Open WebUI', 'Claude Code', 'Other', 'New key', 'Open with the app', 'Nothing changes before you accept it']) assert.ok(t.includes(w), w);
    assert.equal(await a.page.evaluate(() => document.querySelector('#assistant-panel .port').value), String(door().port));
    assert.ok(!(await a.page.content()).includes(door().key), 'the window does not know the key');
    assert.equal((await post('ping', {}, { Origin: 'https://evil.example' })).status, 403); assert.equal((await post('ping', {}, { Authorization: 'Bearer no' })).status, 401); assert.equal(await says(), 'Assistant: on');
    // From inside a page of a browser: the app's own window is one.
    assert.equal(await a.page.evaluate(p => fetch(`http://127.0.0.1:${p}/mcp`, { method: 'POST', body: '{}' }).then(r => r.status, () => 'no'), door().port), 'no'); a.errors.length = 0;
    // Copied: said, with what to do next. (A hidden run leaves the clipboard of the person alone.)
    const click = k => a.page.evaluate(k => { const b = [...document.querySelectorAll('#assistant-panel li')].find(l => l.querySelector('b').textContent === k).querySelector('button'); b.click(); }, k);
    for (const [k, hint] of [['LlmOnLan', /Preferences/], ['Open WebUI', /ID artlux, Auth Bearer/], ['Claude Code', /terminal/], ['Other', /The key is in it/]]) { await click(k); await until(k, async () => hint.test(await a.text('#assistant-panel li span'))); }
    await click('Open WebUI'); await until('hint', async () => /Bearer/.test(await a.text('#assistant-panel li span'))); await shot(a, 'copied');
  });
  await step('New key asks once more; another port; and a port that is taken says by whom', async () => {
    const was = door(), button = t => a.page.evaluate(t => { [...document.querySelectorAll('#assistant-panel button')].find(b => b.textContent === t).click(); }, t);
    await button('New key'); await wait(100); assert.equal(door().key, was.key, 'one click does nothing'); await button('Replace the key?'); await until('a new key', () => { try { return door().key !== was.key; } catch { return false; } }); assert.equal((await post('ping', {}, { Authorization: `Bearer ${was.key}` })).status, 401);
    const type = async v => { await a.page.click('#assistant-panel .port', { count: 3 }); await a.page.keyboard.type(String(v)); await a.page.keyboard.press('Enter'); };
    const thief = http.createServer(); const taken = await new Promise(r => thief.listen(0, '127.0.0.1', () => r(thief.address().port)));
    await type(taken); await until('told', async () => /is used by node\.exe/.test(await a.text('#assistant-panel [role=alert]'))); assert.equal(await says(), 'Assistant'); await shot(a, 'taken');
    const next = await freePort(); await type(next); await until('on again', async () => (await says()) === 'Assistant: on'); assert.equal(door().port, next); thief.close(); assert.equal(await a.has('#assistant-panel [role=alert]'), false);
    await type(80); await wait(100); assert.equal(door().port, next); await show(false);
  });
  await step('look, check, a visit', async () => {
    assert.match(await use('look'), /Piece "Untitled"/); await until('connected', async () => (await says()) === 'Assistant: connected'); assert.match(await use('simulate', { script: [{ wait: 600 }] }), /Simulated/); assert.match(await use('now'), /## channels/);
  });
  await step('code is tried in a closed page: a picture, the line of a fault, a loop that never ends; and nothing of it stays', async () => {
    const pages = () => a.main.run(`electron.webContents.getAllWebContents().filter(c => c.getURL().startsWith('app://try')).length`), before = await nodes();
    const code = body => `export default function make({ THREE, stage }) {\n  return { layer() {\n    const group = new THREE.Group(), box = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xff8000 }));\n    const camera = new THREE.PerspectiveCamera(45, stage.width / stage.height, 0.1, 100); camera.position.z = 4; group.add(box);\n    ${body}\n    return { group, camera, update({ t }) { box.rotation.y = t / 1000; } };\n  } };\n}`;
    const tried = async c => (await post('tools/call', { name: 'try_code', arguments: { code: c } })).body.result, text = r => r.content.filter(c => c.type === 'text').map(c => c.text).join('\n');
    const good = await tried(code('')); assert.match(text(good), /IT RUNS/); const png = good.content.find(c => c.type === 'image'); assert.ok(png && png.data.length > 400, 'a picture'); if (process.env.IX_SHOTS) fs.writeFileSync(path.join(process.env.IX_SHOTS, 'tried.png'), Buffer.from(png.data, 'base64'));
    assert.match(text(await tried(code('nothing.at.all();'))), /DOES NOT RUN[^]*line 5/); const t = Date.now(); assert.match(text(await tried(code('for (;;);'))), /never/); assert.ok(Date.now() - t < 15000);
    await until('the page is gone', async () => (await pages()) === 0); assert.deepEqual(await nodes(), before); assert.equal(await a.has('.assistant-line'), false);
  });
  await step('the program is called as it calls itself, as plain text', async () => {
    await post('initialize', { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: '<i>LlmOnLan</i>', version: '1' } }); await until('its name', async () => (await says()) === '<i>LlmOnLan</i>: connected');
    await add('named', 'Hello'); await a.see('.assistant-line'); assert.match(await a.text('.assistant-line'), /<i>LlmOnLan<\/i> proposes: Hello/); await awake(); await a.button('Refuse'); await until('gone', async () => !(await a.has('.assistant-line')));
  });
  await step('a proposal: Show, Accept, one step of undo', async () => {
    const before = await nodes(), title = await a.title();
    assert.match(await add('wave', 'A slow <b>wave</b>'), /PROPOSED, not done/); await a.see('.assistant-line'); assert.match(await a.text('.assistant-line'), /A slow <b>wave<\/b>.*1 new/); assert.deepEqual(await nodes(), before); assert.equal(await a.title(), title, 'nothing is unsaved');
    await a.page.click('button[title^="The piece as it would be"]'); await a.see('.n.proposed[data-n="wave"]'); await shot(a, 'show');
    // Only to look at: a drag moves nothing.
    await a.drag('[data-n="wave"] > .h .nm', 60, 40); assert.equal(await a.title(), title);
    await a.page.click('button[title^="The piece as it would be"]'); await until('back', async () => !(await nodes()).includes('wave'));
    await awake(); await a.button('Accept'); await a.see('[data-n="wave"]'); assert.equal(await a.has('.proposed'), false); assert.equal(await a.has('.assistant-line'), false); await a.titled(/^●/); assert.match(await use('look'), /accepted your proposal/);
    await a.menu('undo'); await until('undone', async () => !(await nodes()).includes('wave')); await until('saved again', async () => (await a.title()) === title);
    await a.menu('redo'); await a.see('[data-n="wave"]');
  });
  await step('accepted is not saved yet, and one sees it; Ctrl+S brings it to the disk', async () => {
    const dir = path.join(tmp, 'Piece'), root = () => { try { return fs.readFileSync(path.join(dir, 'project.json'), 'utf8'); } catch { return ''; } }, key = async () => { await a.page.keyboard.down('Control'); await a.page.keyboard.press('s'); await a.page.keyboard.up('Control'); }, says = () => a.text('.saved');
    // The first time it asks for a folder.
    await a.folder(dir); await key(); await a.titled(/^Piece - /); await until('Saved', async () => (await says()) === 'Saved');
    await add('kept', 'For the disk'); await a.see('.assistant-line'); await awake(); assert.equal(await says(), 'Saved'); await a.button('Accept'); await a.see('[data-n="kept"]'); await until('it says so', async () => (await says()) === 'Not saved'); assert.doesNotMatch(root(), /"kept"/); await shot(a, 'not-saved');
    await key(); await until('on the disk', () => /"kept"/.test(root())); await until('Saved', async () => (await says()) === 'Saved'); await a.titled(/^Piece - /);
  });
  await step('work of the author during a proposal is kept', async () => {
    await add('second', 'Another'); await a.see('.assistant-line'); const at = () => a.page.evaluate(() => document.querySelector('[data-n="wave"]').style.left), was = await at();
    await a.drag('[data-n="wave"] > .h .nm', 130, 0); await until('moved', async () => (await at()) !== was); const now = await at();
    await awake(); await a.button('Accept'); await a.see('[data-n="second"]'); assert.equal(await at(), now);
    await a.menu('undo'); await until('undone', async () => !(await nodes()).includes('second')); assert.equal(await at(), now, 'and undo takes back only the proposal');
  });
  await step('Refuse, and the assistant hears it', async () => { await add('third', 'No good'); await a.see('.assistant-line'); await awake(); await a.button('Refuse'); await until('gone', async () => !(await a.has('.assistant-line'))); assert.match(await use('look'), /REFUSED/); assert.ok(!(await nodes()).includes('third')); });
  await step('the preview goes on while a long visit is tried', async () => {
    await a.page.evaluate(() => { window.gaps = []; let l = performance.now(); window.tick = setInterval(() => { const n = performance.now(); window.gaps.push(n - l); l = n; }, 10); });
    // The main process carries the images to the engine: it must not stand still either.
    await a.main.run('(globalThis.slow = 0, globalThis.lastT = performance.now(), globalThis.beat = setInterval(() => { const n = performance.now(); slow = Math.max(slow, n - lastT); lastT = n; }, 5), true)');
    await use('simulate', { script: Array.from({ length: 5 }, () => ({ wait: 120 })) });
    const slow = await a.main.run('(clearInterval(beat), slow)'), gap = await a.page.evaluate(() => { clearInterval(window.tick); return Math.max(...window.gaps); }); console.log(`    longest stop: main ${slow.toFixed(0)} ms, window ${gap.toFixed(0)} ms`); assert.ok(slow < 400);
  });
  await step('a second proposal does not slip under the hand', async () => {
    const at = () => a.page.evaluate(() => { const r = document.querySelector('.assistant-line .bt.yes').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
    await add('calm', 'A slow wave'); await a.see('.assistant-line'); await awake(); const [x, y] = await at();
    await use('edit', { rev: await rev(), why: 'Take out the wave', edits: [{ do: 'removeNode', graph: 'root', id: 'wave' }] }); await until('drawn', async () => /Take out the wave/.test(await a.text('.assistant-line')));
    assert.match(await a.text('.assistant-line'), /takes the place of the one before/); await a.page.mouse.click(x, y); const [x2, y2] = await at(); await a.page.mouse.click(x2, y2); await wait(200);
    const n = await nodes(); assert.ok(n.includes('wave') && !n.includes('calm')); await awake(); await a.button('Refuse'); await until('gone', async () => !(await a.has('.assistant-line')));
  });
  await step('Show draws the wires that go, and the line counts them', async () => {
    await use('edit', { rev: await rev(), why: 'Two that are wired', edits: [{ do: 'addNode', graph: 'root', id: 'one', node: { use: 'artlux/lfo@1' } }, { do: 'addNode', graph: 'root', id: 'two', node: { use: 'artlux/lfo@1' } }, { do: 'connect', graph: 'root', from: ['one', 'Phase'], to: ['two', 'Speed'] }] });
    await a.see('.assistant-line'); await awake(); assert.match(await a.text('.assistant-line'), /1 wire new/); await a.button('Accept'); await a.see('[data-n="two"]');
    await use('edit', { rev: await rev(), why: 'Apart again', edits: [{ do: 'disconnect', graph: 'root', from: ['one', 'Phase'], to: ['two', 'Speed'] }] }); await until('told', async () => /1 wire cut/.test(await a.text('.assistant-line')));
    await a.page.click('button[title^="The piece as it would be"]'); await until('the wire that goes', () => a.page.evaluate(() => document.querySelectorAll('path.w.cut').length === 1)); await shot(a, 'cut'); await awake(); await a.button('Refuse'); await until('gone', () => a.page.evaluate(() => !document.querySelector('path.w.cut')));
  });
  await step('off works at once while a heavy visit is tried, and on again the key is the same', async () => {
    const inner = Object.fromEntries(Array.from({ length: 100 }, (_, i) => [`n${i}`, { use: 'artlux/lfo@1' }])), outer = Object.fromEntries(Array.from({ length: 148 }, (_, i) => [`c${i}`, { use: 'block:in1' }])), was = door();
    const visit = use('simulate', { script: [{ wait: 600 }], edits: [{ do: 'addPart', as: 'block', part: { id: 'in1', graph: { nodes: inner } } }, { do: 'addPart', as: 'block', part: { id: 'out1', graph: { nodes: outer } } }, { do: 'addNode', graph: 'root', id: 'o1', node: { use: 'block:out1' } }] }).then(() => 'answered', () => 'cut');
    await wait(1500); const t = Date.now(); await turn(false, 'Assistant'); assert.equal(await visit, 'cut'); console.log(`    off after ${Date.now() - t} ms`); assert.ok(Date.now() - t < 1500); assert.deepEqual(keys(), []);
    await turn(true, 'Assistant: on'); assert.deepEqual(door(), was);
  });
  if (process.env.IX_CLAUDE) await step('the real Claude Code connects with the line that is copied, and again after a new key', async () => {
    const own = path.join(tmp, 'claude-settings'), env = { ...process.env, CLAUDE_CONFIG_DIR: own }; fs.mkdirSync(own);
    for (const k of Object.keys(env)) if (/^(CLAUDE_CODE|CLAUDECODE|ANTHROPIC)/.test(k)) delete env[k];
    const p = Object.keys(env).find(k => k.toLowerCase() === 'path'); env[p] = `${path.dirname(process.env.IX_CLAUDE)};${env[p]}`;
    const run = (...x) => { const r = spawnSync(process.env.IX_CLAUDE, x, { env, cwd: tmp, encoding: 'utf8', timeout: 60000, windowsHide: true }); return `${r.stdout}${r.stderr}`; };
    const line = `type "${path.join(profile, 'claude-code.json')}" | claude mcp add-json artlux-interactive -`, o = { env, cwd: tmp, encoding: 'utf8', timeout: 60000, windowsHide: true };
    for (const [name, r] of [['cmd', () => spawnSync('cmd.exe', ['/d', '/s', '/c', `"${line}"`], { ...o, windowsVerbatimArguments: true })], ['PowerShell', () => spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', line], o)]]) { run('mcp', 'remove', 'artlux-interactive'); const x = r(), t = `${x.stdout}${x.stderr}`.trim(); console.log(`    ${name}: ${t}`); assert.match(t, /Added/); }
    // The question if the folder can be trusted, which a person answers in the terminal.
    const settings = path.join(own, '.claude.json'), s = JSON.parse(fs.readFileSync(settings, 'utf8')); assert.ok(!JSON.stringify(s).includes(door().key)); for (const f of Object.values(s.projects)) f.hasTrustDialogAccepted = true; fs.writeFileSync(settings, JSON.stringify(s));
    const see = () => { const l = run('mcp', 'list'); console.log(`    ${l.trim().split('\n').at(-1)}`); assert.match(l, /artlux-interactive.*(Connected|✓|✔)/i); };
    see(); await turn(false, 'Assistant'); await turn(true, 'Assistant: on'); await show(true); for (const t of ['New key', 'Replace the key?']) await a.page.evaluate(t => { [...document.querySelectorAll('#assistant-panel button')].find(b => b.textContent === t).click(); }, t).then(() => wait(200)); await show(false); see();
  });
  await step('another piece, and off', async () => {
    await add('fourth', 'Late'); await a.see('.assistant-line'); await a.menu('example'); await a.button('Do not save'); await a.titled(/Autumn/); assert.equal(await a.has('.assistant-line'), false); assert.match(await use('look'), /did not answer the last proposal, "Late"/);
    await turn(false, 'Assistant'); assert.deepEqual(keys(), []);
  });
  await step('off again after a restart, with no key left; the app ends at once with somebody connected', async () => {
    assert.deepEqual(keys(), []); await turn(true, 'Assistant: on'); const was = door();
    const s = require('node:net').connect(was.port, '127.0.0.1'); s.on('error', () => {}); await wait(100); await a.close(); await a.end(); s.destroy(); assert.deepEqual(keys(), []);
    a = await launch(profile); await a.see('.start'); await a.menu('new'); await a.button('With a table'); await a.see('.bt.assistant'); assert.equal(await says(), 'Assistant');
    assert.deepEqual(a.errors, []);
  });
  await step('Open with the app: it is on after a restart, with the same key', async () => {
    await turn(true, 'Assistant: on'); await show(true); await a.page.evaluate(() => [...document.querySelectorAll('#assistant-panel .switch input')].at(-1).click()); await until('kept', () => JSON.parse(fs.readFileSync(file, 'utf8')).open === true); const was = door(); await a.close(); await a.end();
    a = await launch(profile); await a.see('.start'); await a.menu('new'); await a.button('With a table'); await until('on by itself', async () => (await says()) === 'Assistant: on'); assert.deepEqual(door(), was); assert.match(await use('look'), /Piece/); assert.deepEqual(a.errors, []);
  });
  console.log(`${done} steps`);
})().catch(e => { console.error(e); process.exitCode = 1; }).finally(async () => { await killAll(); fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); process.exit(); });
