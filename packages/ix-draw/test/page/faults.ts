// What once went wrong, asked again in the real thing (test/three-d-real.cjs): rings, broken pictures, long chains, a size that is dragged, a card that is too slow, fingers through filters.
import * as THREE from 'three';
import type { Drawn, Picture, Value } from '@artlux/ix-contracts';
import { createDrawer, VIEW, type Texture } from '../../src/index.ts';
import { at, model, scene } from './cases-three-d.ts';
import { files, key, n, range, rgb, tree, wire, type Node } from './kit.ts';

const S = { Width: 160, Height: 90 }, bare = ({ with: _, ...d }: Node): Drawn => d, drop = (...l: Node[]) => window.ix.drawer.tell([], l.flatMap(x => tree(x).map(key))), solid = (c: string, more = {}) => n('renderer-2d', { Layers: [n('rectangle', { Width: 9000, Height: 9000, Paint: [n('fill-paint', { Colour: rgb(c) })] })], ...S, ...more });
const front = () => n('camera', { Y: 0, Z: 1000, Flat: true, Angle: 2 * Math.atan(0.5) * 180 / Math.PI });
const words = () => window.ix.drawer.said().problems.map(p => p.text), size = (t: Texture | undefined) => t ? `${t.width}x${t.height}` : 'none';
const pixel = (t: Texture | null | undefined, x = 0.5, y = 0.5) => { if (!t) return null; const p = window.ix.pixels(t), i = (Math.floor(y * p.height) * p.width + Math.floor(x * p.width)) * 4; return [...p.data.subarray(i, i + 4)]; };
let clock = 1e6;
const image = (...keys: string[]) => window.ix.drawer.pictures(keys, { t: clock += 16, dt: 16, seed: 1 });

export const faults = {
  /** Without a size of their own: [the ring, a picture beside it], for each of some images. */
  async rings() {
    const { ix } = window, out: Record<string, unknown> = {}, good = solid('#ff0000'); ix.drawer.tell(tree(good), []);
    const go = async (nodes: Node[], ...ask: Node[]) => { ix.drawer.tell(nodes.map(bare), []); const l: string[] = []; for (let i = 0; i < 6; i++) { const m = image(...ask.map(key), key(good)); l.push([...ask, good].map(x => size(m.get(key(x)))).join()); await ix.wait(20); } const w = words(); ix.drawer.tell([], nodes.map(key)); return [...new Set(l), ...w]; };
    const pair = (use: string, pin: string, more: Record<string, Node> = {}) => { const f = n('feedback-fx'), x = n(use, more); f.in.Picture = wire(x); x.in[pin] = wire(f); return { f, x, all: [f, x, ...Object.values(more).flatMap(m => tree(m).map(d => ({ ...d, with: [] })))] }; };
    const a = pair('transform-fx', 'Picture'); out.crop = await go(a.all, a.x); const b = pair('blend-fx', 'Picture', { 'Picture 2': solid('#00ff00') }); out.blend = await go(b.all, b.x, b.f); const c = pair('blend-fx', 'Picture', { 'Picture 2': solid('#00ff00') }); out.other = await go(c.all, c.f, c.x);
    drop(good); return out;
  },
  /** Broken values, and chains that are too long: what is said, and whether the picture beside them is there. */
  async broken() {
    const { ix } = window, good = solid('#ff0000'), out: Record<string, unknown> = {}; ix.drawer.tell(tree(good), []);
    for (const [k, v] of Object.entries({ stack: { kind: 'stack' }, stackNull: { kind: 'stack', layers: [null, { picture: wire(good), opacity: 1 }] }, placed: { kind: 'placed', picture: { kind: 'fill', colour: rgb('#ff0000') } }, fill: { kind: 'fill' }, inMix: { kind: 'mix', a: { kind: 'placed', picture: wire(good), transform: null }, b: wire(good), amount: 0.5 }, unknown: { kind: 'zzz' } })) {
      const f = n('colour-fx'); f.in.Picture = v as unknown as Picture; ix.drawer.tell([bare(f)], []); let m = image(key(f), key(good)); await ix.wait(60); m = image(key(f), key(good)); out[k] = [pixel(m.get(key(good)))?.[0] === 255, ...words()]; ix.drawer.look(v as unknown as Value, 64, { t: clock, dt: 0, seed: 1 }); ix.drawer.tell([], [key(f)]);
    }
    for (const many of [200, 2000]) { const l: Drawn[] = tree(n('checkerboard-fx', { Width: 16, Height: 16 })); for (let i = 0; i < many; i++) l.push(bare(Object.assign(n('colour-fx'), {}))); for (let i = 1; i < l.length; i++) l[i]!.in.Picture = { kind: 'scene', run: 0, node: l[i - 1]!.node }; ix.drawer.tell(l, []); const k = key(l.at(-1)!); let m = image(k, key(good)); for (let i = 0; i < 5; i++) { await ix.wait(20); m = image(k, key(good)); } out[many] = [m.size === 2, ...words()]; ix.drawer.tell([], l.map(key)); }
    drop(good); return out;
  },
  /** One picture as a slide and as a sky; two looks in one image; a large image keeps its shape; the parts of a mix go back to an older picture. */
  async pictures() {
    const { ix } = window, out: Record<string, unknown> = {}, p = solid('#80c0ff'), room = n('plane', { Width: 3000, Height: 3000 }), spot = n('spot-light', { Picture: p }), sky = n('skybox-light', { Picture: p, Background: true }), x = scene([spot, room], S); await ix.draw(x); words(); x.in.Scene = [spot, room, sky].map(wire) as Value; x.with.push(sky); ix.drawer.tell([bare(sky), bare(x)], []); for (let i = 0; i < 4; i++) { image(key(x)); await ix.wait(100); } out.slideAndSky = words(); drop(x);
    const mix = (c: string): Value => ({ kind: 'mix', a: { kind: 'fill', colour: rgb(c) }, b: null, amount: 0 }) as Value, now = { t: 7, dt: 1, seed: 1 }, a = ix.drawer.look(mix('#ff0000'), 64, now), b = ix.drawer.look(mix('#0000ff'), 64, now); out.looks = [pixel(a), pixel(b)];
    const image2 = (w: number, h: number, c: string) => { const e = document.createElement('canvas'); e.width = w; e.height = h; const g = e.getContext('2d')!; g.fillStyle = c; g.fillRect(0, 0, w, h); const t = new THREE.CanvasTexture(e); t.colorSpace = THREE.SRGBColorSpace; return { texture: t, width: w, height: h }; };
    const big = image2(6000, 3000, '#ffffff'), red = image2(64, 64, '#ff0000'), blue = image2(64, 64, '#0000ff'); let film = red; ix.more.leaf = q => q.kind === 'image' ? big : q.kind === 'film' ? film : null;
    const f = n('colour-fx'); f.in.Picture = { kind: 'image', file: 'x' }; out.big = size(await ix.draw(f) ?? undefined); drop(f);
    // The same description, and behind it another texture that is older.
    const g = n('colour-fx'); g.in.Picture = { kind: 'mix', a: { kind: 'film', player: 'x', file: 'x', time: 0, playing: true }, b: null, amount: 0 }; const seen = [pixel(await ix.draw(g, clock += 16))]; film = blue; seen.push(pixel(image(key(g)).get(key(g)))); film = red; seen.push(pixel(image(key(g)).get(key(g)))); out.swap = seen; drop(g);
    delete ix.more.leaf; for (const t of [big, red, blue]) t.texture.dispose(); return out;
  },
  /** The size of a picture is dragged; then nobody draws in 3D any more. Memory on the card in MB. */
  async memory() {
    const { ix } = window, g = ix.renderer.getContext() as unknown as Record<string, unknown>, live = new Map<unknown, number>(), bound: Record<string, unknown> = {}, names = ['bindTexture', 'texStorage2D', 'texImage2D', 'deleteTexture', 'bindRenderbuffer', 'renderbufferStorageMultisample', 'renderbufferStorage', 'deleteRenderbuffer'], own = Object.fromEntries(names.map(k => [k, g[k] as (...a: unknown[]) => unknown])), wide = (f: unknown) => f === 0x881a ? 8 : 4;
    const spy = (k: string, f: (...a: any[]) => void) => { g[k] = function (...a: unknown[]) { f(...a); return own[k]!.apply(g, a); }; };
    spy('bindTexture', (_, x) => { bound.t = x; }); spy('texStorage2D', (t, l, f, w, h) => live.set(bound.t, w * h * wide(f) * (t === 0x8513 ? 6 : 1) * (l > 1 ? 1.33 : 1))); spy('texImage2D', (_t, l, f, w, h, _b, _f, _y, data) => { if (!l && typeof h === 'number' && data === null) live.set(bound.t, w * h * wide(f)); }); spy('deleteTexture', x => live.delete(x)); spy('bindRenderbuffer', (_, x) => { bound.r = x; }); spy('renderbufferStorageMultisample', (_, s, f, w, h) => live.set(bound.r, w * h * s * wide(f))); spy('renderbufferStorage', (_, _f, w, h) => live.set(bound.r, w * h * 4)); spy('deleteRenderbuffer', x => live.delete(x));
    const mb = () => Math.round([...live.values()].reduce((a, b) => a + b, 0) / 1e6), out: Record<string, unknown> = {}, now = () => ix.renderer.info.memory.textures;
    try {
      const x = scene([n('box')], { Width: 1920, Height: 1080, Effects: n('effects', { Bloom: 0.5, Blur: 0.5 }) }); await ix.draw(x); const a = mb(), t0 = now(); let most = 0;
      for (let i = 1; i <= 40; i++) { x.set = { ...x.set, Width: 1920 - i * 8 }; ix.drawer.tell([bare(x)], []); image(key(x)); most = Math.max(most, mb()); if (i % 10 === 0) await ix.wait(0); }
      out.drag = { one: a, most, textures: now() - t0 }; drop(x);
      const y = scene([n('sphere', { Material: n('glass-material') }), n('box'), n('skybox-light', { Picture: n('gradient-fx', { Width: 2048, Height: 1024 }), Background: true })], { Width: 1920, Height: 1080, Effects: n('effects', { Blur: 0.3, Bloom: 0.4 }) }), plain = n('noise-fx', S);
      await ix.draw(y); const during = mb(); drop(y); ix.drawer.tell(tree(plain), []); for (let i = 0; i < 48; i++) { await ix.wait(300); image(key(plain)); } out.left = { during, after: mb() }; drop(plain);
    } finally { for (const k of names) delete g[k]; }
    return out;
  },
  /** A finger on a filter, a mixer and a fade is a finger on what is seen there. */
  async through() {
    const { ix } = window, B = { Width: 320, Height: 180 }, log = () => { const s = ix.drawer.said(); return [...s.outs.filter(o => o.pin !== 'At').map(o => `${o.pin} ${o.value}`), ...s.events.map(e => e.pin)].join(', '); }, tap = (x: Node, a: number, b = 0) => { ix.drawer.tap(key(x), { x: a, y: b }, 'down', 1); ix.drawer.tap(key(x), { x: a, y: b }, 'up', 1); return log(); }, out: Record<string, unknown> = {};
    const three = scene([n('touch-3d', { Entities: [n('box', { Transform: at(-300, 0, 0) })] })], { ...B, Camera: front() }), crop = n('transform-fx', { Picture: three, X: -300 }), seen = await ix.draw(crop); log(); out.crop = [pixel(seen)![3], tap(crop, 0), tap(crop, -300)];
    const over = n('touch-2d', { Layers: [n('circle', { At: { x: 300, y: 0 } })] }), two = n('renderer-2d', { ...B, Layers: [over] }), blend = n('blend-fx', { Picture: three, 'Picture 2': two, Fader: 1 }); await ix.draw(blend); log(); out.blend = [tap(blend, 300), tap(blend, -300), tap(blend, 0)];
    const fade = n('colour-fx'); fade.with.push(three, two); const at0 = async (amount: number) => { fade.in.Picture = { kind: 'mix', a: wire(three) as Picture, b: wire(two) as Picture, amount }; await ix.draw(fade); log(); return [tap(fade, -300), tap(fade, 300)]; }; out.early = await at0(0.3); out.late = await at0(0.7);
    // The up is lost, in 3D and through the core.
    ix.drawer.tap(key(crop), { x: 0, y: 0 }, 'down', 7); log(); ix.drawer.tap(key(crop), { x: 200, y: 0 }, 'down', 7); out.lost = log(); drop(crop, blend, fade); return out;
  },
  /** Pictures that are shared again and again: how long one touch and one picture take (ms), and whether what lies under them is still found. */
  async ladder() {
    const { ix } = window, out: Record<string, unknown> = {}, B = { Width: 160, Height: 90 }, zone = () => scene([n('touch-3d', { Entities: [n('box', { 'Size X': 3000, 'Size Y': 3000 })] })], { ...B, Camera: front() });
    const touch = (k: string) => { const l: number[] = []; let hit = false; for (let i = 0; i < 9; i++) for (const kind of ['down', 'move', 'up'] as const) { const a = performance.now(), r = ix.drawer.tap(k, { x: 5, y: 5 }, kind, 1); l.push(performance.now() - a); if (kind === 'down') hit = r; } ix.drawer.said(); return [hit, +l.sort((a, b) => a - b)[l.length - 3]!.toFixed(2)]; };
    const up = (first: Node, many: number, use = 'blend-fx') => { const l = [first]; for (let i = 0; i < many; i++) { const b = n(use); b.in.Picture = b.in['Picture 2'] = wire(l.at(-1)!); l.push(b); } return l; };
    for (const [name, first] of [['found', zone()], ['nothing', n('checkerboard-fx', B)]] as const) { const l = up(first, 30); ix.drawer.tell([...tree(first), ...l.slice(1).map(bare)], []); const k = key(l.at(-1)!); for (let i = 0; i < 4; i++) { image(k); await ix.wait(20); } out[name] = touch(k); ix.drawer.tell([], [...tree(first), ...l.slice(1)].map(key)); }
    { const z = zone(), f = n('feedback-fx'), a = n('transform-fx', { X: 3 }), b = n('transform-fx', { X: -7, Zoom: 1.01 }), m = n('blend-fx'), top = n('blend-fx'); a.in.Picture = b.in.Picture = wire(f); m.in.Picture = wire(a); m.in['Picture 2'] = wire(b); f.in.Picture = wire(top); top.in.Picture = wire(z); top.in['Picture 2'] = wire(m); const l = [f, a, b, m, top]; ix.drawer.tell([...tree(z), ...l.map(bare)], []); for (let i = 0; i < 4; i++) { image(key(top)); await ix.wait(20); } out.ring = touch(key(top)); ix.drawer.tell([], [...tree(z), ...l].map(key)); }
    // Any wires at all: 60 graphs of 40 nodes, each pin somewhere, also in circles and through mixes.
    let s = 11; const R = (k: number) => (s = s * 16807 % 2147483647) % k; let worst = 0;
    for (let g = 0; g < 60; g++) {
      const src = n('checkerboard-fx', B), l = Array.from({ length: 40 }, () => n(['blend-fx', 'dissolve-fx', 'transform-fx', 'feedback-fx', 'kaleidoscope-fx', 'colour-fx'][R(6)]!, {})), any = (): Picture => { const w = () => wire(R(9) ? l[R(l.length)]! : src) as Picture; return R(4) ? w() : { kind: 'stack', layers: [1, 2, 3].map(() => ({ picture: w(), opacity: 1 })) } as Picture; };
      for (const x of l) for (const pin of ['Picture', 'Picture 2']) if (pin === 'Picture' || /blend|dissolve/.test(x.use)) x.in[pin] = any() as Value;
      ix.drawer.tell([bare(src), ...l.map(bare)], []); image(key(src)); const t: number[] = []; for (let i = 0; i < 5; i++) { const a = performance.now(); ix.drawer.tap(key(l[i]!), { x: 3 * i, y: 4 }, 'down', 1); t.push(performance.now() - a); } worst = Math.max(worst, t.sort((a, b) => a - b)[2]!); ix.drawer.tell([], [src, ...l].map(key));
    }
    out.any = +worst.toFixed(2);
    { const g = solid('#ff0000'); let p = wire(g) as Picture; for (let i = 0; i < 11; i++) p = { kind: 'mix', a: p, b: p, amount: 0.5 }; const f = n('colour-fx'); f.in.Picture = p as Value; ix.drawer.tell([...tree(g), bare(f)], []); for (let i = 0; i < 4; i++) { image(key(f)); await ix.wait(20); } out.mix = [ix.drawer.stats().calls, pixel(image(key(f)).get(key(f)))]; f.in = { ...f.in, 'Hue': 0, Picture: { ...(p as object) } as Value }; ix.drawer.tell([bare(f)], []); image(key(f)); out.mix = [ix.drawer.stats().calls, ...(pixel(image(key(f)).get(key(f))) ?? [])]; drop(g); ix.drawer.tell([], [key(f)]); }
    return out;
  },
  /** Two pictures of different sizes come into one ring: all in it have the larger, whoever is asked first. */
  async twoSizes() {
    const { ix } = window, out: string[] = [], s1 = solid('#ff0000', { Width: 200, Height: 100 }), s2 = solid('#00ff00', { Width: 100, Height: 300 });
    for (const order of [[0, 1, 2], [2, 1, 0], [1, 2, 0]]) { const a = n('blend-fx'), b = n('blend-fx'), f = n('feedback-fx'), after = n('colour-fx'), l = [a, b, f]; a.in.Picture = wire(f); a.in['Picture 2'] = wire(s1); b.in.Picture = wire(a); b.in['Picture 2'] = wire(s2); f.in.Picture = wire(b); after.in.Picture = wire(a); ix.drawer.tell([...tree(s1), ...tree(s2), ...l.map(bare), bare(after)], []); const m = image(...order.map(i => key(l[i]!)), key(after)); out.push([...l, after].map(x => size(m.get(key(x)))).join()); ix.drawer.tell([], [...l, after].map(key)); }
    drop(s1, s2); return [...new Set(out)];
  },
  /** What the filter Mask hides cannot be touched: [the bright half, the dark half], then with Invert, then without a mask. */
  async masked() {
    const { ix } = window, B = { Width: 320, Height: 180 }, three = scene([n('touch-3d', { Entities: [n('box', { 'Size X': 3000, 'Size Y': 3000 })] })], { ...B, Camera: front() }), half = n('renderer-2d', { ...B, Layers: [n('rectangle', { Width: 800, Height: 2000, Transform: at(400, 0, 0), Paint: [n('fill-paint', { Colour: rgb('#ffffff') })] })] });
    const m = n('mask-fx', { Picture: three, Mask: half }), go = async (more: Record<string, Value>) => { m.in = { ...m.in, ...more }; await ix.draw(m); await ix.draw(m); return [300, -300].map(x => { const r = ix.drawer.tap(key(m), { x, y: 0 }, 'down', 1); ix.drawer.tap(key(m), { x, y: 0 }, 'up', 1); return r; }); };
    const out = { mask: await go({}), invert: await go({ Invert: true }), mix: await go({ Invert: false, Mask: { kind: 'mix', a: wire(half) as Picture, b: null, amount: 0 } as Value }), none: await go({ Mask: null }) }; ix.drawer.said(); drop(m, three, half); return out;
  },
  /** A thin ring: how wide it is and how thick, in units. */
  async thin() {
    const { ix } = window, out: Record<string, number[]> = {};
    for (const [r, t] of [[1000, 1], [1000, 6], [300, 40]] as const) { const x = scene([n('torus', { Radius: r, Thickness: t })], S); await ix.draw(x); const o = ix.drawer.entities([wire(x.with.find(e => /torus/.test(e.use))!)] as Value, { t: clock += 16, dt: 16, seed: 1 }), b = new THREE.Box3(), p = new THREE.Vector3(); let near = Infinity; const v = new THREE.Matrix4();
      for (const e of o) e.updateMatrixWorld(true), e.traverse(c => { const q = c as THREE.InstancedMesh; if (!q.isMesh) return; const a = q.geometry.getAttribute('position'); if (q.isInstancedMesh) q.getMatrixAt(0, v); else v.identity(); for (let i = 0; i < a.count; i++) { p.fromBufferAttribute(a, i).applyMatrix4(v).applyMatrix4(q.matrixWorld); b.expandByPoint(p); near = Math.min(near, p.length()); } }); const s = b.getSize(new THREE.Vector3()).toArray().sort((a, b) => a - b); out[`${r} ${t}`] = [s[2]!, s[0]!, 2 * (s[2]! / 2 - near) / 2].map(k => +k.toFixed(2)); drop(x); }
    return out;
  },
  /** On the table: who says it, and for how long. */
  async tables() {
    const { ix } = window, l = n('point-light'), b = n('box'), g = n('group-3d', { Entities: [l] }), who = () => ix.drawer.said().problems.map(p => p.key === key(l) ? 'light' : p.key === key(b) ? 'box' : p.key), go = (...r: Node[]) => { ix.drawer.entities(r.map(wire) as Value, { t: clock += 16, dt: 16, seed: 1 }); return who(); };
    ix.drawer.tell([...tree(b), ...tree(g)], []); const out = { together: go(b, g), again: go(b, g), apart: [go(b), go(b)], back: go(b, g), deleted: [] as unknown[] }; ix.drawer.tell([{ ...bare(g), in: { ...g.in, Entities: [] } }], [key(l)]); out.deleted = go(b, g); drop(b, g); return out;
  },
  /** 1,000 different rounded boxes are few calls; 200 different texts, and one that counts. */
  async forms() {
    const { ix } = window, R = (() => { let s = 7; return () => (s = s * 16807 % 2147483647) / 2147483647; })(), l = () => Array.from({ length: 1000 }, () => 20 + R() * 100), out: Record<string, unknown> = {};
    const x = scene([n('box', { 'Size X': l(), 'Size Y': l(), 'Size Z': l(), Round: 5, Transform: range(1000, 0, 999).map(i => at(i % 40 * 40 - 800, Math.floor(i / 40) * 40 - 400, 0)) as never })], S); await ix.draw(x); out.calls = ix.drawer.stats().calls; drop(x);
    for (const many of [200, 1000, 1200]) { const t = n('text-3d', { Text: Array.from({ length: many }, (_, i) => `Word ${i}`), Transform: range(many, 0, many - 1).map(i => at(i % 40 * 40 - 800, Math.floor(i / 40) * 40 - 400, 0)) as never, Size: 20 }), y = scene([t], S); await ix.draw(scene([n('text-3d')], S)); ix.drawer.tell(tree(y), []); const a = performance.now(); image(key(y)); const b = performance.now(); ix.drawer.tell([{ ...bare(t), in: { ...t.in, Text: Array.from({ length: many }, (_, i) => `Word ${i + 5000}`) } }], []); image(key(y)); out[`${many} texts: first, all others, calls`] = [Math.round(b - a), Math.round(performance.now() - b), ix.drawer.stats().calls, ...words()]; drop(y); }
    return out;
  },
  /** Files: two fonts whose names differ in one sign; the bones of a model that was saved again. */
  async saved() {
    const { ix } = window, out: Record<string, unknown> = {}; await model(); const bytes = files['robot.glb']!, x = scene([n('model-file', { File: 'robot.glb', Size: 400 })], S); await ix.draw(x); for (let i = 0; i < 3; i++) image(key(x)); const a = ix.renderer.info.memory.textures;
    for (let i = 0; i < 8; i++) { files['robot.glb'] = bytes.slice(); ix.drawer.changed(['robot.glb']); await ix.draw(x, clock += 16); image(key(x)); } out.textures = ix.renderer.info.memory.textures - a; drop(x);
    // The same letters twice, in two weights: were the names one, both texts would look the same.
    const woff = async (p: Promise<{ default: string }>) => Uint8Array.from(atob((await p).default.split(',')[1]!), c => c.charCodeAt(0)); files['a-b.woff'] = await woff(import('@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-600-normal.woff?inline')); files['a_b.woff'] = await woff(import('@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-ext-600-normal.woff?inline'));
    const had = document.fonts.size, l = n('renderer-2d', { ...S, Layers: ['a-b.woff', 'a_b.woff'].map(p => n('text-2d', { Font: p })) }); await ix.draw(l); out.fonts = new Set([...document.fonts].slice(had).map(f => f.family)).size; drop(l); return out;
  },
  /** A card that answers at once: each call costs what `price` says. */
  async clock() {
    const out: Record<string, unknown> = {}, canvas = document.createElement('canvas'), g = canvas.getContext('webgl2', { alpha: true, antialias: false }) as unknown as Record<string, any>; let now: { ms: number } | null = null, price = 1, t = 0;
    const real = { ext: g.getExtension.bind(g), par: g.getParameter.bind(g) }; g.getExtension = (x: string) => x === 'EXT_disjoint_timer_query_webgl2' ? { TIME_ELAPSED_EXT: 35007, GPU_DISJOINT_EXT: 36795 } : real.ext(x); g.getParameter = (x: number) => x === 36795 ? false : real.par(x);
    g.createQuery = () => ({ ms: 0 }); g.deleteQuery = () => {}; g.beginQuery = (_: unknown, q: { ms: number }) => { now = q; }; g.endQuery = () => { now = null; }; g.getQuery = () => now; g.getQueryParameter = (q: { ms: number }, w: number) => w === g.QUERY_RESULT_AVAILABLE ? true : q.ms * 1e6;
    for (const k of ['drawArrays', 'drawElements', 'drawElementsInstanced', 'drawArraysInstanced']) { const f = g[k].bind(g); g[k] = (...a: unknown[]) => { if (now) now.ms += price; f(...a); }; }
    const r = new THREE.WebGLRenderer({ canvas, context: g as unknown as WebGL2RenderingContext, alpha: true }), seen = { most: 0 }, mk = () => createDrawer({ renderer: r, ownCanvas: true, read: async p => files[p]!, cost: (_, ms) => { seen.most = Math.max(seen.most, Math.round(ms)); } }); let d = mk();
    const run = async (keys: string[], many: number, change?: () => Drawn[]) => { for (let i = 0; i < many; i++) { if (change) d.tell(change(), []); d.pictures(keys, { t: t += 16, dt: 16, seed: t }); await window.ix.wait(12); } }, heavy = () => d.said().problems.filter(p => /Too heavy/.test(p.text)).length;
    const obj = () => { const b = n('box'), x = scene([b], S); let i = 0; return { x, k: key(x), move: () => { b.in = { ...b.in, 'Size X': 100 + ++i % 7 + i / 1000 }; return tree(b); } }; };
    { const { x, k, move } = obj(); d.tell(tree(x), []); d.view(k, { helpers: false }); price = 0; await run([k, k + VIEW], 12, move);
      // Alone again, the picture needs another shader on a real card, and keeps its old one until that is there: the price of one image is read only after it.
      await run([k], 3, move); for (let j = 0; j < 400 && d.waiting().length; j++) await run([k], 1, move); await run([k], 3, move); price = 1; seen.most = 0; await run([k], 12, move); price = 160 / seen.most; seen.most = 0; await run([k, k + VIEW], 12, move); out.together = [seen.most, heavy()]; d.dispose(); d = mk(); }
    { const { x, k, move } = obj(); d.tell(tree(x), []); d.view(k, { helpers: true }); price = 0; await run([k + VIEW], 12, move); price = 700; await run([k + VIEW], 16, move); const only = heavy(); price = 0; await run([k], 6, move); price = 1; d.view(k, null); const p = d.pictures([k], { t: t += 16, dt: 16, seed: t }).get(k); out.onlyView = [only, !!p, d.said().problems.length]; d.dispose(); d = mk(); }
    // The author's window was too heavy, and is closed; then the picture itself waits for a shader: everybody who waits is told.
    { let ready = true; const held = createDrawer({ renderer: r, ownCanvas: true, read: async p => files[p]!, makers: [{ use: 'test/slow', make: () => ({}), update: () => {}, free: () => {}, draw: (c: any, _s: unknown, _i: unknown, into: THREE.WebGLRenderTarget) => { if (!ready) { c.wait(); return; } r.setRenderTarget(into); r.clear(); const q = new THREE.Scene(); q.add(new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial())); r.render(q, new THREE.PerspectiveCamera()); r.setRenderTarget(null); } } as never] }), keep = d; d = held;
      const w = { ...bare(n('box')), use: 'test/slow', in: {} } as Drawn, k = `${w.run}/${w.node}`; let i = 0; const move = () => [{ ...w, in: { a: ++i } } as Drawn]; d.tell([w], []); d.view(k, { helpers: true }); price = 0; await run([k + VIEW], 8, move); price = 1500; await run([k + VIEW], 12, move); const stopped = heavy(); price = 0; d.view(k, null); ready = false; await run([k], 2, move); out.closed = [stopped, d.waiting().length]; d.dispose(); d = keep; }
    { await model(); const m = n('model-file', { File: 'robot.glb', Size: 400 }), x = scene([m], S), k = key(x); d.tell(tree(x), []); price = 0; await run([k], 30); for (let j = 0; j < 400 && d.waiting().length; j++) await run([k], 1); let i = 0; await run([k], 12, () => { m.in = { ...m.in, Size: 402 + ++i }; return [bare(m)]; }); price = 1100; m.in = { ...m.in, Size: 401 }; d.tell([bare(m)], []); await run([k], 8); const was = heavy(); price = 0; await window.ix.wait(2300); await run([k], 10); const still = heavy(); files['robot.glb'] = files['robot.glb']!.slice(); d.changed(['robot.glb']); await run([k], 40); out.file = [was, still, heavy()]; d.dispose(); }
    // What each node took is kept only while somebody asks; a picture that is not drawn again has no time.
    { const { x, k, move } = obj(), of = () => d.times()?.nodes.find(n => n[0] === k)?.[1]; d.tell(tree(x), []); price = 2; await run([k], 6, move); const unasked = d.times(); d.timing(true); await run([k], 12, move);
      const card = d.times()?.card, drawn = of(); await run([k], 220); const still = of(); d.timing(false); out.timed = [unasked, card, typeof drawn === 'number' && drawn > 0, still, d.times()]; }
    r.dispose(); return out;
  },
};
