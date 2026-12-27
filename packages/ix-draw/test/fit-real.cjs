// 3D pictures drawn smaller and enlarged, in a window that nobody sees: `node packages/ix-draw/test/fit-real.cjs [folder for pictures]`. It ends with 1 when something is not as it has to be.
const assert = require('node:assert/strict'), path = require('node:path'), to = process.argv[2];
(async () => {
  const w = await require('./window.cjs').open('fit.html'); let bad = 0; const step = async (name, f, check, ...a) => { try { const r = await w.run(f, ...a); if (to) for (const [k, v] of Object.entries(r)) if (typeof v === 'string' && v.startsWith('data:')) { w.save(path.join(to, `${name.match(/\w+/)[0]}-${k}.png`), v); r[k] = ''; } check(r); console.log(`ok  ${name}`); if (process.env.IX_SAY) console.log(JSON.stringify(r, (_, v) => typeof v === 'string' && v.length > 300 ? '…' : v)); } catch (e) { bad++; console.log(`BAD ${name}: ${e.message.slice(0, 1500)}`); } };
  try {
    await w.run('(async () => { for (let i = 0; i < 1000 && !window.fit; i++) await new Promise(q => setTimeout(q, 20)); })()');
    await step('bay: whole it is the same to the pixel, smaller it is still the same picture', s => window.fit.bay(s), r => { assert.deepEqual(r['apart1'], { mean: 0, most: 0 }); assert.deepEqual(r.said, []); for (const [s, most] of [[0.85, 2.5], [0.7, 3.5], [0.5, 5]]) assert.ok(r[`apart${s}`].mean < most, `${s}: ${JSON.stringify(r[`apart${s}`])}`); }, [1, 0.85, 0.7, 0.5]);
    await step('glow, blur, corners and grain have the same size', s => window.fit.bay([s], { Effects: window.fit.look }), r => assert.ok(r['apart0.5'].mean < 6, JSON.stringify(r['apart0.5'])), 0.5);
    await step('another size needs no new shader, and nobody waits', () => window.fit.change(), r => { assert.equal(r.same, true); assert.ok(r.out.every(x => x.waits === 0), JSON.stringify(r.out)); });
    await step('clear around it: no fringe', () => window.fit.clear(), r => { assert.equal(r.over, 0); assert.ok(r.edge > 300 && r.dark === 0, JSON.stringify(r)); assert.deepEqual(r.corner, [0, 0, 0, 0]); });
    await step('a finger finds the same at each size', () => window.fit.touch(), r => { assert.ok(r.hits > 5, String(r.hits)); assert.equal(r.same, true); });
    await step('no clock of the card: smaller when the card is late, never when only the page is held up', async () => ({ card: await window.fit.blind(2560, 0), page: await window.fit.blind(640, 40) }), r => { assert.ok(r.card.least < 1, JSON.stringify(r)); assert.ok(r.page.gap > 25 && r.page.least === 1, JSON.stringify(r)); });
    await step('what stays whole, and says why', () => window.fit.stays(), r => { assert.deepEqual([r.wire, r.full, r.little, r.view, r.again], [{ says: 'a Wireframe has thin lines', apart: 0 }, { says: null, apart: 0 }, { says: null, apart: 0 }, { apart: 0 }, 0]); assert.equal(r.plain.says, 0.5); assert.ok(r.plain.apart > 0); });
    const said = w.errors.filter(x => !/X4122|X4000|X3557/.test(x) && /rror/.test(x)); if (said.length) { bad++; console.log(said.join('\n').slice(0, 3000)); }
  } finally { await w.stop(); }
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
