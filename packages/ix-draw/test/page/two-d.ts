// What test/two-d-real.cjs asks of the 2D sheet, on the real graphics card.
import mono from '@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-400-normal.woff2?url';
import type { Value } from '@artlux/ix-contracts';
import { cases, fill, hue, p, sheet, srt, stroke, swarm } from './cases-two-d.ts';
import { key, n, range, rgb, tree, type Node } from './kit.ts';

await import('./main.ts'); // Not a plain import: the package says that no file does something by itself, so it would be left out.
const ix = window.ix, black = { Background: rgb('#000000'), Transparent: false }, clear = { Transparent: true }, forget = (x: Node) => ix.drawer.tell([], tree(x).map(key));
const said = () => ix.drawer.said();
async function at(x: Node, ...where: [number, number][]): Promise<number[][]> { const t = (await ix.draw(x))!, i = ix.pixels(t), k = i.height / 1000; forget(x); return where.map(([a, b]) => { const o = (Math.round(i.height / 2 + b * k) * i.width + Math.round(i.width / 2 + a * k)) * 4; return [...i.data.subarray(o, o + 4)]; }); }
const png = async (x: Node, t = 0) => { const q = (await ix.draw(x, t))!; ix.drawer.show(q, 0, 0, q.width, q.height); const c = document.createElement('canvas'); c.width = q.width; c.height = q.height; c.getContext('2d')!.drawImage(ix.canvas, 0, 0, q.width, q.height, 0, 0, q.width, q.height); forget(x); return c.toDataURL(); };

const colours = async () => {
  const c = (o: Record<string, Value | Node[]>) => n('circle', { Radius: 300, ...o }), a = fill('#ff8000'), b = fill('#4080c0'), mix = (m: string, o = 1) => at(sheet([c({ Paint: [a] }), n('group-2d', { Mix: m, Opacity: o, Layers: [c({ Paint: [b] })] })], clear), [0, 0]);
  return {
    red: await at(sheet(c({ Paint: [fill('#ff0000')] }), clear), [0, 0], [600, 0]), half: await at(sheet(c({ Paint: [fill('#ff8000', 0.5)] }), clear), [0, 0]), ground: await at(sheet(c({ Paint: [fill('#ff0000', 0.5)] }), { Background: rgb('#0000ff'), Transparent: false }), [0, 0], [600, 0]),
    group: await at(sheet(n('group-2d', { Opacity: 0.5, Layers: [c({ Paint: [fill('#ff0000')] }), c({ Paint: [fill('#00ff00')] })] }), clear), [0, 0]),
    Add: await mix('Add'), Multiply: await mix('Multiply'), Screen: await mix('Screen'), Difference: await mix('Difference'), over: await mix('Over', 0.5),
    mask: await at(sheet(n('mask-2d', { Layers: [n('rectangle', { Width: 1000, Height: 800 })], Mask: c({ Paint: [fill('#ff0000', 0.5)] }) }), clear), [0, 0], [400, 0]),
    picture: await at(sheet(n('draw-picture', { Height: 500, Picture: sheet(c({ Paint: [fill('#ff8000', 0.5)] }), clear) }), clear), [0, 0], [240, 0], [600, 0]),
    gradient: await at(sheet(n('rectangle', { Width: 1000, Height: 1000, Paint: [n('gradient-paint', { From: rgb('#ff0000'), To: rgb('#0000ff') })] }), clear), [-499, 0], [0, 0], [498, 0]),
    upright: await at(sheet(n('draw-picture', { Height: 1000, Picture: sheet(n('rectangle', { At: p(0, -400) }), black) }), clear), [0, -400], [0, 400]),
  };
};
/** A paint with an empty list draws nothing, by the canvas and by the card; what else is on the sheet stays, and nobody complains. */
const empties = async () => {
  const out: Record<string, unknown[]> = {}, beside = n('rectangle', { At: p(600, 0), Paint: [fill('#00ff00')] }); said();
  for (const [use, pin] of [['fill-paint', 'Colour'], ['fill-paint', 'Opacity'], ['stroke', 'Colour'], ['stroke', 'Width'], ['gradient-paint', 'From'], ['gradient-paint', 'To'], ['gradient-paint', 'Opacity']] as const) for (const many of [1, 300]) for (const soft of [false, true]) {
    const ink = n(use, { [pin]: [] }), c = n('circle', { Radius: 100, At: Array.from({ length: many }, () => p(0, 0)), Paint: [soft ? n('soft', { Paint: ink, Glow: 5 }) : ink] }), r = await at(sheet([c, beside], clear), [0, 0], [100, 0], [600, 0]); out[`${use} ${pin} ${many}${soft ? ' soft' : ''}`] = [...r, ...said().problems];
  }
  out['Text'] = [...await at(sheet([n('text-2d', { Text: 'HHH', Size: 300, Paint: [n('fill-paint', { Colour: [] })] }), beside], clear), [0, 0], [-100, 0], [600, 0]), ...said().problems];
  out['Background'] = [...await at(sheet(beside, { Background: [], Transparent: false }), [0, 0], [-600, 0], [600, 0]), ...said().problems]; return out;
};
/** The same things once on the canvas and once by the card: with a Soft that does nothing they are painted. */
const same = async () => {
  const many = 60, spots = range(6, -400, 400).flatMap(y => range(10, -800, 800).map(x => p(x + y / 7.3, y + x / 91))), far = Array.from({ length: 240 }, () => p(90_000, 0)), out: Record<string, { mean: number; worst: number; far: number }> = {};
  const inks: Record<string, () => Node[]> = { fill: () => [fill(['#ff5964', '#ffe74c'], [1, 0.6])], stroke: () => [stroke('#35a7ff', range(many, 1, 14))], both: () => [fill('#ff5964'), stroke('#ffffff', 5)], linear: () => [n('gradient-paint', { From: rgb('#ffe74c'), To: rgb('#6a1b9a'), Angle: 30 })], radial: () => [n('gradient-paint', { From: rgb('#ffe74c'), To: rgb('#6a1b9a'), Kind: 'Radial' })], around: () => [n('gradient-paint', { From: rgb('#ffe74c'), To: rgb('#6a1b9a'), Kind: 'Around' })], flat: () => [stroke('#ffffff', range(many, 1, 14), { Ends: 'Flat' })] };
  const kinds: [string, string, Record<string, Value>, string[]][] = [
    ['rectangle', 'rectangle', { Width: range(many, 2, 120), Height: 60 }, ['fill', 'stroke', 'both', 'linear', 'radial', 'around']], ['turned', 'rectangle', { Width: 90, Height: 50, Transform: srt(0, 0, 13) }, ['fill', 'stroke', 'linear']], ['round', 'rectangle', { Width: 100, Height: 60, Round: range(many, 1, 40), Transform: srt(0, 0, 5) }, ['fill', 'stroke']],
    ['circle', 'circle', { Radius: range(many, 2, 60) }, ['fill', 'stroke', 'both', 'radial']], ['small', 'circle', { Radius: range(many, 0.3, 4) }, ['fill']], ['ellipse', 'circle', { Radius: 20, Transform: srt(0, 0, 20, 2, 0.8) }, ['fill', 'stroke']], ['arc', 'arc', { Radius: 60, Inside: range(many, 0, 58), From: range(many, 0, 1), To: range(many, 0.1, 1.9) }, ['fill', 'linear']],
    ['star', 'star', { Radius: 60, Inside: range(many, 0.2, 1), Transform: srt(0, 0, 9) }, ['fill', 'stroke', 'around']]];
  const painted = (x: Node): Node => n('soft', { Paint: x, Blur: 0, Glow: 0, Shadow: 0 });
  const compare = async (name: string, make: (more: boolean) => Node) => {
    const [a, b] = [make(false), make(true)].map(l => sheet(l, { ...black, Width: 1920, Height: 1080 })), x = ix.pixels((await ix.draw(a!))!), y = ix.pixels((await ix.draw(b!))!); let sum = 0, worst = 0, off = 0, on = 0;
    for (let i = 0; i < x.data.length; i++) { if (i % 4 === 3) continue; const d = Math.abs(x.data[i]! - y.data[i]!); if (x.data[i]! || y.data[i]!) on++; sum += d; if (d > worst) worst = d; if (d > 48) off++; }
    out[name] = { mean: +(sum / on).toFixed(3), worst, far: +(off / on * 100).toFixed(3) }; forget(a!); forget(b!);
  };
  for (const [name, use, set, ps] of kinds) for (const ink of ps) await compare(`${name} ${ink}`, more => n(use, { ...set, At: more ? [...spots, ...far] : spots, Paint: more ? inks[ink]!() : inks[ink]!().map(painted) }));
  for (const ink of ['stroke', 'flat', 'fill']) await compare(`line ${ink}`, more => n('line', { From: more ? [...spots, ...far] : spots, To: [...spots, ...more ? far : []].map((q, i) => p(q.x + 60 * Math.cos(i), q.y + 60 * Math.sin(i))), Paint: more ? inks[ink]!() : inks[ink]!().map(painted) }));
  // Blurred discs: a gradient from a colour to the same one is painted on the canvas, the plain colour is not.
  for (const [k, blur, radius] of [['little', 0.6, 3], ['soft', 4, 20], ['more than itself', 12, 6], ['wide', 15, 40]] as const) await compare(`blurred ${k}`, more => n('circle', { At: spots, Radius: range(many, radius / 2, radius), Paint: [n('soft', { Blur: blur, Paint: more ? fill('#ff5964') : n('gradient-paint', { From: rgb('#ff5964'), To: rgb('#ff5964') }) })] }));
  return out;
};
/** Lines both ways, seen near: canvas on the left, card on the right. */
const near = async (use = 'line', set: Record<string, Value | Node[]> = { From: p(-800, -400), To: range(8, 0, 7).map(i => p(-700, -400 + i * 12)), Paint: [stroke('#ffffff', range(8, 1, 6), { Ends: 'Flat' })] }) => {
  const c = document.createElement('canvas'), g = c.getContext('2d')!; c.width = 1200; c.height = 600; g.imageSmoothingEnabled = false;
  for (const more of [0, 1]) { const x = sheet([n(use, set), n(use, { ...set, At: p(9e4, 0), Transform: Array.from({ length: more ? 300 : 1 }, () => srt(9e4, 0)) })], { ...black, Width: 1920, Height: 1080 }), q = (await ix.draw(x))!; ix.drawer.show(q, 0, 0, 1920, 1080); g.drawImage(ix.canvas, 90, 100, 120, 120, more * 600, 0, 600, 600); forget(x); }
  return c.toDataURL();
};
const speed = async (images = 60) => {
  const gl = ix.renderer.getContext(), px = new Uint8Array(4), time = async (make: (t: number) => Node, still = false) => { const js: number[] = [], all: number[] = []; let first: Node | null = null;
    for (let i = 0; i < images; i++) { const x: Node = still && first ? first : make(i * 16), a = performance.now(); if (!first) { first = x; ix.drawer.tell(tree(x), []); } else if (!still) { const old = tree(first), now = tree(x); ix.drawer.tell(now.map((d, k) => ({ ...d, node: old[k]!.node, in: Object.fromEntries(Object.entries(d.in).map(([q, v]) => [q, Array.isArray(v) && (v[0] as { kind?: string })?.kind === 'ref' || (v as { kind?: string })?.kind === 'scene' ? old[k]!.in[q]! : v])) })), []); }
      const b = performance.now(); ix.drawer.pictures([key(first!)], { t: i * 16, dt: 16, seed: 1 }); const c = performance.now(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); const d = performance.now(); void a; js.push(c - b); all.push(d - b); if (i % 20 === 19) await ix.wait(0); }
    said(); forget(first!); const mid = (l: number[]) => +l.slice(10).sort((a, b) => a - b)[Math.floor((l.length - 10) / 2)]!.toFixed(2), top = (l: number[]) => +l.slice(10).sort((a, b) => a - b).at(-2)!.toFixed(2); return { js: mid(js), all: mid(all), slow: top(all) }; };
  const big = { ...black, Width: 1920, Height: 1080 }, N = 10_000, spots = (t: number, many = N) => Array.from({ length: many }, (_, i) => p((i * 37.7 + t / 8) % 1700 - 850, i * 91.3 % 980 - 490)), many = { Colour: Array.from({ length: 300 }, (_, i) => hue(i, 300)) }, photo = sheet(n('circle', { Radius: 400 }));
  return {
    circles: await time(t => sheet(n('circle', { At: spots(t), Radius: 5, Paint: [n('fill-paint', many)] }), big)), lines: await time(t => { const a = spots(t); return sheet(n('line', { From: a, To: a.map(q => p(q.x + 40, q.y + 25)), Paint: [n('stroke', { ...many, Width: 2 })] }), big); }),
    'group of 10,000': await time(t => { const a = spots(t); return sheet(n('group-2d', { Transform: a.map(q => srt(q.x, q.y)), Layers: [n('circle', { Radius: 5, Paint: [n('fill-paint', many)] })] }), big); }),
    'pictures 1,000': await time(t => sheet(n('draw-picture', { At: spots(t, 1000), Height: 40, Picture: photo }), big)), 'words 1,000': await time(t => sheet(n('text-2d', { At: spots(t, 1000), Text: ['one', 'two', 'three'], Size: 14 }), big)), 'words 10,000': await time(t => sheet(n('text-2d', { At: spots(t), Text: ['one', 'two', 'three'], Size: 14 }), big)),
    'paths 2,000': await time(t => { const a = spots(t, 2000); return sheet(n('path', { 'SVG Path': 'M0 9C-16 -2 -9 -13 0 -5C9 -13 16 -2 0 9Z', Transform: a.map(q => srt(q.x, q.y)), Paint: [fill('#ff5964')] }), big); }), 'glow of 2,000': await time(t => sheet(n('circle', { At: spots(t, 2000), Radius: 5, Paint: [n('soft', { Paint: fill('#ff5964'), Glow: 10 })] }), big)), 'dots 2,000': await time(t => swarm(t)), 'nothing moves': await time(() => sheet(n('text-2d', { At: spots(0, 500), Size: 14 }), big), true),
  };
};
const leak = async () => {
  const all = cases().map(c => c.of), gc = (window as unknown as { gc?: () => void }).gc, mem = () => ({ ...ix.renderer.info.memory }), heap = async () => { gc?.(); await ix.wait(50); gc?.(); return Math.round((performance as unknown as { memory: { usedJSHeapSize: number } }).memory.usedJSHeapSize / 1e5) / 10; };
  const round = async (times: number) => { for (let i = 0; i < times; i++) { const x = all[i % all.length]!; ix.drawer.tell(tree(x), []); ix.drawer.pictures([key(x)], { t: i, dt: 16, seed: 1 }); said(); forget(x); if (i % 10 === 9) await ix.wait(0); } await ix.wait(5200); ix.drawer.pictures([], { t: 0, dt: 0, seed: 1 }); };
  await round(all.length); const before = mem(), h0 = await heap(); await round(200); return { before, after: mem(), heap: [h0, await heap()] };
};
const others = async () => {
  const out: Record<string, unknown> = {}, font = mono.replace(/^\//, '');
  // Text that did not change is not drawn again when what lies under it moves.
  let words = 0; const proto = OffscreenCanvasRenderingContext2D.prototype, was = proto.fillText; proto.fillText = function (...a) { words++; return was.apply(this, a); };
  const ground = sheet(n('circle', {}), clear), x = sheet([n('draw-picture', { Picture: ground }), n('text-2d', {})], clear); await ix.draw(x); await ix.wait(200); await ix.draw(x); words = 0;
  for (let i = 0; i < 10; i++) { ground.with[0]!.in.Radius = 50 + i; ix.drawer.tell([{ ...ground.with[0]!, in: { ...ground.with[0]!.in } }], []); ix.drawer.pictures([key(x)], { t: 100 + i, dt: 16, seed: 1 }); } out.words = words; forget(x);
  // Words that move, in a group that moves and turns: not one letter is painted, and they are as sharp as if they were. At rest they are painted once more.
  const word = n('text-2d', { Text: 'Depth 13 m', Size: 60 }), sign = n('path', { 'SVG Path': 'M0 9C-16 -2 -9 -13 0 -5C9 -13 16 -2 0 9Z', At: p(0, 60) }), hold = n('group-2d', { Layers: [word, sign], Transform: srt(0, 0) }), y = sheet(hold, clear), place = (k: number) => srt(k * 7.31, k * 3.17, k * 0.7);
  const go = (k: number, t: number) => { ix.drawer.tell([{ ...hold, in: { ...hold.in, Transform: place(k) } }], []); return ix.pixels(ix.drawer.pictures([key(y)], { t, dt: 16, seed: 1 }).get(key(y))!).data; }, far = (a: ArrayLike<number>, b: ArrayLike<number>) => { let s = 0, on = 0; for (let i = 3; i < a.length; i += 4) { s += Math.abs(a[i]! - b[i]!); if (a[i] || b[i]) on++; } return +(s / on).toFixed(2); };
  await ix.draw(y); words = 0; let last = go(0, 500); for (let k = 1; k < 12; k++) last = go(k, 500 + k); const painted = words; go(11, 520); const rest = go(11, 521), again = words, z = sheet(n('group-2d', { Layers: [n('text-2d', { Text: 'Depth 13 m', Size: 60 }), n('path', { ...sign.in })], Transform: place(11) }), clear), fresh = ix.pixels((await ix.draw(z))!).data;
  out.moving = { painted, again: again - painted, far: far(last, fresh), rest: far(rest, fresh) }; forget(y); forget(z); proto.fillText = was;
  const f = n('text-2d', { Text: 'mono', Font: font }), s = sheet(f, black), g = sheet(n('text-2d', { Text: 'mono' }), black); const [a, b] = [ix.pixels((await ix.draw(s))!).data, ix.pixels((await ix.draw(g))!).data]; out.fontFile = { differs: a.some((v, i) => Math.abs(v - b[i]!) > 100), said: said().problems.map(q => q.text) }; forget(s); forget(g);
  // Half of the letters: the left half is there to the last point, the right half is empty.
  { const draw = async (Part: number) => { const q = sheet(n('text-2d', { Text: 'HIHIH\nHIHIH', Size: 200, Part }), black), d = ix.pixels((await ix.draw(q))!); forget(q); return d; }, all = await draw(1), some = await draw(0.8), none = await draw(0), low = all.height >> 1; let same = true, last = 0, rest = 0; for (let y = 0; y < all.height; y++) for (let x = 0; x < all.width; x++) { const o = (y * all.width + x) * 4, a = all.data[o]!, b = some.data[o]!; if (y < low) same &&= a === b; else { last += a; rest += b; } } out.part = { same, share: Math.round(rest / last * 100) / 100, none: none.data.some((v, i) => i % 4 < 3 && v > 0) }; }
  const no = sheet(n('text-2d', { Font: 'assets/none.ttf' })); await ix.draw(no); out.fontMissing = said().problems.map(q => q.text); forget(no);
  const dot = n('circle', { Radius: 60, At: p(-300, 0) }), keep = sheet(dot, { ...clear, Clear: false }), px = (q: number) => { const i = ix.pixels(ix.drawer.pictures([key(keep)], { t: q, dt: 16, seed: 1 }).get(key(keep))!); return [-300, 0, 300].map(v => i.data[(270 * i.width + 480 + Math.round(v * 0.54)) * 4 + 3]); };
  ix.drawer.tell(tree(keep), []); const one = px(1); ix.drawer.tell([{ ...dot, in: { ...dot.in, At: p(300, 0) } }], []); out.kept = [one, px(2)]; ix.drawer.view(key(keep), { angle: 45, helpers: false }); ix.drawer.pictures([`${key(keep)}#view`], { t: 3, dt: 16, seed: 1 }); out.keptAfterView = px(4); forget(keep);
  const touch = n('touch-2d', { Layers: [n('circle', { Radius: 60, At: [p(-200, 0), p(200, 0)] })] }), t = sheet([touch, n('rectangle', { Width: 900, Height: 20 })], clear); await ix.draw(t); said(); const hits = [ix.drawer.tap(key(t), p(200, 0), 'down', 1), ix.drawer.tap(key(t), p(0, 0), 'down', 2), ix.drawer.tap(key(t), p(210, 0), 'up', 1)]; const q = said(); out.touch = { hits, outs: q.outs.map(o => `${o.pin} ${o.pin === 'At' ? JSON.stringify(o.value) : String(o.value)}`), events: q.events.map(e => e.pin) };
  ix.drawer.tap(key(t), p(200, 0), 'down', 3); said(); ix.drawer.tell([], [key(touch)]); out.gone = said().outs.map(o => `${o.pin} ${String(o.value)}`); ix.drawer.tap(key(t), p(200, 0), 'up', 3); forget(t);
  const looks: Record<string, string> = {}; for (const [name, l] of Object.entries({ layer: n('text-2d', { At: p(900, 900), Size: 9 }), paint: n('stroke', { Width: 20, Dash: 40 }), glow: n('soft', { Glow: 20, Paint: fill('#35a7ff') }) })) { ix.drawer.tell(tree(l), []); let r = null; for (let i = 0; i < 30; i++) { r = ix.drawer.look({ kind: 'ref', of: name === 'layer' ? 'layer' : 'paint', run: 0, node: l.node }, 200, { t: i, dt: 0, seed: 1 }); await ix.wait(10); } if (r) { const i = ix.pixels(r); looks[name] = `${i.data.filter((v, k) => k % 4 === 3 && v > 200).length} of ${i.width * i.height}`; } else looks[name] = 'none'; forget(l); } out.looks = looks;
  const huge = sheet([n('rectangle', { Width: 1000, Height: 1000, Paint: [fill('#ff0000')] }), n('text-2d', { Size: 600 })], { ...black, Width: 4096, Height: 4096 }), h = (await ix.draw(huge))!; out.size = [h.width, h.height]; forget(huge);
  const pic = sheet(n('circle', {}), clear), turns = sheet(range(80, 0, 79).flatMap(() => [n('draw-picture', { Picture: pic }), n('text-2d', {})]), clear); await ix.draw(turns); out.turns = said().problems.length; forget(turns);
  const flood = sheet(n('group-2d', { Transform: Array.from({ length: 11 }, () => srt()), Layers: [n('circle', { Radius: Array(10_000).fill(1) })] }), clear); await ix.draw(flood); out.flood = said().problems.length; forget(flood);
  // A group that fades in a group that fades, and moves: nothing stays where it was before.
  const mote = n('circle', { Radius: 80, At: p(-600, 0), Paint: [fill('#ff0000')] }), nest = sheet(n('group-2d', { Opacity: 0.5, Layers: [n('rectangle', { Width: 1700, Height: 400, Paint: [fill('#00ff00')] }), n('group-2d', { Opacity: 0.5, Layers: [mote] })] }), black), spot = (q: number): number[][] => { const i = ix.pixels(ix.drawer.pictures([key(nest)], { t: q, dt: 16, seed: 1 }).get(key(nest))!), k = i.height / 1000; return [-600, 600].map(v => { const o = (Math.round(i.height / 2) * i.width + Math.round(i.width / 2 + v * k)) * 4; return [...i.data.subarray(o, o + 3)]; }); };
  await ix.draw(nest); spot(700); ix.drawer.tell([{ ...mote, in: { ...mote.in, At: p(600, 0) } }], []); out.nested = spot(701); forget(nest);
  // The graphics card goes away and comes back: everything is drawn again, words and pictures too.
  const all = sheet([n('draw-picture', { Picture: pic }), n('text-2d', {}), n('points', { Points: range(300, -300, 300).map(v => p(v, 200)) })], black), sum = async () => { let s = 0; for (const v of ix.pixels((await ix.draw(all))!).data) s += v; return s; }, first = await sum(), ext = ix.renderer.getContext().getExtension('WEBGL_lose_context')!;
  ext.loseContext(); await ix.wait(200); ext.restoreContext(); await ix.wait(300); out.back = Math.abs(await sum() / first - 1) < 1e-4; forget(all);
  out.problems = said().problems.map(q => q.text); return out;
};
Object.assign(window, { two: { colours, empties, same, speed, leak, others, near, png: (name: string) => { const c = cases().find(c => c.name === name)!; return png(c.of, c.t); } } });
