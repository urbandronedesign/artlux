// The code of a project can close its window or load it again: the app keeps it all the same, and never throws. In hidden windows, in a profile of its own.
const assert = require('node:assert/strict'), { spawn } = require('node:child_process'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const root = path.join(__dirname, '../..');
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ix-scene-windows-')), at = Date.now(); let failed = 0;
  const ok = (name, f) => { try { f(); console.log(`ok  ${name}`); } catch (e) { failed++; console.log(`BAD ${name}\n    ${e.message.split('\n').slice(0, 14).join('\n    ')}`); } };
  try {
    const all = { bundle: true, platform: 'node', format: 'cjs', external: ['electron'], outdir: dir, nodePaths: [path.join(root, 'node_modules')], logLevel: 'error', loader: { '.node': 'empty' } }, esbuild = require('esbuild');
    await Promise.all([esbuild.build({ ...all, entryPoints: { main: path.join(__dirname, 'windows-main.mts') } }), esbuild.build({ ...all, entryPoints: { studio: path.join(root, 'src/interactive/preload/studio.ts'), table: path.join(root, 'src/interactive/preload/table.ts') } })]);
    const env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE;
    const r = await new Promise((yes, no) => { const p = spawn(require('electron'), [path.join(dir, 'main.js'), `--user-data-dir=${path.join(dir, 'profile')}`], { env, stdio: ['ignore', 'inherit', 'inherit', 'ipc'] }), late = setTimeout(() => { p.kill(); no(new Error('It took more than 60 s.')); }, 60_000); let got = null; p.on('message', m => { got = m; }); p.on('exit', c => { clearTimeout(late); got ? yes(got) : no(new Error(`It ended with ${c}.`)); }); });
    ok('the studio: a reload and another address do nothing', () => assert.deepEqual(r.studioStays, ['wants']));
    ok('ended by the app: loaded again, and nobody is told that it was lost', () => assert.deepEqual(r.studioDead, ['wants', 'gone', 'wants']));
    ok('it closes its window: said, a new one comes, and answers a visit that begins', () => assert.deepEqual(r.studioGone, ['wants', 'gone', 'wants', 'gone', 'lost', 'wants', 'wants']));
    ok('stopped: no window is left', () => assert.equal(r.studioStop, 0));
    ok('the table: the same', () => assert.deepEqual(r.tableStays, ['wants']));
    ok('empty for another project, and back with the next visit', () => { assert.deepEqual(r.tableEmpty, ['app://nothing/', 'wants']); assert.deepEqual(r.tableReady, ['wants', 'wants']); });
    ok('it closes its window: said, and a new one comes', () => assert.deepEqual(r.tableGone, ['wants', 'wants', 'lost', 'wants']));
    ok('nothing was thrown', () => assert.deepEqual(r.thrown, []));
  } finally { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); }
  console.log(`${failed ? `${failed} BAD` : 'all good'}, ${((Date.now() - at) / 1000).toFixed(0)} s`); process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
