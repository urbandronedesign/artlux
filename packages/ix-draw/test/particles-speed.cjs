// Particles on the real graphics card, in a window that nobody sees: `IX_ANGLE=default node packages/ix-draw/test/particles-speed.cjs [part of a name]`. Milliseconds: the middle, and 95 of 100. One test at a time on the card.
const at = (l, q) => { const s = l.slice().sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * q))].toFixed(2) : '-'; }, only = process.argv[2] ?? '';
(async () => {
  const w = await require('./window.cjs').open('particles.html'); let bad = 0;
  try {
    await w.run('(async () => { for (let i = 0; i < 500 && !window.particles; i++) await new Promise(q => setTimeout(q, 20)); })()'); console.log(new Date().toISOString(), await w.run('document.title'));
    for (const height of [1080, 2160]) for (const name of await w.run('window.particles.names')) { if (!name.includes(only)) continue; const t = await w.run(`window.particles.speed(${JSON.stringify(name)}, ${height})`); console.log(height, name.padEnd(50), '| page', at(t.js, 0.5), `(${at(t.js, 0.95)})`, '| card', at(t.gpu, 0.5), `(${at(t.gpu, 0.95)})`, '| all', at(t.all, 0.5), `(${at(t.all, 0.95)})`, t.said.join()); }
    const e = w.errors.filter(e => !/X4\d\d\d/.test(e)); if (e.length) { bad = 1; console.log([...new Set(e)].join('\n').slice(0, 2000)); }
  } finally { await w.stop(); }
  console.log(new Date().toISOString()); process.exit(bad);
})().catch(e => { console.error(e); process.exit(1); });
