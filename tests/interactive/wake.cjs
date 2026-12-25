// The window never stays empty: what stops its page is played through in the real app, hidden. node tests/interactive/wake.cjs, or IX_OUT=<folder of a build> with --no-build. IX_SHOTS=<folder> keeps pictures.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), assert = require('node:assert/strict');
const { build, launch, killAll, until, wait, root, out: folder } = require('./app-driver.cjs');
const tmp = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'ix-wake-'))), out = path.join(root, folder); let a = null;
const step = async (name, f) => { const t = Date.now(); try { await f(); } catch (e) { e.message = `${name}: ${e.message}\n${a?.log()}`; throw e; } console.log(`ok  ${name} (${((Date.now() - t) / 1000).toFixed(1)} s)`); };
const seen = () => a.page.evaluate(() => document.body.innerText).catch(() => ''), start = () => until('the start page', async () => /New project/.test(await seen()), 25000), said = re => (a.log().match(re) ?? []).length;
const gpu = () => a.main.run(`electron.app.getAppMetrics().find(m => m.type === 'GPU')?.pid ?? 0`), lose = async () => { const p = await until('the graphics', gpu); process.kill(p); await until('another one', async () => { const q = await gpu(); return q && q !== p; }, 15000); };
const shot = n => (process.env.IX_SHOTS ? a.shot(path.join(process.env.IX_SHOTS, `${n}.png`)) : null);

(async () => {
  if (!process.env.IX_OUT && process.argv.includes('--no-build')) throw new Error('IX_OUT must name the folder of the build: this test takes a file of it away.');
  if (!process.argv.includes('--no-build')) build();
  a = await launch(path.join(tmp, 'p')); await start();
  await step('the graphics are lost: the window goes on', async () => { await lose(); await wait(6000); await start(); assert.equal(said(/is empty/g), 0); assert.equal(said(/shows nothing/g), 0); });
  await step('after it nothing is painted any more: it is noticed, and the page is loaded again', async () => {
    await a.page.evaluate(() => { document.documentElement.style.visibility = 'hidden'; }); await lose();
    await until('noticed twice', () => said(/is empty/g) === 2, 20000); await until('it is back', () => a.page.evaluate(() => document.documentElement.style.visibility === '').catch(() => false), 15000); await start();
  });
  await step('the app does not answer its page: that is said, with a way out', async () => {
    await a.main.run(`(global.boot = electron.ipcMain._invokeHandlers.get('ix:boot'), electron.ipcMain._invokeHandlers.delete('ix:boot'))`); await a.page.evaluate(() => window.ix.loadAgain());
    await until('said', async () => /cannot begin/.test(await seen()), 15000); await shot('w1-cannot-begin'); await a.main.run(`(electron.ipcMain._invokeHandlers.set('ix:boot', global.boot), true)`); await a.button('Try again'); await start();
  });
  if (!process.env.IX_EXE) await step('its script is not there: three times, then somebody is asked; and it comes when the file is back', async () => {
    const dir = path.join(out, 'renderer/assets'), all = fs.readdirSync(dir).filter(f => /^index-.*\.js$/.test(f)); assert.ok(all.length); const was = said(/shows nothing/g);
    for (const f of all) fs.renameSync(path.join(dir, f), path.join(dir, `${f}.away`));
    // Its process too: the one that runs has the script in its memory.
    try { await a.main.run(`void electron.BrowserWindow.getAllWindows()[0].webContents.forcefullyCrashRenderer()`); await until('asked', () => said(/\[window\] asks/g) === 1, 60000); assert.equal(said(/shows nothing/g) - was, 3); } finally { for (const f of all) fs.renameSync(path.join(dir, `${f}.away`), path.join(dir, f)); }
    await until('it is back', async () => /New project/.test(await seen()), 40000);
  });
  await step('started a second time: the first one shows itself, and the second ends', async () => { const b = await launch(path.join(tmp, 'p'), [], true); await b.ended; assert.doesNotMatch(b.log(), /does not answer/); assert.equal(fs.readdirSync(path.join(tmp, 'p')).filter(f => f.startsWith('seen')).length, 0); });
  await step('the first one hangs for good: Windows is asked for 20 s, then the second takes its place', async () => {
    void a.main.run(`((end) => { while (Date.now() < end); })(Date.now() + 90000)`).catch(() => {}); await wait(300);
    const b = await launch(path.join(tmp, 'p'), [], true); await until('the first one is ended', () => a.child.exitCode !== null, 45000); await wait(3000); assert.equal(b.child.exitCode, null, 'the second one lives'); assert.equal((b.log().match(/shows nothing/g) ?? []).length, 0);
  });
})().then(() => 0, e => { console.error(`BAD ${e.stack}`); return 1; }).then(async code => { await killAll(); fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); process.exit(code); });
