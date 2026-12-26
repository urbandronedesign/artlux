// The ThreeJS nodes of the help, really run: their patches are played, and the code draws in the real pages (ix-scene), closed in as in the app. Nobody sees a window.
//   node tests/interactive/own-nodes.cjs [word in the title …] [--out=<folder for the pictures>] [--card]
// By the processor, not the graphics card (`--card`: on the card, one test at a time). It fails on what the app would complain about, on a picture that stands still, and on a touch that nobody answers.
const assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { open } = require('./own-page/open.cjs');
const J = JSON.stringify, wait = ms => new Promise(q => setTimeout(q, ms)), THREE = 'artlux/three@1';
const args = process.argv.slice(2), to = args.find(a => a.startsWith('--out='))?.slice(6), words = args.filter(a => !a.startsWith('--')).map(w => w.toLowerCase());

(async () => {
  const { HELP, LESSONS } = await import('../../packages/ix-help/src/index.ts'), { LESSON_DONE } = await import('../../packages/ix-help/src/own.ts');
  const { libraryPins } = await import('@artlux/ix-contracts');
  const lesson = LESSONS.find(l => l.id === 'own'), done = structuredClone(lesson);
  // As it is after the steps.
  Object.assign(done, { title: 'Make your own node, done' }); done.project.root.nodes.own.set = LESSON_DONE; done.project.root.wires.push({ from: ['wave', 'Wave'], to: ['own', 'Open'] }, { from: ['own', 'Light'], to: ['answer', 'Colour'] });
  const all = [...Object.values(HELP), ...LESSONS, done].filter(h => (Object.values(h.project.root.nodes).some(n => n.use === THREE) || h === HELP['own:block']) && (!words.length || words.some(w => h.title.toLowerCase().includes(w))));
  assert.ok(all.length, 'no patch has these words'); if (to) fs.mkdirSync(to, { recursive: true });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ix-own-')), servers = []; let browser = null, bad = 0;
  try {
    const own = await open(dir, servers), { p, errors } = own; browser = own.browser;
    const run = (f, ...a) => p.evaluate(`(${f})(window.app, ...${J(a)})`);
    const until = async (what, f, ms = 25000) => { const t = Date.now(); for (;;) { if (await run(f)) return; if (Date.now() - t > ms) throw new Error(`${what}: not after ${ms / 1000} s. ${J(await run(a => ({ problems: a.problems, waiting: a.waiting, faults: a.faults.slice(0, 3), dead: a.dead })))}`); await wait(50); } };
    for (const h of all) {
      const onTable = h.show === 'table', nodes = Object.entries(h.project.root.nodes), gives = ([, n]) => n.set?.Space !== 'Table' && libraryPins(n.use, n.set ?? {})?.out.some(o => o.name === 'Picture');
      const eye = (nodes.find(([, n]) => n.use === THREE && gives([0, n])) ?? nodes.filter(gives).at(-1))?.[0], name = h.title.replace(/\W+/g, '-').toLowerCase(); errors.length = 0;
      try {
        await run((a, project, table, eyes) => a.open(project, table, eyes), h.project, onTable, onTable ? [] : [eye]);
        const shot = async at => { const url = onTable ? `data:image/png;base64,${await p.screenshot({ encoding: 'base64' })}` : await run((a, n) => a.png(n), eye); if (to) fs.writeFileSync(path.join(to, `${name}-${at}.png`), Buffer.from(url.split(',')[1], 'base64')); return url; };
        await until('it is drawn', onTable ? a => a.ready : a => a.look(a.eyes[0]).image && !a.waiting.length); await wait(1500);
        const one = await shot(1);
        if (onTable) {
          const before = J(await run(a => a.strips())), x = 1660 * 0.3, y = 930 * 0.8;
          await run((a, x, y) => { a.finger = { id: 7, x, y }; }, x, y); await wait(120); await run(a => { a.finger = null; });
          await until('the touch is told', a => a.said.includes('press') && a.said.includes('gave')); await wait(500); await shot(2); const lamps = JSON.parse(J(await run(a => a.strips()))), was = JSON.parse(before);
          for (const k of Object.keys(lamps)) assert.notDeepEqual(lamps[k], was[k], `the strip ${k} does not answer`);
          // Next to a stone nobody answers.
          await run(a => { a.said.length = 0; a.finger = { id: 8, x: 200, y: 200 }; }); await wait(150); await run(a => { a.finger = null; }); await wait(400); assert.ok(!(await run(a => a.said)).includes('press'), 'a touch beside the stones counts');
        } else { await wait(1700); assert.notEqual(await shot(2), one, 'the picture stands still'); }
        const r = await run(a => ({ all: [...a.problems.flat(), ...a.faults], dead: a.dead })); assert.deepEqual([...r.all, ...errors], []); assert.equal(r.dead, 0);
        console.log(`ok   ${h.title}`);
      } catch (e) { bad++; console.log(`BAD  ${h.title}\n     ${e.message.split('\n').slice(0, 8).join('\n     ')}\n     ${errors.slice(0, 3).join('\n     ')}`); }
    }
  } finally { await browser?.close().catch(() => {}); for (const s of servers) s.close(); fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); }
  console.log(`${all.length - bad} of ${all.length}`); process.exitCode = bad ? 1 : 0;
})().catch(e => { console.error(e); process.exit(1); });
