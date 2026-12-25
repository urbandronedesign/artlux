// node packages/ix-draw/test/material.cjs [late]: the author's own surface inside the shaders of three.js, in a hidden window.
const assert = require('node:assert/strict');
(async () => {
  const w = await require('./window.cjs').open('material.html'), run = (f, ...a) => w.run(`window.material.${f}(...${JSON.stringify(a)})`); let bad = 0, r;
  const ok = (name, f) => { try { f(); console.log(`ok   ${name}`); } catch (e) { bad++; console.log(`BAD  ${name}\n     ${String(e.message).slice(0, 1500)}`); } };
  const red = c => c[0] > 180 && c[1] < 60 && c[2] < 60, green = c => c[1] > 150 && c[0] < 60, blue = c => c[2] > 150 && c[0] < 60;
  try {
    const all = await run('words'); ok(`three.js has ${all} words`, () => assert.ok(all > 800));
    for (const form of await run('forms')) { r = await run('names', form); ok(`each as a name of the author: ${form}, ${r.many}${r.reserved.length ? ` (GLSL does not allow ${r.reserved.join(' ')})` : ''}`, () => { assert.deepEqual(r.bad, []); assert.ok(r.many + r.reserved.length >= all - 12 && r.reserved.length < 12, JSON.stringify([r.many, r.reserved])); }); }
    r = await run('pixels'); for (const k in r) ok(`in a pushed surface: ${k}`, () => { assert.deepEqual(r[k].said, []); assert.ok(red(r[k].c), String(r[k].c)); });
    r = await run('faults');
    ok('a fault of the real program: its line is said, the old surface stays in every image, a good code heals it', () => { const x = r.later; assert.ok(green(x.a) && !x.w.length && x.seen.every(c => green(c.split(',').map(Number))) && green(x.back) && !x.after.length, JSON.stringify(x)); assert.equal(x.said.length, 1); assert.equal(x.said[0].line, 3); console.log(`       ${x.said[0].text}`); });
    ok('the same with the very first code: a plain surface', () => { const x = r['at once']; assert.equal(x.said[0]?.line, 3, JSON.stringify(x)); assert.ok(x.seen.at(-1).split(',').map(Number)[3] === 255 && green(x.back) && !x.after.length, JSON.stringify(x)); });
    ok('twelve pictures', () => { assert.deepEqual(r.twelve.said, []); assert.ok(blue(r.twelve.c), String(r.twelve.c)); });
    ok('too much together with the lamps of the scene: said, the old surface stays', () => { const x = r.scene; assert.ok(green(x.a) && green(x.c) && green(x.c2), JSON.stringify(x)); assert.ok(x.said.length, JSON.stringify(x)); assert.match(x.said[0].text, /Too many pictures/); console.log(`       ${x.said.map(s => s.text).join(' | ')}`); });
    ok('it heals when a lamp is taken away, and is refused again when it comes back: one try for each change', () => { const x = r.heal, s = JSON.stringify(x); x.seen.forEach((y, i) => { const few = i === 2 || i === 4; assert.ok((few ? blue : green)(y.c) && y.said.length === (few ? 0 : 1), `${i}: ${s}`); }); assert.equal(x.tries[1], 0, s); console.log(`       programs made for each change: ${x.tries.join(', ')}`); });
    const quiet = w.errors.length; await run('many'); await run('many'); const first = await run('many'); r = await run('many');
    ok('four times 120 versions, most of them before the last was ready: the last round leaves no more than the one before', () => { assert.ok(r.after.programs <= first.after.programs && r.after.textures <= first.after.textures && r.after.geometries <= first.after.geometries && !r.said.length && r.c[1] > 100, JSON.stringify([first, r])); });
    ok('and nothing is written to the console', () => assert.deepEqual([...new Set(w.errors.slice(quiet))].filter(e => !/X4122/.test(e)), []));
    const e = [...new Set(w.errors)].filter(e => !/X4122|X3571|X3557/.test(e)); if (e.length) console.log(`     the console, all: ${e.length}\n${e.slice(0, 4).join('\n').slice(0, 1500)}`);
    if (process.argv.includes('late')) { r = await run('late'); console.log(`     a new surface is seen after ${r.middle} ms (slow: ${r.slow})`); }
  } catch (e) { console.log([...new Set(w.errors)].join('\n').slice(0, 2000)); throw e; } finally { await w.stop(); }
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
