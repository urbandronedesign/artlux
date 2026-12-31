// The core and 3D on the real graphics card, in a window that nobody sees: `node packages/ix-draw/test/three-d-real.cjs [colours|touch|table|core|same|lost|speed|leak…]`. It ends with 1 when something is not as it has to be.
const assert = require('node:assert/strict'), all = ['colours', 'touch', 'parts', 'table', 'core', 'heavy', 'same', 'lost', 'rings', 'broken', 'pictures', 'memory', 'through', 'ladder', 'twoSizes', 'masked', 'thin', 'tables', 'forms', 'saved', 'clock', 'speed', 'leak'], want = process.argv.slice(2);
const near = (a, b, what, by = 1) => { assert.equal(a.length, b.length); a.forEach((v, i) => v.forEach((x, k) => assert.ok(Math.abs(x - b[i][k]) <= by, `${what}: ${JSON.stringify(a)} is not ${JSON.stringify(b)}`))); };
const T = [255, 128, 64, 255], NO = [0, 0, 0, 0], BLACK = [0, 0, 0, 255];
const CHECK = {
  colours(r) {
    for (const k of ['two', 'filter', 'background', 'colour', 'effects', 'film', 'filmFilter', 'back']) near(r[k], [T], k);
    near(r.quad, [T, BLACK], 'quad'); near(r.half, [[128, 64, 32, 128], NO], 'half, premultiplied'); near(r.list, [T, [32, 64, 96, 255]], 'a list of colours');
    // In a 3D scene light is mixed as light, not as numbers of a screen.
    const [[x, y, z, a]] = r.halfOnBlue; assert.ok(x > 180 && x < 192 && y > 88 && y < 96 && z > 180 && z < 196 && a === 255, `half on blue: ${r.halfOnBlue}`);
  },
  touch(r) {
    const hit = k => `true: Which ${k}, Down true, Down false, Tapped`;
    assert.equal(r.out[0], 'true: Down true, Down false, Tapped'.replace('Down true', 'Which 0, Down true')); assert.equal(r.out[1], hit(2)); assert.equal(r.out[2], hit(3)); assert.equal(r.out[3], hit(5)); assert.equal(r.out[4], 'false: '); assert.equal(r.out[5], 'true: Which 0, Down true, Down false');
    assert.equal(r.out[6], hit(4)); assert.equal(r.out[7], hit(2)); assert.equal(r.out[8], hit(0)); assert.equal(r.out[9], 'false: '); assert.equal(r.still, true);
  },
  parts(r) {
    const one = l => { assert.equal(l.length, 1, JSON.stringify(l)); return l[0].split(' '); }, hit = (l, part, which) => { const w = one(l); assert.equal(w.at(-1), '1'); assert.equal(w.slice(0, -6).join(' '), part); assert.equal(+w.at(-6), which); }, none = l => hit(l, '', -1), warm = c => c[0] > c[2] + 40, grey = c => Math.abs(c[0] - c[2]) < 4;
    assert.deepEqual(r.names, ['Tower', 'Stove', 'Big Wheel', 'Roof', 'Tür 1.a']); ['Tower', 'Roof', 'Big Wheel', 'Big Wheel', 'Tür 1.a'].forEach((p, i) => hit(r.taps[i], p, 0)); none(r.taps[5]); none(r.taps[6]);
    assert.deepEqual(r.pull, [], 'a pull selects nothing'); hit(r.shake, 'Tower', 0); assert.deepEqual(r.twice, [], 'the second tap of a double tap'); hit(r.third, 'Tower', 0); assert.deepEqual(r.off, []); assert.deepEqual(r.quiet, []);
    const [before, tower, wheel] = r.chosen; assert.ok(grey(before) && warm(tower) && grey(wheel) && wheel[0] < before[0] * 0.6, JSON.stringify(r.chosen)); assert.ok(warm(r.wheel[0]) && warm(r.wheel[1]) && r.wheel[2][0] < 70, JSON.stringify(r.wheel)); assert.deepEqual(r.after[0], before); assert.match(r.wrong[0], /no part "House"\. It has: Tower, Stove/);
    assert.match(one(r.place).join(' '), /^Tower -1 100 0 0 374/); assert.match(one(r.placeWheel).join(' '), /^Big Wheel -1 -275 0 0 /);
    assert.deepEqual(r.sides, { roof: Array(5).fill('Roof'), tower: Array(3).fill('Tower'), stove: ['Tower', 'Stove', 'Stove'] }, 'what is behind is not hit');
    for (const l of [r.copies, r.afterSplit]) { hit(l[0], 'Tower', 0); hit(l[1], 'Tower', 1); } assert.ok(grey(r.second[1]) && warm(r.second[2]), 'only this copy'); assert.ok(r.both.every(warm)); assert.match(r.placeSecond[0], /^Tower 1 297/);
    hit(r.sheet[0], 'Tower', 0); hit(r.sheet[1], 'Big Wheel', 0); assert.deepEqual(r.sheet.slice(2), [[], []], 'pulled; beside that picture'); hit(r.group[0], 'Tower', 1); hit(r.group[1], 'Tower', 3); none(r.group[2]); assert.match(r.placeGroup[0], /^Tower 3 285/); assert.deepEqual(r.bare[0], [1, 2, 3, 4, 5, 6].map(k => `Part ${k}`)); hit(r.bare[1], 'Part 1', 0); for (const [what, n] of Object.entries(r.memory[1])) /* Fewer is right: what nobody uses any more goes after some seconds. */ assert.ok(n <= r.memory[0][what], `${what}: ${JSON.stringify(r.memory)}`);
  },
  table(r) { assert.equal(r.stable, true); assert.equal(r.lights, 0); assert.equal(r.words.length, 2); assert.match(r.words.join(), /light is not used.*fog is not used/); assert.deepEqual(r.hit, [true, true, false]); assert.deepEqual(r.events, ['Tapped']); assert.ok(r.outs.includes('Which 1')); assert.equal(r.hidden, 1); assert.equal(r.empty <= 1, true); },
  core(r) {
    assert.equal(r.order, 'one,three,four,two'); assert.equal(r.still, ''); assert.equal(r.changed, 'three,four'); assert.deepEqual(r.kept, [255, 0, 0, 255]); assert.equal(r.words.length, 1); assert.match(r.words[0].text, /Not today/); assert.equal(r.words[0].key, '0/one'); assert.equal(r.healed, 0);
    assert.deepEqual(r.aside, ['It stopped the page. Change it.']); assert.equal(r.ringWords, 0); for (const x of r.ring) assert.deepEqual(x.split(',').sort(), ['p', 'q', 'self']); assert.equal(r.unknown, 0); assert.equal(r.busy, true); assert.deepEqual(r.settings, [0x123456, 0.5, 4, false, null]);
    for (const w of [/Only the first 10000/, /nobody\.glb/, /circle/, /does not have: 日/, /Only 4 lights/]) assert.ok(r.says.some(s => w.test(s)), `${w}: ${JSON.stringify(r.says)}`); assert.deepEqual([r.nulls, r.empty], [[], []]);
  },
  heavy(r) {
    if (!r.asked.length) return console.log('  the software renderer has no clock: run it with IX_ANGLE=default');
    assert.deepEqual(r.light, { big: 20, small: 20, picture: true, said: [] }); assert.ok(r.heavy.big < 25 && r.heavy.small === 30 && r.heavy.picture && /^Too heavy: .* 300 ms/.test(r.heavy.said[0]), JSON.stringify(r.heavy)); assert.deepEqual([r.stays.big, r.stays.small], [0, 10]);
    assert.deepEqual([r.woken.big, r.woken.said], [30, []]); assert.ok(r.once.big < 12 && /1\.5 s/.test(r.once.said[0]), JSON.stringify(r.once)); assert.ok(r.nothingNew.big <= 1); /* What changed while it stood still is looked at once. */ assert.deepEqual([r.again.big, r.again.said], [20, []]); assert.deepEqual([r.aside.big, r.aside.said, r.aside.picture], [0, ['Not now.'], true]); assert.equal(r.back.big, 1); assert.deepEqual(r.asked, ['0/big', '0/from', '0/small']);
  },
  same(r) { assert.deepEqual(r, []); },
  lost(r) { assert.equal(r.empty, 0); assert.equal(r.after, r.before); assert.deepEqual(r.problems, []); },
  // ── test/page/faults.ts ──
  rings(r) { assert.deepEqual(r.crop, ['1920x1080,160x90']); assert.deepEqual(r.blend, ['160x90,160x90,160x90']); assert.deepEqual(r.other, r.blend); },
  broken(r) {
    const said = 'A part of this picture is broken. That part is not shown.', deep = /^Too many nodes after each other: only the last 256/;
    for (const k of ['stack', 'stackNull', 'placed', 'fill', 'inMix']) assert.deepEqual(r[k], [true, said], k); assert.deepEqual([r.unknown, r[200]], [[true], [true]]); assert.equal(r[2000][0], true); assert.equal(r[2000].length, 2); assert.match(r[2000][1], deep);
  },
  pictures(r) { const red = [255, 0, 0, 255], blue = [0, 0, 255, 255]; assert.deepEqual(r.slideAndSky, []); assert.deepEqual(r.looks, [red, blue]); assert.equal(r.big, '4096x2048'); assert.deepEqual(r.swap, [red, blue, red]); },
  memory(r) { assert.ok(r.drag.most < r.drag.one + 420, JSON.stringify(r)); assert.ok(r.left.after < 40, JSON.stringify(r)); },
  through(r) {
    const down = 'Which 0, Down true, Down false, Tapped', hit = s => s.split(', ').sort().join() === down.split(', ').sort().join() || s === 'Down true, Down false, Tapped';
    assert.ok(r.crop[0] === 255 && hit(r.crop[1]) && !r.crop[2], JSON.stringify(r.crop)); assert.ok(hit(r.blend[0]) && hit(r.blend[1]) && !r.blend[2], JSON.stringify(r.blend)); assert.ok(hit(r.early[0]) && !r.early[1] && !r.late[0] && hit(r.late[1]), JSON.stringify(r)); assert.equal(r.lost, 'Down false');
  },
  ladder(r) { for (const k of ['found', 'nothing', 'ring']) { assert.equal(r[k][0], k !== 'nothing', k); assert.ok(r[k][1] < 2, `${k}: ${r[k][1]} ms`); } assert.ok(r.any < 2, `any wires: ${r.any} ms`); assert.ok(r.mix[0] < 40 && r.mix[1] === 255, JSON.stringify(r.mix)); },
  twoSizes(r) { assert.deepEqual(r, ['100x300,100x300,100x300,100x300']); },
  masked(r) { assert.deepEqual(r, { mask: [true, false], invert: [false, true], mix: [true, false], none: [false, false] }); },
  thin(r) { for (const [k, v] of Object.entries(r)) { const [w, t] = k.split(' ').map(Number); assert.ok(Math.abs(v[0] - 2 * w - t) < 0.02 * w && Math.abs(v[1] - t) < 0.03 * t && Math.abs(v[2] - t) < 0.05 * t, `${k}: ${v}`); } },
  tables(r) { assert.deepEqual([r.together, r.again, r.back], [['light'], ['light'], ['light']]); assert.deepEqual(r.apart[1], []); assert.deepEqual(r.deleted, []); },
  forms(r) { assert.ok(r.calls <= 140, JSON.stringify(r)); const w = n => r[`${n} texts: first, all others, calls`][3]; assert.equal(w(200), undefined); assert.match(w(1000), /^1000 different texts/); assert.match(w(1200), /^Only the first 1000/); },
  saved(r) { assert.ok(r.textures <= 1, JSON.stringify(r)); assert.equal(r.fonts, 2); },
  clock(r) { assert.deepEqual(r.together, [160, 0]); assert.deepEqual(r.onlyView, [1, true, 0]); assert.deepEqual(r.file, [1, 1, 0]); assert.deepEqual(r.closed, [1, 1]); assert.deepEqual(r.timed, [null, true, true, null, null]); },
  // `quick`: a tenth of the images. When others work on this PC the middle says more about them than about us. Only on the real card (IX_ANGLE=default).
  speed(r) { if (process.env.IX_ANGLE !== 'default') return; for (const [k, v] of Object.entries(r)) assert.ok(v.quick < 8, `${k}: ${JSON.stringify(v)}`); },
  leaks(r) { for (const [k, v] of Object.entries(r)) assert.equal(v, '0 0', k); },
  leak(r) { for (const [k, more] of [['textures', 2], ['programs', 1]]) assert.ok(r.after[k] <= r.before[k] + more, `${k}: ${JSON.stringify(r)}`); assert.ok(r.after.geometries < 120, 'unused shapes are kept, 96 at most'); assert.ok(r.after.heap - r.half.heap < 6, JSON.stringify(r)); },
};
(async () => {
  const w = await require('./window.cjs').open('three-d.html'); let bad = 0;
  try {
    await w.run('(async () => { for (let i = 0; i < 500 && !window.three; i++) await new Promise(q => setTimeout(q, 20)); })()'); console.log(await w.run('document.title'));
    for (const k of want.length ? want : all) { try { const r = await w.run(`window.three.${k}()`); if (r.url) { const o = require('node:path').join(require('node:os').tmpdir(), `ix-draw-${k}.png`); w.save(o, r.url); r.url = o; } console.log(k, JSON.stringify(r).replace(/},"/g, '},\n  "')); CHECK[k](r); console.log(`ok ${k}`); } catch (e) { bad++; console.log(`BAD ${k}: ${e.message}`); } }
    const errors = w.errors.filter(e => !/CONTEXT_LOST|Context (Lost|lost)|Context has been lost|Context Restored|X4122|X3557|nobody\.glb/.test(e)); if (errors.length) { bad++; console.log([...new Set(errors)].join('\n').slice(0, 4000)); }
  } finally { await w.stop(); }
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
