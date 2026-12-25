// The author's own surface inside three.js: every name of three.js as a name of theirs, faults that only the real program has, many versions.
import { renderer } from './main.ts'; // by a name: an import without one is left out ("sideEffects": false)
import { hidden } from '../../src/shaders/names.ts';
import { key, n, tree, type Node } from './kit.ts';

const ix = window.ix, gl = renderer.getContext() as WebGL2RenderingContext, THREE = ix.THREE;
const S = { Width: 96, Height: 54 };
const told = () => ix.drawer.said().problems.map(p => ({ line: p.line ?? 0, text: p.text })), forget = (x: Node) => ix.drawer.tell([], tree(x).map(key));
/** The middle of a ball that shines by itself, so no light counts. */
const middle = (p: { width: number; height: number } | null): number[] => { if (!p) return []; const i = ix.pixels(p as never), k = (Math.floor(i.height / 2) * i.width + Math.floor(i.width / 2)) * 4; return [...i.data.slice(k, k + 4)]; };
const ball = (Code: string, more: Record<string, unknown> = {}, extra: Node[] = [], id?: string): Node => n('renderer-3d', { ...S, Scene: [n('sphere', { Radius: 400, Detail: 16, Material: n('shader-material', { Code, ...more } as never, id && `${id}-m`) }, id && `${id}-s`), ...extra] }, id);
const lit = (m: string) => `void main() { colour = vec3(0.0); roughness = 1.0; glow = ${m}; }`;

/** All words that stand in the shaders of three.js, as they are written and as the driver gets them. */
let known: string[] | null = null;
function words(): string[] {
  if (known) return known;
  const seen = new Set<string>(), take = (s: string) => { for (const m of s.matchAll(/\b[A-Za-z_]\w*/g)) seen.add(m[0]); };
  for (const s of [...Object.values(THREE.ShaderChunk), ...Object.values(THREE.ShaderLib).flatMap(l => [l.vertexShader, l.fragmentShader])]) take(s.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, ''));
  for (const p of ix.renderer.info.programs as unknown as { vertexShader: WebGLShader; fragmentShader: WebGLShader }[]) for (const s of [p.vertexShader, p.fragmentShader]) if (gl.isShader(s)) take(gl.getShaderSource(s) ?? '');
  // GLSL's own words cannot be a name; ours are given.
  return known ??= [...seen].filter(w => hidden(w).startsWith('ixa') && !w.includes('__') && w !== 'main').sort();
}
const FORMS: Record<string, { top(w: string, i: number): string; use(w: string): string }> = {
  const: { top: w => `const float ${w} = 1.0;`, use: w => w },
  define: { top: w => `#define ${w} 1.0`, use: w => w },
  macro: { top: w => `#define ${w}(x) (x)`, use: w => `${w}(1.0)` },
  function: { top: w => `float ${w}(float x) { return x; }`, use: w => `${w}(1.0)` },
  uniform: { top: w => `uniform float ${w}; // 1`, use: w => w },
  global: { top: w => `float ${w} = 1.0;`, use: w => w },
  struct: { top: (w, i) => `struct ${w} { float ${w === 'x' ? 'y' : 'x'}; }; float make${i}(float ${w}) { return ${w}; }`, use: w => `${w}(1.0).${w === 'x' ? 'y' : 'x'}` },
  part: { top: (w, i) => `struct Own${i} { float ${w}; }; float part${i}(Own${i} o) { return o.${w}; }`, use: () => '' },
};
async function names(form: string, only?: string[]) {
  const f = FORMS[form]!, bad: string[] = [], reserved: string[] = []; let all = (only ?? words()).filter(w => form !== 'uniform' || /^[A-Za-z]/.test(w)), many = 0;
  const size = form === 'uniform' ? 48 : 60;
  for (let at = 0; at < all.length; at += size) {
    let list = all.slice(at, at + size), r: { c: number[]; said: { line: number; text: string }[] };
    for (;;) {
      const use = (w: string, i: number) => (form === 'part' ? `part${i}(Own${i}(1.0))` : f.use(w));
      const code = `${list.map((w, i) => f.top(w, i)).join('\n')}\nfloat allOfThem() { return (${list.map(use).join(' + ')}) / ${list.length}.0; }\nvec3 push(vec3 at, vec3 normal) { return at * allOfThem(); }\n${lit('vec3(allOfThem(), 0.0, 0.0)')}`;
      const x = ball(code, form === 'uniform' ? Object.fromEntries(list.map(w => [w.replaceAll('_', ' '), 1])) : {});
      r = { c: middle(await ix.draw(x, 100)), said: told() }; forget(x);
      const w = r.said[0] && list[r.said[0].line - 1];
      if (!w || !/belongs to GLSL|illegal|reserved|syntax|just before|is wrong here/i.test(r.said[0]!.text)) break;
      reserved.push(w); list = list.filter(y => y !== w);
    }
    many += list.length;
    if (r.said.length || !(r.c[0]! > 180 && r.c[1]! < 60 && r.c[2]! < 60)) bad.push(`${list[0]}…${list.at(-1)}: ${r.c} ${JSON.stringify(r.said)}`);
  }
  return { many, bad, reserved };
}

async function faults() {
  const green = lit('vec3(0.0, 0.8, 0.0)'), o: Record<string, unknown> = {};
  // Good on its own, but not where the surface is pushed: only the real program finds it.
  const only = 'vec3 push(vec3 at, vec3 normal) { return at; }\n\nvoid main() { glow = vec3(1.0, 0.0, 0.0); gl_FragDepth = 0.1; }';
  for (const [name, first, bad] of [['later', green, only], ['at once', only, only]] as const) {
    let x = ball(first, {}, [], `f-${name}`); const a = middle(await ix.draw(x, 100)), w = told(); x = ball(bad, {}, [], `f-${name}`); const seen: number[][] = [];
    ix.drawer.tell(tree(x), []); for (let i = 0; i < 60; i++) { seen.push(middle(ix.drawer.pictures([key(x)], { t: 200 + i, dt: 16, seed: 1 }).get(key(x)) ?? null)); await ix.wait(10); }
    const said = told(); x = ball(green, {}, [], `f-${name}`); const back = middle(await ix.draw(x, 900)); o[name] = { a, w, seen: [...new Set(seen.map(String))], said, back, after: told() }; forget(x);
  }
  // Twelve pictures are allowed, and too many together with lamps that have a picture and a shadow.
  const names = Array.from({ length: 12 }, (_, i) => `P${i}`), pics = Object.fromEntries(names.map((p, i) => [p, n('gradient-fx', { ...S, Angle: i * 7 })])), many = `${names.map(p => `uniform sampler2D ${p};`).join('\n')}\n${lit(`vec3(0.0, 0.0, 0.8) + 0.0 * (${names.map(p => `texture(${p}, uv).rgb`).join(' + ')})`)}`;
  const lamps = () => Array.from({ length: 4 }, (_, i) => n('spot-light', { Picture: n('noise-fx', S), Shadow: true, Transform: { kind: 'transform', m: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, i * 100, 900, 900, 1] } } as never, `lamp${i}`));
  let x = ball(many, pics); o.twelve = { c: middle(await ix.draw(x, 100)), said: told() }; forget(x);
  x = ball(green, {}, lamps(), 'scene'); const a = middle(await ix.draw(x, 100)); x = ball(many, pics, lamps(), 'scene'); const c = middle(await ix.draw(x, 200)); await ix.wait(300); const c2 = middle(await ix.draw(x, 300)); o.scene = { a, c, c2, said: told() }; forget(x);
  // A lamp is taken away, and it heals; the lamp comes back, and it is refused once more. Each time one try, not one for each image.
  const at = (k: number, code = many) => ball(code, code === many ? pics : {}, lamps().slice(0, k), 'heal'), tries: number[] = [], seen: { c: number[]; said: string[] }[] = [], link = gl.linkProgram; let links = 0; gl.linkProgram = function (p) { links++; return link.call(this, p); };
  await ix.draw(at(4, green), 100); let t = 200;
  for (const k of [4, 4, 1, 4, 1]) { links = 0; x = at(k); let p = await ix.draw(x, t += 100); for (let i = 0; i < 40; i++) { p = ix.drawer.pictures([key(x)], { t: t += 16, dt: 16, seed: 1 }).get(key(x)) ?? null; await ix.wait(5); } tries.push(links); seen.push({ c: middle(p), said: told().map(s => s.text) }); }
  gl.linkProgram = link; forget(x); o.heal = { tries, seen };
  return o;
}
/** From the moment a new code is told until it is seen, in ms, with an image every 16 ms. */
async function late(many = 25) {
  const o: number[] = []; let x!: Node;
  for (let i = 0; i <= many; i++) {
    const on = i % 2 === 1; x = ball(`uniform float Height; // 1\nvec3 push(vec3 at, vec3 normal) { return at + normal * noise(at / 50.0 + ${Math.random().toFixed(6)} + time) * Height; }\n${lit(on ? 'vec3(1.0, 0.0, 0.0)' : 'vec3(0.0, 1.0, 0.0)')}`, {}, [n('directional-light', { Shadow: true })], 'late');
    ix.drawer.tell(tree(x), []); const t0 = performance.now(); for (let k = 0; k < 600; k++) { const c = middle(ix.drawer.pictures([key(x)], { t: i * 10000 + k * 16, dt: 16, seed: 1 }).get(key(x)) ?? null); if (on ? c[0]! > 180 && c[1]! < 60 : c[1]! > 180 && c[0]! < 60) break; await ix.wait(16); }
    if (i) o.push(performance.now() - t0);
  }
  forget(x); o.sort((a, b) => a - b); return { middle: Math.round(o[o.length >> 1]!), slow: Math.round(o[Math.floor(o.length * 0.9)]!), said: told() };
}
/** Newer codes come before the driver is ready with the last: nothing may be left, and nothing written to the console. */
async function many() {
  const go = async (from: number, to: number, pause: number) => { let x!: Node; for (let i = from; i < to; i++) { x = ball(`vec3 push(vec3 at, vec3 normal) { return at + normal * ${(i % 7).toFixed(1)}; }\n${lit(`vec3(${(i / 1000).toFixed(4)}, 0.5, 0.0)`)}`, {}, [], 'many'); ix.drawer.tell(tree(x), []); ix.drawer.pictures([key(x)], { t: i * 16, dt: 16, seed: 1 }); await ix.wait(pause); } await ix.draw(x, to * 16); return x; };
  await go(0, 5, 60); const at = () => ({ programs: ix.renderer.info.programs!.length, textures: ix.renderer.info.memory.textures, geometries: ix.renderer.info.memory.geometries }), before = at();
  await go(5, 45, 60); const x = await go(45, 125, 1); for (let i = 0; i < 100 && ix.drawer.waiting().length; i++) { ix.drawer.pictures([key(x)], { t: 9000 + i, dt: 16, seed: 1 }); await ix.wait(20); } const after = at(), c = middle(await ix.draw(x, 20000)), said = told(); forget(x); return { before, after, c, said };
}
/** What only pixels know, in a surface that is pushed. */
async function pixels() {
  const o: Record<string, unknown> = {};
  for (const [k, use] of Object.entries({ fwidth: 'float w = fwidth(at.x) + dFdx(uv.x) + dFdy(uv.y);', discard: 'if (gl_FragCoord.x < 0.0 || !gl_FrontFacing) discard;', bias: 'float w = texture(Film, uv, 1.0).r;', 'step as a name': 'float step = 0.5, mix = step;' })) {
    const x = ball(`uniform sampler2D Film;\nvec3 push(vec3 at, vec3 normal) { return at; }\nvoid main() { ${use} colour = vec3(0.0); roughness = 1.0; glow = vec3(1.0, 0.0, 0.0); }`); o[k] = { c: middle(await ix.draw(x, 100)), said: told() }; forget(x);
  }
  return o;
}
Object.assign(window, { material: { words: async () => { await ix.draw(ball(lit('vec3(1.0)')), 50); return words().length; }, names, faults, many, pixels, late, forms: async () => Object.keys(FORMS) } });
