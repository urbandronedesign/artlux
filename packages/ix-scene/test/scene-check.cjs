// node packages/ix-scene/test/scene-check.cjs <folder> […folders]: what every scene file must pass (scene-host.md §8).
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const HELP = `Looks for mistakes in scene files, without a table and without the app.

  node packages/ix-scene/test/scene-check.cjs <folder> [<folder> …]

  <folder>            the folder of a scene, with its scene.json and scene.js
  --background        try it as the background of the table
  --layer             try it as the layer of a block (it may bring no light)
                      Without these two: a scene that brings a light is a background.
  --out <folder>      where the sheets of pictures go (usually a temporary folder, which is printed)
  --help              this text

A sheet shows the scene with each input at its two ends, half faded, and with a puck. LOOK AT IT: "GOOD" says that nothing is
broken, not that it is what you wanted. To see it live: node packages/ix-scene/preview.cjs <folder>
All about scene files: packages/ix-scene/README.md`;

/** `--out x`: with a value; the others without. */
function read(argv) {
  const o = { folders: [], as: null, out: process.env.IX_SHOTS || path.join(os.tmpdir(), 'ix-scene-check'), help: false, wrong: null };
  for (let i = 0; i < argv.length; i++) { const a = argv[i]; if (a === '--help' || a === '-h') o.help = true; else if (a === '--background') o.as = 'background'; else if (a === '--layer') o.as = 'layer'; else if (a === '--out') { if (argv[i + 1]) o.out = path.resolve(argv[++i]); else o.wrong = '--out needs a folder.'; } else if (a.startsWith('-')) o.wrong = `Unknown: ${a}.`; else o.folders.push(a); }
  return o;
}
/** Why this is no folder of a scene, or null. */
function notScene(folder) {
  if (!fs.existsSync(folder)) return `There is no folder ${folder}.`;
  if (!fs.statSync(folder).isDirectory()) return `${folder} is a file. Give the folder it is in.`;
  if (fs.existsSync(path.join(folder, 'scene.json'))) return null;
  const all = fs.readdirSync(folder);
  return `There is no scene.json in ${folder}. ${all.length ? `It has: ${all.slice(0, 12).join(', ')}${all.length > 12 ? ', …' : ''}.` : 'It is empty.'}`;
}

async function check(folders, { as = null, out = null } = {}) {
  const { start } = require('./browser.cjs'), named = {}, all = [];
  for (const f of folders) { const full = path.resolve(f), base = path.basename(full); let n = base; for (let k = 2; named[n]; k++) n = `${base} (${k})`; named[n] = full; }
  const b = await start('scene.html', named);
  try {
    for (const [name, folder] of Object.entries(named)) {
      b.errors.length = 0;
      const r = await b.run((n, as) => window.check(n, as), [name, as]).then(x => x.value ?? { lines: [{ ok: false, name: 'runs', text: x.loop }], sheet: null }, e => ({ lines: [{ ok: false, name: 'runs', text: e.message.split('\n')[0] }], sheet: null }));
      // Some faults are told only to the console. Not again what we have said already.
      const rest = [...new Set(b.errors)].filter(e => !(r.lines.some(l => !l.ok) && /WebGL: INVALID_OPERATION|too many errors|THREE\.WebGLProgram|asks the network|Failed to load/.test(e) && r.lines.some(l => /shader|network/.test(l.text))));
      if (rest.length) r.lines.push({ ok: false, name: 'nothing in the console', text: rest.join(' | ').slice(0, 900) });
      let sheet = null;
      if (r.sheet && out) { fs.mkdirSync(out, { recursive: true }); sheet = path.join(out, `${name}.jpg`); b.save(sheet, r.sheet); }
      all.push({ folder, ok: r.lines.every(l => l.ok), lines: r.lines, sheet });
      // A page of its own for each: what one scene breaks must not be counted on the next.
      await b.reload();
    }
    return { gpu: b.gpu, soft: b.soft, all };
  } finally { await b.stop(); }
}
module.exports = { check, notScene };

if (require.main === module) (async () => {
  const o = read(process.argv.slice(2)), none = o.folders.map(notScene).filter(Boolean);
  if (o.help) { console.log(HELP); return; }
  if (o.wrong || !o.folders.length || none.length) { console.error(o.wrong ?? (none.length ? none.join('\n') : `Which folder?\n\n${HELP}`)); process.exit(2); }
  const r = await check(o.folders, { as: o.as, out: o.out });
  console.log(`Graphics card: ${r.gpu}${r.soft ? ' — drawn by the processor: the times mean nothing' : ''}`);
  for (const s of r.all) {
    const n = s.lines.filter(l => l.warn).length;
    console.log(`\n${s.ok ? 'GOOD' : 'NOT GOOD'}  ${s.folder}${s.ok && n ? `  (${n} to look at)` : ''}`);
    for (const l of s.lines) console.log(`  ${l.warn ? ' ? ' : l.ok ? 'ok ' : 'BAD'} ${l.name}${l.text ? `: ${l.text}` : ''}`);
    if (s.sheet) console.log(`  Look at the pictures: ${s.sheet}`);
  }
  process.exit(r.all.every(s => s.ok) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
