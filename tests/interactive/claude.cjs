// Claude in the real app, hidden: a client of MCP over HTTP on one side, the author with the mouse on the other. node tests/interactive/claude.cjs [--no-build]
// IX_CLAUDE=<claude.exe>: also the real Claude Code connects, with settings of its own in the temporary folder. IX_SHOTS=<folder> keeps pictures.
process.env.IX_OUT ??= 'dist/interactive-test-claude';
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), http = require('node:http'), assert = require('node:assert/strict'), { spawnSync } = require('node:child_process');
const { build, launch, killAll, until, wait } = require('./app-driver.cjs');
const tmp = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'ix-claude-app-'))), profile = path.join(tmp, 'profile'), file = path.join(profile, 'claude.json');
const shot = (a, name) => a.shot(process.env.IX_SHOTS && path.join(process.env.IX_SHOTS, `claude-${name}.png`));
let a = null, done = 0, id = 0;
async function step(name, f) { const t = Date.now(); try { await f(); } catch (e) { e.message = `${name}: ${e.message}`; if (a) { await Promise.race([shot(a, 'FAILED').catch(() => {}), wait(2000)]); console.error(a.errors, a.log()); } throw e; } done++; console.log(`ok  ${name} (${((Date.now() - t) / 1000).toFixed(1)} s)`); }
/** As Claude Code finds it: the port in its settings, the key in the file it is told of. */
const door = () => { const { port } = JSON.parse(fs.readFileSync(file, 'utf8')); return { port, key: JSON.parse(fs.readFileSync(path.join(profile, `claude-key-${port}.json`), 'utf8')).Authorization.slice(7) }; };
const keys = () => fs.readdirSync(profile).filter(f => f.startsWith('claude-key'));
const post = (method, params = {}, more = {}) => new Promise((res, rej) => { const { key, port } = door(), q = http.request({ host: '127.0.0.1', port, method: 'POST', path: '/mcp', agent: false, headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', ...more } }, r => { let t = ''; r.setEncoding('utf8').on('data', d => { t += d; }).on('end', () => res({ status: r.statusCode, body: t ? JSON.parse(t) : null })); }); q.on('error', rej); q.end(JSON.stringify({ jsonrpc: '2.0', id: ++id, method, params })); });
const use = async (name, args = {}) => { const r = await post('tools/call', { name, arguments: args }); assert.equal(r.status, 200); assert.equal(r.body.result.isError, false, r.body.result.content[0].text); return r.body.result.content[0].text; };
const rev = async () => /rev (\w+)/.exec(await use('look'))[1];
const nodes = () => a.page.evaluate(() => [...document.querySelectorAll('.cv [data-n]')].map(e => e.dataset.n).sort());
/** The buttons sleep for a second when a proposal has just come. */
const awake = () => until('the buttons are awake', () => a.page.evaluate(() => { const b = [...document.querySelectorAll('.claude-line button')]; return b.length > 1 && b.every(x => !x.disabled); }));
const add = async (n, why) => use('edit', { rev: await rev(), why, edits: [{ do: 'addNode', graph: 'root', id: n, node: { use: 'artlux/lfo@1', name: n } }] });

(async () => {
  if (!process.argv.includes('--no-build')) build();
  a = await launch(profile);
  await step('off at the start: no port, no key', async () => {
    await a.see('.start'); await a.menu('new'); await a.see('.bt.claude'); assert.equal(await a.text('.bt.claude'), 'Claude'); assert.equal(await a.has('.claude-line'), false); assert.equal(fs.existsSync(file), false);
  });
  await step('one click: it listens, on this PC only, and says how to connect', async () => {
    await a.page.click('.bt.claude'); await until('on', async () => (await a.text('.bt.claude')) === 'Claude: on'); await a.see('.claude-line'); assert.match(await a.text('.claude-line'), /goes to Anthropic/); await shot(a, 'on');
    assert.ok(!(await a.page.content()).includes(door().key), 'the window does not know the key');
    assert.equal((await post('ping', {}, { Origin: 'https://evil.example' })).status, 403); assert.equal((await post('ping', {}, { Authorization: 'Bearer no' })).status, 401); assert.equal(await a.text('.bt.claude'), 'Claude: on');
    // From inside a page of a browser: the app's own window is one.
    assert.equal(await a.page.evaluate(p => fetch(`http://127.0.0.1:${p}/mcp`, { method: 'POST', body: '{}' }).then(r => r.status, () => 'no'), door().port), 'no'); a.errors.length = 0;
    await a.button('Copy the line'); await until('the line goes', async () => !(await a.has('.claude-line')));
  });
  await step('look, check, a visit', async () => {
    assert.match(await use('look'), /Piece "Untitled"/); await until('connected', async () => (await a.text('.bt.claude')) === 'Claude: connected'); assert.match(await use('simulate', { script: [{ wait: 600 }] }), /Simulated/); assert.match(await use('now'), /## channels/);
  });
  await step('a proposal: Show, Accept, one step of undo', async () => {
    const before = await nodes(), title = await a.title();
    assert.match(await add('wave', 'A slow <b>wave</b>'), /PROPOSED, not done/); await a.see('.claude-line'); assert.match(await a.text('.claude-line'), /A slow <b>wave<\/b>.*1 new/); assert.deepEqual(await nodes(), before); assert.equal(await a.title(), title, 'nothing is unsaved');
    await a.button('Show'); await a.see('.n.proposed[data-n="wave"]'); await shot(a, 'show');
    // Only to look at: a drag moves nothing.
    await a.drag('[data-n="wave"] > .h .nm', 60, 40); assert.equal(await a.title(), title);
    await a.button('Show'); await until('back', async () => !(await nodes()).includes('wave'));
    await awake(); await a.button('Accept'); await a.see('[data-n="wave"]'); assert.equal(await a.has('.proposed'), false); assert.equal(await a.has('.claude-line'), false); await a.titled(/^●/); assert.match(await use('look'), /accepted your proposal/);
    await a.menu('undo'); await until('undone', async () => !(await nodes()).includes('wave')); assert.equal(await a.title(), title);
    await a.menu('redo'); await a.see('[data-n="wave"]');
  });
  await step('accepted is not saved yet, and one sees it; Ctrl+S brings it to the disk', async () => {
    const dir = path.join(tmp, 'Piece'), root = () => { try { return fs.readFileSync(path.join(dir, 'project.json'), 'utf8'); } catch { return ''; } }, key = async () => { await a.page.keyboard.down('Control'); await a.page.keyboard.press('s'); await a.page.keyboard.up('Control'); }, says = () => a.text('.saved');
    // The first time it asks for a folder.
    await a.folder(dir); await key(); await a.titled(/^Piece - /); await until('Saved', async () => (await says()) === 'Saved');
    await add('kept', 'For the disk'); await a.see('.claude-line'); await awake(); assert.equal(await says(), 'Saved'); await a.button('Accept'); await a.see('[data-n="kept"]'); await until('it says so', async () => (await says()) === 'Not saved'); assert.doesNotMatch(root(), /"kept"/); await shot(a, 'not-saved');
    await key(); await until('on the disk', () => /"kept"/.test(root())); await until('Saved', async () => (await says()) === 'Saved'); await a.titled(/^Piece - /);
  });
  await step('work of the author during a proposal is kept', async () => {
    await add('second', 'Another'); await a.see('.claude-line'); const at = () => a.page.evaluate(() => document.querySelector('[data-n="wave"]').style.left), was = await at();
    await a.drag('[data-n="wave"] > .h .nm', 130, 0); await until('moved', async () => (await at()) !== was); const now = await at();
    await awake(); await a.button('Accept'); await a.see('[data-n="second"]'); assert.equal(await at(), now);
    await a.menu('undo'); await until('undone', async () => !(await nodes()).includes('second')); assert.equal(await at(), now, 'and undo takes back only the proposal');
  });
  await step('Refuse, and Claude hears it', async () => { await add('third', 'No good'); await a.see('.claude-line'); await awake(); await a.button('Refuse'); await until('gone', async () => !(await a.has('.claude-line'))); assert.match(await use('look'), /REFUSED/); assert.ok(!(await nodes()).includes('third')); });
  await step('the preview goes on while a long visit is tried', async () => {
    await a.page.evaluate(() => { window.gaps = []; let l = performance.now(); window.tick = setInterval(() => { const n = performance.now(); window.gaps.push(n - l); l = n; }, 10); });
    // The main process carries the images to the engine: it must not stand still either.
    await a.main.run('(globalThis.slow = 0, globalThis.lastT = performance.now(), globalThis.beat = setInterval(() => { const n = performance.now(); slow = Math.max(slow, n - lastT); lastT = n; }, 5), true)');
    await use('simulate', { script: Array.from({ length: 5 }, () => ({ wait: 120 })) });
    const slow = await a.main.run('(clearInterval(beat), slow)'), gap = await a.page.evaluate(() => { clearInterval(window.tick); return Math.max(...window.gaps); }); console.log(`    longest stop: main ${slow.toFixed(0)} ms, window ${gap.toFixed(0)} ms`); assert.ok(slow < 400);
  });
  await step('a second proposal does not slip under the hand', async () => {
    const at = () => a.page.evaluate(() => { const r = document.querySelector('.claude-line .bt.yes').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
    await add('calm', 'A slow wave'); await a.see('.claude-line'); await awake(); const [x, y] = await at();
    await use('edit', { rev: await rev(), why: 'Take out the wave', edits: [{ do: 'removeNode', graph: 'root', id: 'wave' }] }); await until('drawn', async () => /Take out the wave/.test(await a.text('.claude-line')));
    assert.match(await a.text('.claude-line'), /takes the place of the one before/); await a.page.mouse.click(x, y); const [x2, y2] = await at(); await a.page.mouse.click(x2, y2); await wait(200);
    const n = await nodes(); assert.ok(n.includes('wave') && !n.includes('calm')); await awake(); await a.button('Refuse'); await until('gone', async () => !(await a.has('.claude-line')));
  });
  await step('Show draws the wires that go, and the line counts them', async () => {
    await use('edit', { rev: await rev(), why: 'Two that are wired', edits: [{ do: 'addNode', graph: 'root', id: 'one', node: { use: 'artlux/lfo@1' } }, { do: 'addNode', graph: 'root', id: 'two', node: { use: 'artlux/lfo@1' } }, { do: 'connect', graph: 'root', from: ['one', 'Phase'], to: ['two', 'Speed'] }] });
    await a.see('.claude-line'); await awake(); assert.match(await a.text('.claude-line'), /1 wire new/); await a.button('Accept'); await a.see('[data-n="two"]');
    await use('edit', { rev: await rev(), why: 'Apart again', edits: [{ do: 'disconnect', graph: 'root', from: ['one', 'Phase'], to: ['two', 'Speed'] }] }); await until('told', async () => /1 wire cut/.test(await a.text('.claude-line')));
    await a.button('Show'); await until('the wire that goes', () => a.page.evaluate(() => document.querySelectorAll('path.w.cut').length === 1)); await shot(a, 'cut'); await awake(); await a.button('Refuse'); await until('gone', () => a.page.evaluate(() => !document.querySelector('path.w.cut')));
  });
  await step('off works at once while a heavy visit is tried, and a new key comes with *on*', async () => {
    const inner = Object.fromEntries(Array.from({ length: 100 }, (_, i) => [`n${i}`, { use: 'artlux/lfo@1' }])), outer = Object.fromEntries(Array.from({ length: 148 }, (_, i) => [`c${i}`, { use: 'block:in1' }])), was = door();
    const visit = use('simulate', { script: [{ wait: 600 }], edits: [{ do: 'addPart', as: 'block', part: { id: 'in1', graph: { nodes: inner } } }, { do: 'addPart', as: 'block', part: { id: 'out1', graph: { nodes: outer } } }, { do: 'addNode', graph: 'root', id: 'o1', node: { use: 'block:out1' } }] }).then(() => 'answered', () => 'cut');
    await wait(1500); const t = Date.now(); await a.page.click('.bt.claude'); await until('off', async () => (await a.text('.bt.claude')) === 'Claude'); assert.equal(await visit, 'cut'); console.log(`    off after ${Date.now() - t} ms`); assert.ok(Date.now() - t < 1500); assert.deepEqual(keys(), []);
    await a.page.click('.bt.claude'); await until('on', async () => (await a.text('.bt.claude')) === 'Claude: on'); const now = door(); assert.equal(now.port, was.port); assert.notEqual(now.key, was.key);
    assert.equal((await post('ping', {}, { Authorization: `Bearer ${was.key}` })).status, 401);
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
    see(); for (const w of ['Claude', 'Claude: on']) { await a.page.click('.bt.claude'); await until(w, async () => (await a.text('.bt.claude')) === w); } see();
  });
  await step('another piece, and off', async () => {
    await add('fourth', 'Late'); await a.see('.claude-line'); await a.menu('example'); await a.button('Do not save'); await a.titled(/Autumn/); assert.equal(await a.has('.claude-line'), false); assert.match(await use('look'), /did not answer your proposal "Late"/);
    await a.page.click('.bt.claude'); await until('off', async () => (await a.text('.bt.claude')) === 'Claude'); assert.deepEqual(keys(), []);
  });
  await step('off again after a restart, with no key left; the app ends at once with somebody connected', async () => {
    assert.deepEqual(keys(), []); await a.page.click('.bt.claude'); await until('on', async () => (await a.text('.bt.claude')) === 'Claude: on'); const was = door();
    const s = require('node:net').connect(was.port, '127.0.0.1'); s.on('error', () => {}); await wait(100); await a.close(); await a.end(); s.destroy(); assert.deepEqual(keys(), []);
    a = await launch(profile); await a.see('.start'); await a.menu('new'); await a.see('.bt.claude'); assert.equal(await a.text('.bt.claude'), 'Claude');
    assert.deepEqual(a.errors, []);
  });
  console.log(`${done} steps`);
})().catch(e => { console.error(e); process.exitCode = 1; }).finally(async () => { await killAll(); fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); process.exit(); });
