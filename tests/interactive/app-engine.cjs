// Plays the native engine for app.cjs: it speaks like the real one, opens no window and sends nothing. What it hears goes into IX_ENGINE_LOG; what stands in <log>.say, it says.
const fs = require('node:fs'), log = process.env.IX_ENGINE_LOG;
const say = m => process.stdout.write(`${JSON.stringify(m)}\n`), note = m => fs.appendFileSync(log, `${JSON.stringify({ pid: process.pid, at: Date.now(), ...m })}\n`);
let n = 0, last = '', rest = '', shown = new Set();
// IX_ENGINE_FILMS: so many ms after a film has come into the room, its first picture is there.
const films = all => { const now = new Set(); for (const [key, x] of Object.entries(all)) if (x.kind === 'mp4') { const id = `${key}|${x.path}`; now.add(id); if (process.env.IX_ENGINE_FILMS && !shown.has(id)) setTimeout(() => say({ type: 'filmReady', key, path: x.path }), Number(process.env.IX_ENGINE_FILMS)); } shown = now; };
note({ type: 'born' }); say({ type: 'hello', adapter: 'none', pid: process.pid, can: ['pieces', 'mask', 'live', 'scene'] });
process.stdin.on('data', d => {
  const all = (rest + d).split('\n'); rest = all.pop();
  for (const l of all) {
    const m = JSON.parse(l);
    if (m.quit) { note({ type: 'quit', last }); process.exit(0); }
    if (m.ping) say({ type: 'pong', n: m.ping });
    else if (m.type === 'outputFront') note(m);
    // A picture of the hidden page: copied, so the page may have its texture again.
    else if (m.type === 'scene') { note(m); if (m.n) say({ type: 'sceneFree', n: m.n }); }
    else if (m.type === 'doc') { note(m); films(m.doc.sources ?? {}); say({ type: 'owns', rev: m.doc.rev, owns: true, why: '' }); } else if (m.type === 'tick') { last = JSON.stringify(m.lights); say({ type: 'sent', n: ++n, d: 0, pps: 44, u: 1 }); }
  }
});
// Its parent has died.
process.stdin.on('end', () => process.exit(0));
setInterval(() => { try { const t = fs.readFileSync(`${log}.say`, 'utf8'); fs.rmSync(`${log}.say`); process.stdout.write(`${t}\n`); } catch { /* nothing to say */ } }, 50);
