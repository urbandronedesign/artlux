// `node test/trial.cjs <folder with answers of models> [--out folder]`: what the code page makes of each, and whether it runs. Each file is a whole answer of a chat; none of it runs here, only in the closed page.
const fs = require('node:fs'), path = require('node:path'), { closed, tryIt, onTable } = require('./closed.cjs');
// The files of a scene may remember nothing. A node may count its way, as the skill teaches: to look at, no fault.
const kept = l => l.name.startsWith('after another past');
(async () => {
  const { answer } = await import('../src/answer.ts'), { pinsIn, isBad } = await import('../src/note.ts'), { read, missing } = await import('../src/read.ts'), { namesOf } = await import('../src/pins.ts'), { shaderPins } = await import('../../ix-contracts/src/index.ts'), { check } = await import('../../ix-draw/src/shaders/code.ts');
  const args = process.argv.slice(2).filter(a => a !== '--card'), o = args.indexOf('--out'), out = o >= 0 ? args.splice(o, 2)[1] : null; if (out) fs.mkdirSync(out, { recursive: true });
  const all = args.flatMap(f => fs.statSync(f).isDirectory() ? fs.readdirSync(f).filter(n => /\.(js|glsl)$/.test(n)).sort().map(n => path.join(f, n)) : [f]).map(f => {
    const text = fs.readFileSync(f, 'utf8'), glsl = f.endsWith('.glsl'), whole = answer(text, glsl ? 'shader' : 'three'), b = whole === null ? null : pinsIn(whole), name = `${path.basename(path.dirname(f))}-${path.basename(f, path.extname(f))}`;
    if (whole !== null && glsl) { const use = /fragColour|mainImage/.test(whole) ? 'shader' : 'shader-material', bad = check(whole, use === 'shader' ? 'shader' : 'material'); return { name, use, space: use, code: whole, pins: { inputs: shaderPins(whole), outputs: [], events: [] }, bad: bad && JSON.stringify(bad) }; }
    if (whole === null) return { name, bad: 'no whole code in it' }; if (b && isBad(b)) return { name, bad: `pins: line ${b.line}: ${b.text}` };
    const code = b?.code ?? whole, pins = JSON.parse(b?.pins ?? '{"inputs":[],"outputs":[],"events":[]}'), r = read(code), lost = missing(code, r, namesOf(pins)).map(m => `${m.side} ${m.name}`);
    return { name, code, pins, space: b?.space ?? (/\btable\.(?:width|height)\b/.test(code) ? 'Table' : /group:\s*paper\.mesh/.test(code) ? '2D' : '3D'), use: 'three', bad: r.fault ? `line ${r.fault.line}: ${r.fault.text}` : lost.length ? `no pin: ${lost.join(', ')}` : null };
  });
  const c = await closed();
  try {
    for (const x of all) { if (x.bad) { console.log(`BAD ${x.name}: ${x.bad}`); if (!x.code) continue; } const r = await tryIt(c, x); console.log(`${r.ok ? 'ok ' : 'BAD'} ${x.name} [${x.space}] ends ${r.ends}, moves ${r.moves}, whole image ${r.ms?.toFixed(1)} ms, out ${JSON.stringify(r.out)}, fired ${r.fired}`); for (const p of r.problems) console.log(`      ${p}`); if (out && r.png) fs.writeFileSync(path.join(out, `${x.name}.png`), r.png); }
  } finally { await c.stop(); }
  const t = all.filter(x => x.space === 'Table'); if (t.length) for (const r of await onTable(t)) { console.log(`${r.lines.every(l => l.ok || kept(l)) ? 'ok ' : 'BAD'} ${r.name} on the table`); for (const l of r.lines) if (!l.ok || l.warn) console.log(`      ${l.warn || kept(l) ? '?' : 'BAD'} ${l.name}: ${l.text}`); if (out && r.sheet) fs.writeFileSync(path.join(out, `${r.name}-table.jpg`), r.sheet); }
})().catch(e => { console.error(e); process.exit(1); });
