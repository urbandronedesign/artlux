// node packages/ix-draw/test/people-shader.cjs [speed]: lists in a Shader, in a hidden window: a point lies on the pixel of a Circle at the same place, counts, cuts, and the ready helpers
// against ArtLux Show's GLSL (plugins/shader/src/glslLib.ts, run here as it stands). With IX_ANGLE=default and `speed`: what 30 and 100 people take on the real card at 1920 x 1080.
const assert = require('node:assert/strict'), path = require('node:path'), { pathToFileURL } = require('node:url');
let bad = 0; const ok = (name, f) => { try { f(); console.log(`ok   ${name}`); } catch (e) { bad++; console.log(`BAD  ${name}\n     ${String(e.message).split('\n').slice(0, 6).join('\n     ')}`); } };
const HELP = `window.h = (() => {
  let id = 0; const ix = window.ix;
  const n = (use, more = {}, keep) => { const w = [], input = {}, set = {}; for (const [k, v] of Object.entries(more)) { if (['Width', 'Height', 'Code', 'Transparent', 'Background'].includes(k)) { set[k] = v; continue; } const one = x => { w.push(x); const of = { 'artlux/circle@1': 'layer', 'artlux/fill-paint@1': 'paint', 'artlux/shader-material@1': 'material', 'artlux/sphere@1': 'scene3d' }[x.use]; return of ? { kind: 'ref', of, run: x.run, node: x.node } : { kind: 'scene', run: x.run, node: x.node, width: x.set.Width ?? 0, height: x.set.Height ?? 0 }; }; input[k] = v && v.use ? one(v) : Array.isArray(v) && v[0]?.use ? v.map(one) : v; } return { run: 0, node: keep ?? 's' + id++, use: 'artlux/' + use + '@1', in: input, set, since: 0, with: w }; };
  const px = async x => { const p = await ix.draw(x); if (!p) return null; const r = ix.pixels(p); r.at = (x, y) => [...r.data.slice((y * r.width + x) * 4, (y * r.width + x) * 4 + 4)]; return r; };
  /** Of the white pixels: how many, and their middle. */
  const spot = p => { let many = 0, x = 0, y = 0; for (let j = 0; j < p.height; j++) for (let i = 0; i < p.width; i++) if (p.data[(j * p.width + i) * 4] > 127) { many++; x += i + 0.5; y += j + 0.5; } return many ? { many, x: x / many, y: y / many } : { many }; };
  const said = () => ix.drawer.said().problems.map(p => p.text);
  return { n, px, spot, said };
})()`;

(async () => {
  const speed = process.argv.includes('speed'), w = await require('./window.cjs').open('index.html');
  const run = (f, ...a) => w.run(`(async (...a) => { const { n, px, spot, said } = window.h, ix = window.ix, pixels = q => { let lit = 0; const x = ix.pixels(q); for (let i = 0; i < x.data.length; i += 4) if (x.data[i] > 20) lit++; return lit; }; return (${f})(...a); })(...${JSON.stringify(a)})`);
  try {
    console.log('graphics card:', await w.run('document.title')); await w.run(`${HELP}; 1`);
    const DOT = 'uniform vec2 People[32]; // points\nuniform int PeopleCount;\nvoid main() {\n  float a = 0.0;\n  for (int i = 0; i < PeopleCount; i++) a = max(a, step(distance(place(uv), People[i]), 60.0));\n  fragColour = vec4(vec3(a), 1.0);\n}';

    let r = await run(async DOT => { const o = []; for (const [Width, Height] of [[960, 540], [540, 960], [800, 800], [1200, 300]]) { const at = { x: 0.3 * 1000 * Width / Height, y: -220 }; const s = await px(n('shader', { Width, Height, Code: DOT, People: [at] })); const c = await px(n('renderer-2d', { Width, Height, Transparent: false, Background: { r: 0, g: 0, b: 0 }, Layers: [n('circle', { At: at, Radius: 60, Paint: [n('fill-paint', { Colour: { r: 1, g: 1, b: 1 } })] })] })); o.push({ Width, Height, s: spot(s), c: spot(c) }); } return { o, said: said() }; }, DOT);
    ok('a point of a list lies on the same pixels as a Circle at that point, round at every shape of picture', () => { assert.deepEqual(r.said, []); for (const x of r.o) { assert.ok(x.s.many > 20 && Math.abs(x.s.x - x.c.x) <= 0.6 && Math.abs(x.s.y - x.c.y) <= 0.6 && Math.abs(x.s.many - x.c.many) <= x.c.many * 0.03 + 4, JSON.stringify(x)); } });

    r = await run(async DOT => {
      const big = { Width: 400, Height: 200, Code: DOT }, o = {}, some = n => Array.from({ length: n }, (_, i) => ({ x: -900 + (i % 10) * 190, y: -400 + Math.floor(i / 10) * 180 }));
      const one = async more => { const p = await px(n('shader', { ...big, ...more }, 'list')); return { many: spot(p).many, said: said() }; };
      o.unwired = await one({}); o.two = await one({ People: some(2) }); o.gone = await one({ People: [] }); o.again = await one({ People: some(2) }); o.cut = await one({ People: some(40) }); o.all = await one({ People: some(32) }); o.wire = await one({ People: { x: 0, y: 0 } }); o.after = await one({});
      // A loop that does not ask how many there are finds nobody behind the last.
      o.forgot = spot(await px(n('shader', { Width: 400, Height: 200, Code: 'uniform vec2 People[32];\nvoid main() { float a = 0.0; for (int i = 0; i < 32; i++) a = max(a, step(distance(place(uv), People[i]), 60.0)); fragColour = vec4(vec3(a), 1.0); }', People: [{ x: 0, y: 0 }] }))).many;
      o.kinds = (await px(n('shader', { Width: 90, Height: 30, Code: 'uniform float N[3];\nuniform vec3 C[3];\nuniform int NCount;\nuniform int CCount;\nvoid main() { int i = int(uv.x * 3.0); fragColour = vec4(uv.y > 0.5 ? C[i] : vec3(N[i], float(NCount) / 4.0, float(CCount) / 4.0), 1.0); }', N: [0.2, 1], C: [{ r: 1, g: 0, b: 0 }] }))); o.kinds = [o.kinds.at(15, 25), o.kinds.at(45, 25), o.kinds.at(75, 25), o.kinds.at(15, 5), o.kinds.at(45, 5)];
      return o;
    }, DOT);
    const one = r.wire.many;
    ok('no wire and an empty list: nobody, and never the place of before; a long list is cut with a sentence', () => {
      assert.deepEqual([r.unwired.many, r.gone.many, r.after.many, r.forgot > 0], [0, 0, 0, true]); assert.ok(r.two.many > 100 && r.again.many === r.two.many, JSON.stringify(r));
      assert.deepEqual(r.cut.said, ['People got 40: the shader takes the first 32']); assert.equal(r.cut.many, r.all.many); assert.deepEqual(r.all.said, []); assert.ok(Math.abs(r.two.many - 2 * one) < one * 0.1, `${r.two.many} ${one}`); assert.ok(Math.abs(r.forgot - one) < one * 0.05, `${r.forgot} ${one}`);
    });
    ok('numbers and colours, each with its count; places behind the count hold 0', () => { const near = (a, b) => assert.ok(a.every((v, i) => Math.abs(v - b[i]) <= 1), `${JSON.stringify(r.kinds)}`); near(r.kinds[0], [51, 128, 64, 255]); near(r.kinds[1], [255, 128, 64, 255]); near(r.kinds[2], [0, 128, 64, 255]); near(r.kinds[3], [255, 0, 0, 255]); near(r.kinds[4], [0, 0, 0, 255]); });

    // The line of the count is forgotten: the app adds it, the picture is the same, and a fault is still said at the author's line.
    r = await run(async DOT => {
      const big = { Width: 400, Height: 200, People: [{ x: 0, y: 0 }, { x: 300, y: 0 }] }, one = async Code => spot(await px(n('shader', { ...big, Code }, 'count'))).many;
      return { with: await one(DOT), without: await one(DOT.replace('uniform int PeopleCount;\n', '')), said: said() };
    }, DOT);
    ok('a list whose count has no line draws as with the line', () => { assert.ok(r.with > 100 && r.without === r.with, JSON.stringify(r)); assert.deepEqual(r.said, []); });

    // What the skill of the Shader says of bending: a ring of 200 round a person, read nearer to them, is seen further out; with + further in.
    r = await run(async () => {
      const see = async sign => { const Code = `uniform vec2 People[2];\nvoid main() { vec2 at = place(uv); vec2 q = at ${sign} normalize(at - People[0]) * 100.0; fragColour = vec4(vec3(step(abs(distance(q, People[0]) - 200.0), 20.0)), 1.0); }`; const p = await px(n('shader', { Width: 1000, Height: 1000, Code, People: [{ x: 0, y: 0 }] }, 'bend')); return [p.at(600, 500)[0], p.at(800, 500)[0]]; };
      return { away: await see('-'), towards: await see('+') };
    });
    ok('reading nearer to a place bends a pattern away from it, and with + towards it', () => assert.deepEqual(r, { away: [0, 255], towards: [255, 0] }));

    // A material shares the code: the same lists, the same helpers. It shines green where its count says 2, and red where nearest and the list say so.
    r = await run(async () => {
      const Code = 'uniform vec2 People[8];\nuniform int PeopleCount;\nvoid main() { int i = nearest(People, PeopleCount, vec2(0.0)); colour = vec3(0.0); glow = vec3(i >= 0 && People[i].x == 5.0 ? 1.0 : 0.0, float(PeopleCount) * 0.5, 0.0); }';
      const see = async People => { const x = n('renderer-3d', { Width: 200, Height: 200, Scene: [n('sphere', { Radius: 400, Detail: 16, Material: n('shader-material', { Code, People }, 'm') }, 's')] }, 'r'); await ix.draw(x); await ix.wait(300); return (await px(x)).at(100, 100).slice(0, 2); };
      return { two: await see([{ x: 900, y: 0 }, { x: 5, y: 0 }]), none: await see([]), said: said() };
    });
    ok('a ShaderMaterial reads a list and its count too, and an empty one is nobody', () => { assert.deepEqual(r.said, []); assert.ok(r.two[0] > 200 && r.two[1] > 200, JSON.stringify(r)); assert.ok(r.none[0] < 80 && r.none[1] < 80, JSON.stringify(r)); });

    // ── The helpers against Show's own GLSL ──
    const load = p => import(pathToFileURL(path.resolve(__dirname, p)));
    const show = (await load('../../../plugins/shader/src/glslLib.ts')).LIB.tracking, { LIBRARY } = await load('../src/shaders/lib.ts');
    const ours = ['place', 'toward', 'local', 'falloff', 'nearest', 'field'].map(k => LIBRARY.find(h => h.name === k)).map(h => (h.list ? h.list(16) : h.code)).join('\n');
    const cases = [];
    for (const [aspect, high] of [[16 / 9, 3.125], [5.825 / 3.125, 3.125], [1, 4], [0.5, 2.5]]) {
      const people = [[0.2, 0.3, 0], [0.55, 0.72, 90], [0.8, 0.4, 225], [0.5, 0.5, 340]];
      for (const count of [0, 1, 4]) for (const uv of [[0.21, 0.31], [0.6, 0.6], [0.9, 0.1], [0.48, 0.55], [0.05, 0.95]]) cases.push({ aspect, high, people, count, uv, radius: 1.2 });
    }
    r = await run((show, ours, cases) => {
      const c = document.createElement('canvas'); c.width = 4; c.height = 1; const gl = c.getContext('webgl2'); gl.getExtension('EXT_color_buffer_float');
      const src = `#version 300 es\nprecision highp float; precision highp int; out vec4 o;\nuniform vec4 iPeople[48]; uniform vec4 iPeopleMotion[48]; uniform int iPeopleCount[3]; uniform vec2 iTrackZone[3]; uniform float iAspect;\nuniform vec2 resolution; uniform vec2 uv; uniform vec2 People[16]; uniform float Ways[16]; uniform int PeopleCount; uniform float R; uniform int Ours;\n${show}\n${ours}\nvoid main() {\n int x = int(gl_FragCoord.x), k = 0;\n if (Ours == 0) { vec3 n = artluxNearestPerson(0, uv, R, 0, 0, 0.0); k = max(int(n.y), 0); vec2 l = artluxPersonLocal(0, k, uv, 0, 0, 0.0); float f = 1.0 - smoothstep(0.0, R, n.x);\n  o = n.y < 0.0 ? vec4(-1.0, 0.0, 0.0, 0.0) : x == 0 ? vec4(n.y, n.x, f, n.z) : vec4(l, artluxPersonLocal(0, 1, uv, 0, 0, 0.0)); }\n else { float unit = 1000.0 / iTrackZone[0].y; vec2 at = place(uv); k = nearest(People, PeopleCount, at); float far = k < 0 ? 0.0 : distance(at, People[k]);\n  o = k < 0 ? vec4(-1.0, 0.0, 0.0, 0.0) : x == 0 ? vec4(float(k), far / unit, falloff(far, R * unit), field(People, PeopleCount, at, R * unit)) : vec4(local(at, People[k], Ways[k]) / unit, local(at, People[1], Ways[1]) / unit); }\n}`;
      const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
      const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, '#version 300 es\nvoid main() { gl_Position = vec4(vec2((gl_VertexID << 1) & 2, gl_VertexID & 2) * 2.0 - 1.0, 0.0, 1.0); }')); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, src)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); gl.useProgram(p);
      const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, 2, 1); gl.bindFramebuffer(gl.FRAMEBUFFER, gl.createFramebuffer()); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0); gl.viewport(0, 0, 2, 1);
      const at = n => gl.getUniformLocation(p, n), out = [];
      for (const k of cases) {
        const W = k.high * k.aspect, pos = new Float32Array(192), motion = new Float32Array(192), pts = new Float32Array(32).fill(1e7), ways = new Float32Array(16);
        k.people.slice(0, k.count).forEach(([u, v, direction], i) => {
          // Show: uv with y up, a heading in radians, 0 to the right, turning to the left. The same person for us: units of the picture, y down, degrees from up, clockwise.
          pos.set([u, v, (90 - direction) * Math.PI / 180, 1], i * 4); motion.set([0, 0, i + 1, 0], i * 4);
          pts.set([(u - 0.5) * 1000 * k.aspect, (0.5 - v) * 1000], i * 2); ways[i] = direction;
        });
        gl.uniform4fv(at('iPeople'), pos); gl.uniform4fv(at('iPeopleMotion'), motion); gl.uniform1iv(at('iPeopleCount'), [k.count, 0, 0]); gl.uniform2fv(at('iTrackZone'), [W, k.high, W, k.high, W, k.high]); gl.uniform1f(at('iAspect'), k.aspect);
        gl.uniform2f(at('resolution'), 1000 * k.aspect, 1000); gl.uniform2f(at('uv'), ...k.uv); gl.uniform2fv(at('People'), pts); gl.uniform1fv(at('Ways'), ways); gl.uniform1i(at('PeopleCount'), k.count); gl.uniform1f(at('R'), k.radius);
        const both = [0, 1].map(o => { gl.uniform1i(at('Ours'), o); gl.drawArrays(gl.TRIANGLES, 0, 3); const d = new Float32Array(8); gl.readPixels(0, 0, 2, 1, gl.RGBA, gl.FLOAT, d); return [...d]; });
        out.push(both);
      }
      return out;
    }, show, ours, cases);
    ok(`nearest, how far, falloff, field and local give Show's numbers (${cases.length} places, 4 shapes of picture)`, () => {
      let compared = 0;
      r.forEach(([a, b], i) => { for (let j = 0; j < 8; j++) { if (cases[i].count < 2 && j >= 6) continue; assert.ok(Math.abs(a[j] - b[j]) < 2e-3, `case ${JSON.stringify(cases[i])} number ${j}: Show ${a[j]}, ours ${b[j]}`); compared++; } });
      assert.ok(compared > 300 && r.some(([a]) => a[1] > 1) && r.some(([a]) => a[3] > 1), `${compared}`);
    });

    if (speed) {
      const CODES = {
        'loop: rings around each': 'uniform vec2 People[100];\nuniform int PeopleCount;\nvoid main() {\n  vec2 at = place(uv);\n  float a = 0.0;\n  for (int i = 0; i < PeopleCount; i++) a += 0.5 * falloff(distance(at, People[i]), 200.0);\n  fragColour = vec4(vec3(a), 1.0);\n}',
        'nearest and local': 'uniform vec2 People[100];\nuniform float Ways[100];\nuniform int PeopleCount;\nvoid main() {\n  vec2 at = place(uv);\n  int i = nearest(People, PeopleCount, at);\n  vec2 p = i < 0 ? vec2(1e6) : local(at, People[i], Ways[i]);\n  fragColour = vec4(vec3(step(abs(length(p) - 80.0), 6.0) + field(People, PeopleCount, at, 150.0) * 0.3), 1.0);\n}',
      };
      r = await run(async CODES => { const o = [];
        for (const [name, Code] of Object.entries(CODES)) for (const many of [0, 30, 100]) {
          const at = t => Array.from({ length: many }, (_, i) => ({ x: Math.cos(i * 2.4 + t * 0.01) * (100 + i * 8), y: Math.sin(i * 2.4 + t * 0.01) * (60 + i * 4) })), x = n('shader', { Width: 1920, Height: 1080, Code, People: at(0), Ways: Array(many).fill(30) }, 'speed'), l = []; await ix.draw(x); const { with: _, ...d } = x, programs = ix.renderer.info.programs.length;
          for (let i = 0; i < 120; i++) { ix.drawer.tell([{ ...d, in: { ...d.in, People: at(i) } }], []); ix.drawer.pictures(['0/speed'], { t: 5000 + i * 16, dt: 16, seed: 1 }); await ix.wait(3); const g = ix.drawer.stats().gpu; if (i > 40 && g !== null) l.push(g); }
          l.sort((a, b) => a - b);
          // The card's clock, and beside it the whole way: 100 images one after the other, then one pixel read back, which waits for all of them.
          const gl = ix.renderer.getContext(), one = new Uint8Array(4), sync = p => { ix.drawer.show(p, 0, 0, 1, 1); gl.readPixels(0, ix.canvas.height - 1, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, one); };
          let p = null; const step = i => { ix.drawer.tell([{ ...d, in: { ...d.in, People: at(i) } }], []); p = ix.drawer.pictures(['0/speed'], { t: 9000 + i * 16, dt: 16, seed: 1 }).get('0/speed'); };
          step(120); sync(p); const began = performance.now(); for (let i = 121; i < 221; i++) { step(i); sync(p); } const whole = (performance.now() - began) / 100;
          const drawn = pixels(p);
          o.push([name, many, l[l.length >> 1], ix.renderer.info.programs.length - programs, said(), whole, drawn]); ix.drawer.tell([], ['0/speed']);
        } return o; }, CODES);
      for (const [name, many, ms, programs, said, whole, lit] of r) console.log(`       ${name.padEnd(26)} ${String(many).padStart(3)} people at 1920 x 1080: card clock ${ms?.toFixed(2)} ms, a whole image drawn and waited for ${whole.toFixed(2)} ms, ${lit} pixels lit, ${programs} new programs${said.length ? ` ${said}` : ''}`);
      ok('walking people compile nothing anew', () => assert.ok(r.every(x => x[3] === 0 && !x[4].length)));
    }
    // The processor's driver warns about three.js's own lighting, with any material at all.
    const e = [...new Set(w.errors)].filter(x => !/warning X4122/.test(x)); ok('nothing is written to the console', () => assert.deepEqual(e, []));
  } catch (e) { console.log([...new Set(w.errors)].join('\n').slice(0, 3000)); throw e; } finally { await w.stop(); }
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
