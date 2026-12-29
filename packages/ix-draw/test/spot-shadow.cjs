// How low may a thing stand under a lamp and still throw a shadow? `node packages/ix-draw/test/spot-shadow.cjs [folder for the pictures]`. It only tells: the numbers are a finding of 2026-12-29 (plans/artlux-interactive/sdf.md, §4), not a rule.
(async () => {
  const w = await require('./window.cjs').open('spot-shadow.html'), to = process.argv[2];
  try {
    await w.run('(async () => { for (let i = 0; i < 1000 && !window.spot; i++) await new Promise(q => setTimeout(q, 20)); })()');
    for (const [lamp, away] of [['directional-light', 800], ['spot-light', 400], ['spot-light', 800], ['spot-light', 1600], ['point-light', 800]]) { const r = await w.run(`window.spot.see('${lamp}', ${away})`); if (to) w.save(`${to}/${lamp}-${away}.png`, r.url); console.log(`${lamp} ${away}`.padEnd(24), r.dark.map(x => `${x.y}: ${Math.round(x.share * 100)} %`).join('  ')); }
    const said = w.errors.filter(x => !/X4122|X4000/.test(x)); if (said.length) console.log(said.join('\n').slice(0, 1500));
  } finally { await w.stop(); }
})().catch(e => { console.error(e); process.exit(1); });
