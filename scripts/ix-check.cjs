// Everything that must be true of ArtLux Interactive before a change is accepted: `npm run ix [package…]`.
// Three independent parts, run at the same time: types, borders between packages, tests.
const { spawn } = require('child_process'), fs = require('fs'), path = require('path');
/** Shared with ArtLux Show. */ const SHARED = ['tracking', 'assistant-door', 'projection'];
const root = path.join(__dirname, '..'), only = process.argv.slice(2).map(n => SHARED.includes(n) ? n : n.replace(/^(ix-)?/, 'ix-'));
const pk = path.join(root, 'packages'), /* The settings of Show check the types of `tracking` and `projection`; those of Interactive, which are stricter, check `assistant-door`. */ all = fs.readdirSync(pk).filter(d => d.startsWith('ix-') || SHARED.includes(d));

// Who may import whom. A package not listed here fails, so a new one is a decision, not an accident.
const MAY = {
  'tracking': [], 'assistant-door': [], 'projection': [],
  'ix-contracts': [], 'ix-logic': ['ix-contracts'], 'ix-graph': ['ix-contracts'], 'ix-project': ['ix-contracts'], 'ix-table': ['ix-contracts'], 'ix-room': ['ix-contracts'],
  'ix-play': ['ix-contracts', 'ix-logic', 'ix-graph', 'ix-room', 'ix-table'], 'ix-files': [], 'ix-mcp': ['ix-blocks', 'ix-help', 'ix-contracts', 'ix-project', 'ix-logic', 'ix-graph', 'ix-play', 'ix-files', 'ix-content', 'ix-code', 'ix-show', 'ix-puck'],
  'ix-engine': ['ix-contracts', 'ix-room'],
  'ix-map': ['ix-contracts'],
  'ix-browser': ['ix-contracts', 'ix-engine'],
  'ix-show': ['ix-files'],
  'ix-remote': ['ix-show'],
  'ix-content': ['ix-contracts', 'ix-project'],
  'ix-code': ['ix-contracts'],
  'ix-blocks': ['ix-contracts', 'ix-project', 'ix-files', 'ix-graph', 'ix-logic', 'ix-play'],
  'ix-help': ['ix-contracts', 'ix-project', 'ix-play', 'ix-graph'],
  'ix-chat': ['ix-contracts', 'ix-project', 'ix-mcp', 'ix-help'],
  'ix-puck': ['ix-contracts', 'ix-play'], 'ix-canvas': ['ix-contracts', 'ix-project', 'ix-graph', 'ix-puck', 'ix-help', 'ix-content', 'ix-code', 'ix-show'], 'ix-draw': ['ix-contracts'], 'ix-scene': ['ix-contracts', 'ix-graph', 'ix-puck', 'ix-draw'],
};
const PURE = ['ix-contracts', 'ix-logic', 'ix-graph', 'ix-project', 'ix-table', 'ix-room', 'ix-play', 'ix-help', 'ix-show', 'tracking', 'projection'];
// Of a pure package: the files that are not. `disk`: an export of its own, for the main process. `dates`: it turns a time that was handed in into a date, and asks no clock.
const BUT = { 'ix-show': { 'src/folder.ts': 'disk', 'src/hours.ts': 'dates', 'src/show.d.ts': 'disk' } };
// What would make the same input give another result, or tie the package to a window.
// `Date` alone is also the name of a pin and a word in a text: only its use as the clock counts.
const IMPURE = [[/\bnew\s+Date\b|\bDate\s*(?:\(|\.\s*\w)|[=(,?]\s*Date\b(?!\s*:)/, 'the clock (Date)'], [/\bperformance\s*\./, 'the clock (performance)'], [/\bMath\s*\.\s*random\b|\bcrypto\b/, 'chance'], [/\blocaleCompare\b|\bIntl\b|\btoLocale/, 'the language of the PC (localeCompare)'], [/\bsetTimeout\b|\bsetInterval\b|\brequestAnimationFrame\b/, 'a timer'],
  [/\bdocument\s*\.\s*(querySelector|createElement|getElementById|body)\b|\bwindow\s*\./, 'the page (DOM)'], [/\bprocess\s*\.\s*(env|cwd|platform)\b/, 'the process'], [/\bfetch\s*\(/, 'the network']];
const files = d => fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? files(path.join(d, e.name)) : /\.(ts|tsx)$/.test(e.name) ? [path.join(d, e.name)] : []) : [];
// The only doors to ArtLux Show, and what stands behind each: files without a link to its app. JavaScript, so that no type check of ours reaches into Show.
const DOORS = { /* Made from Show by packages/ix-contracts/scripts/show-lights.cjs: it imports nothing. */ 'ix-contracts': { 'show-lights.js': [] }, 'ix-map': { 'show.js': ['src/renderer/projector/homography', 'src/renderer/projector/warp', 'shared/protocol'], 'show-view.js': ['src/renderer/projector/ProjectorGL', 'src/renderer/projector/AlignAids', 'src/renderer/projector/aidRaster'], 'show-file.js': ['src/main/mpcdi'] },
  'ix-browser': { 'show.js': ['shared/frameCodec', 'src/renderer/projector/homography', 'src/renderer/projector/warp', 'src/renderer/projector/blendGlsl'] },
  'ix-puck': { 'track.js': ['@artlux/tracking'] },
  'ix-show': { 'show.js': ['@artlux/plugin-show-control/recurrence'] },
  'ix-remote': { 'show.js': ['@artlux/plugin-show-control/qr', '@artlux/plugin-show-control/recurrence'] } };
const bare = s => s.replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ' ')).replace(/(^|[^:'"`])\/\/[^\n]*/g, '$1');

function borders() {
  const bad = [];
  for (const p of all.filter(p => !only.length || only.includes(p) || p === 'ix-contracts')) {
    if (!MAY[p]) { bad.push(`${p}: not listed in scripts/ix-check.cjs`); continue; }
    for (const f of (/* Its test runs the files of Show. */ p === 'tracking' ? ['src'] : ['src', 'bin', 'test']).flatMap(d => files(path.join(pk, p, d)))) {
      const rel = path.relative(root, f).replace(/\\/g, '/'), test = rel.includes('/test/'), but = BUT[p]?.[rel.slice(`packages/${p}/`.length)], pure = PURE.includes(p) && but !== 'disk', src = bare(fs.readFileSync(f, 'utf8')).replace(but === 'dates' ? /\bnew Date\([^()]+\)/g : /$^/, ''), at = i => src.slice(0, i).split('\n').length;
      for (const m of src.matchAll(/(?<!['"])\b(?:from|import)\s*\(?\s*['"]([^'"\s]+)['"]/g)) {
        const t = m[1], ix = /^@artlux\/(ix-[a-z]+)/.exec(t);
        if (ix) { if (ix[1] !== p && !MAY[p].includes(ix[1])) bad.push(`${rel}:${at(m.index)} may not import ${ix[1]}`); }
        else if (/^@artlux\/(tracking|projection)\b/.test(t)) bad.push(`${rel}:${at(m.index)} may import ${t} only through a door (DOORS)`);
        else if (t.startsWith('.')) { const to = path.resolve(path.dirname(f), t); if (!to.startsWith(path.join(pk, p) + path.sep)) bad.push(`${rel}:${at(m.index)} reaches outside its package: ${t}`); }
        else if (pure && !(test && t.startsWith('node:'))) bad.push(`${rel}:${at(m.index)} a pure package may not import ${t}`);
      }
      if (pure && !test) for (const [re, what] of IMPURE) { const m = re.exec(src); if (m) bad.push(`${rel}:${at(m.index)} a pure package may not use ${what}`); }
    }
  }
  // No other JavaScript in a `src`: nothing would look at what it imports.
  for (const p of all) for (const f of fs.existsSync(path.join(pk, p, 'src')) ? fs.readdirSync(path.join(pk, p, 'src'), { recursive: true }).filter(f => /\.[cm]?js$/.test(f)) : []) {
    const door = DOORS[p]?.[f], to = [...bare(fs.readFileSync(path.join(pk, p, 'src', f), 'utf8')).matchAll(/\bfrom\s*['"]([^'"]+)['"]/g)].map(m => m[1].startsWith('.') ? path.relative(root, path.resolve(pk, p, 'src', m[1])).replace(/\\/g, '/') : m[1]);
    if (!door) bad.push(`packages/${p}/src/${f}: only TypeScript here`); else for (const t of to) if (!door.includes(t)) bad.push(`packages/${p}/src/${f} may not import ${t}`);
  }
  return bad;
}
const run = (name, cmd, args) => new Promise(res => { const t = process.hrtime.bigint(), c = spawn(cmd, args, { cwd: root }); let o = ''; c.stdout.on('data', d => o += d); c.stderr.on('data', d => o += d); c.on('error', e => { o += e; res({ name, ok: false, o, s: 0 }); }); c.on('close', code => res({ name, ok: code === 0, o, s: Number(process.hrtime.bigint() - t) / 1e9 })); });
(async () => {
  const b = borders(), tests = all.filter(p => !only.length || only.includes(p)).flatMap(p => files(path.join(pk, p, 'test'))).filter(f => /\.test\.ts$/.test(f));
  if (!only.length) tests.push(...files(path.join(root, 'tests', 'interactive')).filter(f => /\.test\.ts$/.test(f)));
  const r = await Promise.all([run('types', process.execPath, [require.resolve('typescript/bin/tsc', { paths: [root] }), '-p', 'tsconfig.interactive.json']),
    // React needs another tsconfig: the pure packages must not see the DOM.
    ...['canvas', 'scene', 'draw', 'puck', 'map', 'browser', 'content', 'code', 'remote'].filter(p => fs.existsSync(path.join(pk, `ix-${p}`, 'tsconfig.json'))).filter(p => !only.length || only.includes(`ix-${p}`)).map(p => run(`types of the ${p}`, process.execPath, [require.resolve('typescript/bin/tsc', { paths: [root] }), '-p', `packages/ix-${p}/tsconfig.json`])),
    ...(!only.length ? [run('types of the app', process.execPath, [require.resolve('typescript/bin/tsc', { paths: [root] }), '-p', 'src/interactive/tsconfig.json'])] : []),
    tests.length ? run('tests', process.execPath, ['--test', '--test-timeout=600000', '--test-reporter=spec', ...tests]) : { name: 'tests', ok: true, o: 'no test file', s: 0 }]);
  // Agents work side by side: with a package named, a half-written file of another one is not this one's fault.
  if (only.length && !r[0].ok) { const mine = r[0].o.split('\n').filter(l => ['ix-contracts', ...only].some(p => l.startsWith(`packages/${p}/`))); const known = /^packages\/ix-/m.test(r[0].o); r[0].ok = known && !mine.length; if (known) r[0].o = mine.join('\n'); }
  r.unshift({ name: 'borders', ok: !b.length, o: b.join('\n'), s: 0 });
  for (const x of r) { console.log(`${x.ok ? 'ok ' : 'BAD'} ${x.name} ${x.s.toFixed(1)} s`); if (!x.ok) console.log(x.name === 'tests' && x.o.includes('failing tests:') ? [/* What came after its test had ended stands only here: below, the file is named and no reason. */ ...x.o.split('\n').filter(l => /after the test ended/.test(l)), x.o.slice(x.o.lastIndexOf('failing tests:'))].join('\n') : x.o); else if (x.name === 'tests') console.log(x.o.split('\n').filter(l => /ℹ (tests|pass|fail|skipped|todo)/.test(l)).join('\n')); }
  // Not process.exit: on macOS and Linux it cuts off what a pipe has not taken yet, and that is the reason why it failed.
  process.exitCode = r.every(x => x.ok) ? 0 : 1;
})();
