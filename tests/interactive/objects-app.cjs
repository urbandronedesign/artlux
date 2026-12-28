// A thing on the table that is no puck, in the real app, hidden: put down, told to the logic, still there after a crash, and in its help. node tests/interactive/objects-app.cjs [--no-build]. IX_SHOTS=<folder> keeps pictures.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), assert = require('node:assert/strict');
const { build, launch, killAll, until, wait } = require('./app-driver.cjs');
const tmp = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'ix-objects-'))), dir = path.join(tmp, 'Stones'), profile = path.join(tmp, 'profile');
let a = null, shots = 0;
const shot = async name => { if (process.env.IX_SHOTS) { fs.mkdirSync(process.env.IX_SHOTS, { recursive: true }); await a.shot(path.join(process.env.IX_SHOTS, `${++shots}-${name}.png`)); } };
async function step(name, f) { const t = Date.now(); try { await f(); } catch (e) { e.message = `${name}: ${e.message}`; await Promise.race([shot('FAILED').catch(() => {}), wait(2000)]); console.error(a?.errors, a?.log().slice(-1500)); throw e; } console.log(`ok  ${name} (${((Date.now() - t) / 1000).toFixed(1)} s)`); }
const kept = () => { try { return JSON.parse(JSON.parse(fs.readFileSync(path.join(profile, 'recovery', 'visit.json'), 'utf8')).visit); } catch { return null; } }, state = v => Object.values(v?.play?.visit?.machines ?? {})[0]?.at;

(async () => {
  if (!process.argv.includes('--no-build')) build();
  const { saveProject, applyEdits } = await import('../../packages/ix-project/src/index.ts'), { libraryPins } = await import('../../packages/ix-contracts/src/index.ts');
  const S = (name, x) => ({ name, at: [x, 0] }), put = (id, node) => ({ do: 'addNode', graph: 'root', id, node }), wire = (from, to) => ({ do: 'connect', graph: 'root', from, to });
  const r = applyEdits({ format: 1, name: 'Stones', root: { nodes: {}, wires: [] }, blocks: {}, pucks: {}, channels: {}, room: { format: 1, outputs: {} } }, [
    { do: 'setOutput', id: 'table', output: { kind: 'table', name: 'Table', widthMm: 1660, heightMm: 930 } }, { do: 'setObject', id: 'stone', object: { name: 'River stone', width: 120, depth: 80 } },
    put('look', { use: 'artlux/table-object@1', at: [0, 0], set: { Object: 'stone' } }), put('table', { use: 'artlux/table@1', at: [0, 320], set: { Output: 'table' } }),
    // `twice` is where it goes when a stone that was there all the time counts as put down again.
    put('logic', { use: 'automata', name: 'Logic', at: [300, 0], machine: { first: 'rest', states: { rest: S('Rest', 0), story: S('Story', 220), gone: S('Gone', 440), twice: S('Twice', 660) }, arrows: [{ id: 'a1', from: 'rest', to: 'story', when: { word: 'placed' } }, { id: 'a2', from: 'story', to: 'gone', when: { word: 'lifted' } }, { id: 'a3', from: 'story', to: 'twice', when: { word: 'placed' } }] } }),
    wire(['look', 'Placed'], ['logic', 'placed']), wire(['look', 'Lifted'], ['logic', 'lifted'])], libraryPins); assert.ok(r.ok, r.reason);
  for (const [f, t] of Object.entries(saveProject(r.project))) { const to = path.join(dir, f); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.writeFileSync(to, t); }
  // No question goes to an assistant: a new profile, and the chat is off.
  fs.mkdirSync(profile); fs.writeFileSync(path.join(profile, 'chat.json'), '{"off":true,"open":false}');
  a = await launch(profile, [dir]); await a.titled(/^Stones - /); await a.see('.rail'); await a.lean();
  const chip = '.ixp-table .objects .bt', on = id => a.has(`[data-state="${id}"].act`);
  await step('at rest', async () => { await a.see('[data-n="logic"]'); await until('Rest', () => on('rest')); assert.match(await a.text('[data-n="look"]'), /River stone/); });
  await step('put down on the page Table, the story begins', async () => { await a.button('Table'); await a.see(chip); await a.page.click(chip); await a.see('.ixp-table [data-thing="stone"]'); await wait(300); await shot('table'); await a.button('Canvas'); await until('Story', () => on('story')); await wait(300); const seen = await a.page.evaluate(() => { const t = document.querySelector('.ixp-table .room').getBoundingClientRect(), o = document.querySelector('.ixp-table .object .body')?.getBoundingClientRect(); return !!o && Math.abs(o.x + o.width / 2 - t.x - t.width / 2) < 4; }); await shot('canvas'); assert.ok(seen, 'beside the canvas the view is on the stone'); });
  await step('after a crash it stands there still: neither put down again nor taken away', async () => { await until('kept', () => state(kept()) === 'story' && kept().sim?.objects?.stone?.on === true, 15000); await wait(300); await a.kill(); a = await launch(profile); await a.see('.lost'); await a.button('Open it again'); await a.titled(/Stones - /); await a.see('[data-n="logic"]'); await wait(1500); assert.ok(await on('story')); await a.button('Table'); await a.see('.ixp-table [data-thing="stone"]'); });
  await step('taken away', async () => { await a.page.click(chip); await wait(300); await a.button('Canvas'); await until('Gone', () => on('gone')); });
  await step('the size in the page Outputs', async () => { await a.button('Outputs'); await a.see('[data-output="table"] .name'); await a.page.click('[data-output="table"] .name'); await a.see('.insp .objects'); assert.match(await a.text('.insp .objects'), /River stone\s*120 × 80/); await shot('outputs'); });
  await step('its help plays, with a stone on the table', async () => { await a.button('Canvas'); await a.see('[data-n="look"] .h'); await a.page.click('[data-n="look"] .h'); await a.page.keyboard.press('F1'); await a.see('.helpbox .ixp-table [data-thing="stone"]'); await wait(1200); await shot('help'); await a.page.click('.help-head .x'); });
  assert.deepEqual(a.errors, []);
  await step('it ends', async () => { await a.close(); await a.end(); });
})().then(() => killAll(), async e => { console.error(e); await killAll(); process.exitCode = 1; }).finally(() => { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5 }); setTimeout(() => process.exit(), 500).unref(); });
