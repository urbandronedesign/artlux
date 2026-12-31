// A room without a table, in the real app, hidden, with a pretended engine: node tests/interactive/no-table.cjs [--no-build]. IX_SHOTS=<folder> keeps pictures.
// Begin without a table, take a beginning, play it on two screens, save, open again: no page and no window of a table at any time.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), assert = require('node:assert/strict');
const { build, launch, killAll, until, wait } = require('./app-driver.cjs');
const tmp = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'ix-no-table-'))), at = (...p) => path.join(tmp, ...p);
Object.assign(process.env, { ARTLUX_IX_ENGINE: path.join(__dirname, 'app-engine.cjs'), IX_ENGINE_LOG: at('engine.log') });
const profile = at('profile'), piece = at('Room');
let a = null;
const step = async (name, f) => { try { await f(); } catch (e) { e.message = `${name}: ${e.message}`; throw e; } console.log(`ok  ${name}`); };
const shot = name => a.shot(process.env.IX_SHOTS && path.join(process.env.IX_SHOTS, `${name}.png`));
const answer = () => a.main.run('(electron.dialog.showMessageBox = async () => ({ response: 1 }), electron.dialog.showErrorBox = () => {}, true)');
/** Every window and view of a table that was ever made, from the start of the app. */
const watch = () => a.main.run("(globalThis.__tables = electron.webContents.getAllWebContents().map(c => c.getURL()).filter(u => u.startsWith('app://table')), electron.app.on('web-contents-created', (e, c) => c.on('did-start-navigation', d => { if (String(d.url).startsWith('app://table')) globalThis.__tables.push(d.url); })), true)");
const noTable = async when => { assert.deepEqual(await a.main.run('globalThis.__tables'), [], when); assert.equal(a.page.frames().some(f => f.url().startsWith('app://table')), false, `${when}: a frame`); assert.equal(await a.has('.ixp-table'), false, when); };
const tabs = () => a.page.evaluate(() => [...document.querySelectorAll('.ixc button, .ixc .dock header b')].map(b => (b.getAttribute('aria-label') || b.textContent).trim()));
const outputs = () => a.page.evaluate(() => [...document.querySelectorAll('.win[data-output]')].map(w => w.dataset.output).sort());
/** Something is drawn on it that is not black. */
const lit = id => a.page.evaluate(i => { const c = document.querySelector(`.win[data-output="${i}"] .body canvas`); if (!c || !c.width) return false; const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; for (let k = 0; k < d.length; k += 4) if (d[k] + d[k + 1] + d[k + 2] > 60) return true; return false; }, id);
const nodes = () => a.page.evaluate(() => [...document.querySelectorAll('.cv .n[data-n]')].map(e => e.dataset.n).sort());
const drag = async (from, to) => { await a.see(from); const [x, y] = await a.center(from), [u, v] = await a.center(to), m = a.page.mouse; await m.move(x, y); await m.down(); await m.move((x + u) / 2, (y + v) / 2, { steps: 5 }); await m.move(u, v, { steps: 5 }); await wait(40); await m.up(); await wait(120); };
const press = async k => { await a.page.evaluate(() => document.querySelector('.ixc').focus()); await a.page.keyboard.press(k); await wait(150); };

(async () => {
  if (!process.argv.includes('--no-build')) build();
  if (process.env.IX_SHOTS) fs.mkdirSync(process.env.IX_SHOTS, { recursive: true });
  a = await launch(profile); await a.folder(null); await answer(); await watch();

  await step('the start page, and the one question', async () => {
    await a.see('.start'); assert.match(await a.text('.start .for'), /^Make pieces that answer people: on a touch table, on walls and on floors\.$/); await shot('start');
    await a.button('New project'); await a.see('dialog[open]'); assert.deepEqual(await a.page.evaluate(() => [...document.querySelectorAll('dialog[open] button')].map(b => b.textContent)), ['With a table', 'Without a table', 'Cancel']); await shot('new-project');
    await a.button('Without a table'); await a.see('.cv'); await a.titled(/^Untitled - /); await a.lean();
  });
  await step('the first view: the outputs beside the nodes, and no table anywhere', async () => {
    await a.see('.dock [data-output="screen1"]'); assert.equal(await a.text('.dock header b'), 'Outputs'); assert.deepEqual(await outputs(), ['screen1', 'screen2']);
    assert.ok(!(await tabs()).includes('Table'), String(await tabs())); await press('e'); assert.equal(await a.text('.dock header b'), 'Outputs'); await noTable('at the start');
    assert.ok((await tabs()).includes('+ Table'));
  });
  await step('a beginning that needs no table, and it plays on two screens', async () => {
    const offered = await a.page.evaluate(() => [...document.querySelectorAll('.cv .empty button')].map(b => b.textContent));
    assert.ok(offered.includes('A circle that moves') && !offered.some(n => /puck/i.test(n)), String(offered));
    await a.button('A circle that moves'); await a.see('.cv .n[data-n="renderer"]');
    await until('Screen 1 shows it', () => lit('screen1'));
    await a.button('Fit'); await wait(300);
    const before = await nodes(), r = await a.page.evaluate(() => { const c = document.querySelector('.cv').getBoundingClientRect(); return [c.x + c.width * 0.5, c.y + c.height * 0.8]; });
    await a.page.mouse.click(...r, { count: 2 }); await a.see('.add input'); await a.page.keyboard.type('screen'); await wait(100); await a.page.keyboard.press('Enter');
    const second = await until('a second Screen', async () => (await nodes()).find(n => !before.includes(n)));
    await a.button('Fit'); await wait(300);
    await drag('.r.o[data-node="renderer"][data-pin="Picture"] .s', `.r.i[data-node="${second}"][data-pin="Picture"] .s`);
    await until('Screen 2 shows it', () => lit('screen2'));
    for (const id of ['screen1', 'screen2']) await a.page.click(`.win[data-output="${id}"] .t-out`);
    const heard = () => fs.existsSync(at('engine.log')) ? fs.readFileSync(at('engine.log'), 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)) : [];
    await until('the engine has both screens', () => heard().filter(m => m.type === 'doc').at(-1)?.doc.projectors?.length === 2, 15000);
    await noTable('while it plays'); await shot('outputs-without-a-table');
  });
  await step('each page: what still speaks of a table', async () => {
    for (const name of ['Controls', 'Logic', 'Channels', 'Content', 'Outputs', 'Mapping', 'Show']) {
      const key = { Controls: 'p', Logic: 'l', Channels: 'c', Content: 'a', Outputs: 'o', Mapping: 'g', Show: 'w' }[name];
      await press(key); await wait(500);
      const said = await a.page.evaluate(() => [...new Set([...document.body.innerText.split('\n'), ...[...document.querySelectorAll('[title]')].filter(e => e.getClientRects().length).map(e => e.title)].filter(l => /\btables?\b/i.test(l)).map(l => l.trim()))]);
      if (said.length) console.log(`    ${name}: ${said.join(' | ')}`);
      await press(key);
    }
    await noTable('on the pages');
  });
  await step('a table is added and removed again: its page closes, and one undo brings it back', async () => {
    await press('o'); await a.button('+ Table'); await a.see('[data-output="table"]'); assert.ok(!(await tabs()).includes('+ Table'), 'one at most');
    await press('o'); await press('e'); await a.see('.ixp-table'); await press('e'); await press('o');
    await a.page.click('[data-output="table"] .bar', { button: 'right' }); await a.button('Remove…'); await a.see('[data-output="table"] .ask'); assert.match(await a.text('[data-output="table"] .ask'), /Table on the canvas uses it/);
    await a.button('Remove both'); await until('gone', async () => !(await a.has('[data-output="table"]'))); assert.ok((await tabs()).includes('+ Table')); assert.ok(!(await tabs()).includes('Table'));
    await a.menu('undo'); await a.see('[data-output="table"]'); await a.menu('redo'); await until('gone again', async () => !(await a.has('[data-output="table"]')));
    await press('o');
  });
  await step('saved, and opened again: the same room, two screens, no table', async () => {
    await a.folder(piece); await a.menu('save'); await a.titled(/^Room - /);
    const room = () => JSON.parse(fs.readFileSync(path.join(piece, 'project.json'), 'utf8'));
    assert.deepEqual(a.errors, []); await a.close(); await a.end(); a = await launch(profile, [piece]); await answer(); await watch(); await a.titled(/^Room - /); await a.see('.rail');
    await press('o'); if (!await a.has('.win[data-output]')) await press('o'); await a.see('[data-output="screen2"]'); assert.deepEqual(await outputs(), ['screen1', 'screen2']);
    await until('both show it', async () => (await lit('screen1')) && (await lit('screen2'))); assert.ok(!(await tabs()).includes('Table')); await noTable('after opening');
    assert.equal(await a.main.run('electron.BrowserWindow.getAllWindows().filter(w => w.isVisible()).length'), 0, 'no window was ever shown'); assert.deepEqual(a.errors, []); assert.ok(room());
  });
  await step('New again: Enter takes the first, a room with a table, as before', async () => {
    await a.menu('new'); await a.see('dialog[open]'); await a.page.keyboard.press('Enter'); await a.titled(/^Untitled - /); await a.lean(); await a.see('.dock .ixp-table'); assert.deepEqual(a.errors, []);
  });
  await a.close(); await a.end(); a = null;
})().catch(async e => { console.error(`BAD ${e.message}`); if (a) { await shot('FAILED').catch(() => {}); console.error(a.errors, a.log().slice(-3000)); } process.exitCode = 1; }).finally(async () => { await killAll(); fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); });
