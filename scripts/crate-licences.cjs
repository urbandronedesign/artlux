// The licences of the Rust crates that are compiled into a program or an addon: `crateLicences([{ manifest, features }])`, for the THIRD-PARTY.txt of ArtLux Interactive.
// Cargo itself says what is in it, for the system it is asked on: Windows has other crates than Linux. Texts that are the same, letter for letter, stand there once.
const { spawnSync } = require('node:child_process'), fs = require('node:fs'), path = require('node:path');

function cratesOf({ manifest, features = [] }, all) {
  const ask = args => spawnSync('cargo', args, { encoding: 'utf8', maxBuffer: 1 << 28, windowsHide: true });
  const host = /^host: (\S+)/m.exec(spawnSync('rustc', ['-vV'], { encoding: 'utf8', windowsHide: true }).stdout ?? '')?.[1];
  if (!host) throw new Error('Rust is not on the PATH: it says which crates are in the native parts');
  // The sources lie in the store of cargo since the build. `--locked`: what was built, not what is newest.
  const r = ask(['metadata', '--format-version', '1', '--locked', '--filter-platform', host, '--manifest-path', manifest, ...(features.length ? ['--features', features.join(',')] : [])]);
  if (r.status !== 0) throw new Error(`cargo metadata ${manifest}: ${r.stderr || r.error}`);
  const m = JSON.parse(r.stdout), packages = new Map(m.packages.map(p => [p.id, p])), nodes = new Map(m.resolve.nodes.map(n => [n.id, n])), seen = new Set();
  // Only what is linked: the tools of a build and of a test are not shipped.
  const walk = id => { if (seen.has(id)) return; seen.add(id); for (const d of nodes.get(id).deps) if (d.dep_kinds.some(k => k.kind === null)) walk(d.pkg); };
  walk(m.packages.find(p => path.resolve(p.manifest_path) === path.resolve(manifest)).id);
  // Without a source it is a folder of this repository.
  for (const id of seen) { const p = packages.get(id); if (p.source) all.set(`${p.name} ${p.version}`, p); }
}
/** `[title, text]`, as the other notices. */
function crateLicences(parts) {
  const all = new Map(), texts = new Map(), bare = [];
  for (const p of parts) cratesOf(p, all);
  for (const [name, p] of [...all].sort(([a], [b]) => (a < b ? -1 : 1))) {
    const dir = path.dirname(p.manifest_path), files = fs.readdirSync(dir).filter(f => /^(licen[cs]e|copying|notice|unlicense)/i.test(f) && fs.statSync(path.join(dir, f)).isFile());
    if (!files.length) bare.push(`${name}: ${p.license ?? 'see its page'}${p.authors.length ? `, by ${p.authors.map(a => a.replace(/\s*<[^>]*>/, '')).join(', ')}` : ''}${p.repository ? `, ${p.repository}` : ''}`);
    for (const f of files) { const t = fs.readFileSync(path.join(dir, f), 'utf8').replace(/\r\n/g, '\n').trim(); if (t) (texts.get(t) ?? texts.set(t, new Set()).get(t)).add(name); }
  }
  return { count: all.size, parts: [...[...texts].map(([t, names]) => [`Rust: ${[...names].join(', ')}`, t]), ...(bare.length ? [['Rust: crates that bring no text of their licence', bare.join('\n')]] : [])] };
}
module.exports = { crateLicences };
