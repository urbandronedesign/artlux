// What the canvas costs the window, in ms of its main thread in each second (plans/artlux-interactive/performance.md). It only measures: no time is a pass or a fail, a busy PC would decide.
//   node tests/interactive/speed-canvas.cjs [name of a case] [--no-build]    RUNS=3, SECS=6. One app at a time, hidden, on the graphics card: the processor would draw the table into the numbers.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { pathToFileURL } = require('node:url');
process.env.IX_CARD ??= '1';
const { build, launch, killAll, wait, root } = require('./app-driver.cjs');
const RUNS = +(process.env.RUNS ?? 3), SECS = +(process.env.SECS ?? 6), only = process.argv.slice(2).find(a => !a.startsWith('-'));
const from = f => import(pathToFileURL(path.join(root, 'packages', f)));

async function projects() {
  const { change, empty, connect } = await from('ix-blocks/test/stage.ts'), { village } = await from('ix-blocks/test/living.ts'), { TEMPLATES } = await from('ix-help/src/index.ts'), { n } = await from('ix-blocks/src/make.ts');
  const wire = p => change(p, [connect('renderer.Picture', 'wall.Picture'), connect('renderer.Picture', 'table.Background')]);
  const chains = [];
  for (let c = 0; c < 30; c++) {
    chains.push({ do: 'addNode', graph: 'root', id: `s${c}`, node: { ...n('lfo'), at: [0, 2000 + c * 150] } });
    let last = [`s${c}`, 'Wave'];
    for (let k = 1; k < 10; k++) { const id = `m${c}_${k}`; chains.push({ do: 'addNode', graph: 'root', id, node: { ...n(k % 2 ? 'multiply' : 'add', { B: 1.0001 }), at: [k * 220, 2000 + c * 150] } }, { do: 'connect', graph: 'root', from: last, to: [id, 'A'] }); last = [id, 'Result']; }
  }
  const scene = wire(change(empty(), TEMPLATES[0].edits));
  return { empty: empty(), scene3d: scene, village: village().at(-1), graph300: change(empty(), chains), heavy: change(scene, chains), 'graph300-fit': change(empty(), chains) };
}

async function run(tmp, name, dir) {
  const a = await launch(fs.mkdtempSync(path.join(tmp, 'profile-')), [dir]);
  try {
    await a.see('.rail'); await wait(5000);
    if (name.endsWith('-fit')) await a.button('Fit');
    await wait(1000);
    const cdp = await a.page.createCDPSession(); await cdp.send('Performance.enable');
    const now = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(m => [m.name, m.value]));
    const seen = await a.page.evaluate(() => { const cv = document.querySelector('.cv'), r = cv.getBoundingClientRect(), l = [...cv.querySelectorAll('.n')]; return `${l.filter(e => { const q = e.getBoundingClientRect(); return q.right > r.left && q.left < r.right && q.bottom > r.top && q.top < r.bottom; }).length} of ${l.length}`; });
    const before = await now(); await wait(SECS * 1000); const after = await now();
    const ms = k => (after[k] - before[k]) * 1000 / SECS;
    return { seen, task: ms('TaskDuration'), script: ms('ScriptDuration'), style: ms('RecalcStyleDuration'), layout: ms('LayoutDuration') };
  } finally { await a.close().catch(() => {}); await a.end().catch(() => {}); }
}

(async () => {
  if (!process.argv.includes('--no-build')) build();
  const tmp = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'ix-speed-'))), { saveProject } = await from('ix-project/src/index.ts');
  try {
    console.log('case            nodes seen   task (least-most)   script  style  layout');
    for (const [name, p] of Object.entries(await projects())) {
      if (only && name !== only) continue;
      const dir = path.join(tmp, name);
      for (const [f, text] of Object.entries(saveProject(p))) { const q = path.join(dir, f); fs.mkdirSync(path.dirname(q), { recursive: true }); fs.writeFileSync(q, text); }
      const runs = [];
      for (let i = 0; i < RUNS; i++) runs.push(await run(tmp, name, dir));
      const mid = k => runs.map(r => r[k]).sort((a, b) => a - b)[runs.length >> 1], tasks = runs.map(r => r.task);
      const task = `${mid('task').toFixed(0)} (${Math.min(...tasks).toFixed(0)}-${Math.max(...tasks).toFixed(0)})`;
      console.log(`${name.padEnd(16)}${runs[0].seen.padEnd(13)}${task.padEnd(18)}${mid('script').toFixed(0).padStart(6)} ${mid('style').toFixed(0).padStart(6)} ${mid('layout').toFixed(0).padStart(7)}`);
    }
  } finally { await killAll(); fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); }
})().catch(e => { console.error(e); process.exitCode = 1; });
