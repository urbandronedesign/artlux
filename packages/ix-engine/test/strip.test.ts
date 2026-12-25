// Strips that read a picture. `engine` below draws the messages on paper, with the formulas of layout.rs, comp.rs and pack.rs, so a
// wrong number anywhere between the room and the wire is seen as a wrong light.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Layer, Output, Project, RoomFrame, Sampled, Transform } from '@artlux/ix-contracts';
import { autumn } from '@artlux/ix-contracts/fixtures';
import { toUniverses } from '@artlux/ix-room';
import { frameToEngine, startMemory, toEngine } from '../src/index.ts';
import type { EngineOptions, Media, Memory } from '../src/index.ts';
import { filmFailed, filmIsReady } from '../src/translate.ts';

type Strip = Extract<Output, { kind: 'strip' }>;
type Look = (u: number, v: number) => number[];
const WIDE: Record<string, number> = { 'tall.mp4': 0.5 };
const media = (file: string): Media | string => file.startsWith('gone') ? `${file} is missing: black there.` : { path: `C:/p/${file}`, kind: file.endsWith('.mp4') ? 'mp4' : 'image', alpha: file.endsWith('.png'), wide: WIDE[file] ?? 16 / 9 };
const film = (file: string, opacity = 1, time = 1000): Layer => ({ key: `film:${file}`, picture: { kind: 'film', player: file, file, time, playing: true }, opacity });
const image = (file: string, opacity = 1): Layer => ({ key: `image:${file}`, picture: { kind: 'image', file }, opacity });
const fill = (r: number, g: number, b: number, opacity = 1): Layer => ({ key: 'fill:one', picture: { kind: 'fill', colour: { r, g, b } }, opacity });
const LINE = { from: { x: 0, y: 0.5 }, to: { x: 1, y: 0.5 }, width: 0 };

const pow2 = (n: number) => 2 ** Math.ceil(Math.log2(Math.max(1, n)));
/** The bytes on the wire, by universe. A picture that is not in `has` is not there yet: its layer is left out. */
function engine(doc: any, tick: any, looks: Record<string, Look>, has: (key: string) => boolean = () => true): Map<number, number[]> {
  const out = new Map<number, number[]>();
  for (const f of doc.fixtures) {
    const own: number[] = tick.lights[f.id], a: number = tick.over[f.id] ?? 0, u = out.get(f.universe) ?? out.set(f.universe, new Array(512).fill(0)).get(f.universe)!;
    let bytes = own;
    if (f.surfaceId && a > 0) {
      const all = doc.fixtures.filter((x: any) => x.surfaceId === f.surfaceId), src = doc.sources[f.surfaceId], size = (need: (x: any) => number) => Math.min(1024, Math.max(64, pow2(2 * Math.max(...all.map(need)))));
      assert.equal(f.shape, 'MATRIX'); assert.equal(f.matrixWidth, f.ledCount); assert.equal(f.ledCount * 3, own.length); assert.equal(doc.surfaces.filter((s: any) => s.id === f.surfaceId).length, 1);
      const cw = size(x => x.matrixWidth / Math.min(1, Math.max(1e-3, x.width))), ch = size(x => 1 / Math.min(1, Math.max(1e-3, x.height)));
      // One pixel of the composite.
      const comp = (px: number, py: number): number[] => {
        let d = [0, 0, 0, 0];
        for (const l of src.layers) {
          if (!has(l.key)) continue;
          const o = tick.comp[f.surfaceId][l.key] * l.opacity, m = tick.compPlace[f.surfaceId]?.[l.key]; let c: number[], cover = 1; if (o === 0) continue;
          if (l.key.startsWith('layer:colour')) c = tick.shader[l.key].in[0].slice(0, 3); else c = [];
          if (m) {
            const det = m[0] * m[3] - m[1] * m[2], inv = [m[3] / det, -m[1] / det, -m[2] / det, m[0] / det], qx = px - src.w / 2 - m[4], qy = py - src.h / 2 - m[5], x = inv[0]! * qx + inv[2]! * qy, y = inv[1]! * qx + inv[3]! * qy;
            const edge = [1 / Math.hypot(inv[0]!, inv[2]!), 1 / Math.hypot(inv[1]!, inv[3]!)], ramp = (v: number) => Math.min(1, Math.max(0, v)), side = (v: number, n: number, e: number) => Math.max(0, ramp((v + n / 2) * e + 0.5) + ramp((n / 2 - v) * e + 0.5) - 1);
            cover = side(x, src.w, edge[0]!) * side(y, src.h, edge[1]!); if (!c.length) c = looks[l.key.slice(6)]!(x / src.w + 0.5, y / src.h + 0.5);
          }
          c = [...c, 1];
          d = d.map((v, i) => l.blend === 'add' ? Math.min(1, v + c[i]! * o * cover) : v * (1 - o * cover) + c[i]! * o * cover);
        }
        return d;
      };
      // Bilinear, as the copy into the cell and as the lights read it.
      const between = (at: (i: number, j: number) => number[], x: number, y: number, w: number, h: number) => { const i = Math.floor(x - 0.5), j = Math.floor(y - 0.5), fx = x - 0.5 - i, fy = y - 0.5 - j; let s = [0, 0, 0, 0]; for (const [di, dj, k] of [[0, 0, (1 - fx) * (1 - fy)], [1, 0, fx * (1 - fy)], [0, 1, (1 - fx) * fy], [1, 1, fx * fy]] as const) if (k > 1e-6) { const c = at(Math.min(w - 1, Math.max(0, i + di)), Math.min(h - 1, Math.max(0, j + dj))); s = s.map((v, n) => v + c[n]! * k); } return s; };
      const cell = (i: number, j: number) => between((x, y) => comp(x + 0.5, y + 0.5), (i + 0.5) / cw * src.w, (j + 0.5) / ch * src.h, src.w, src.h);
      bytes = [];
      for (let i = 0; i < f.ledCount; i++) {
        const uu = f.x + (i + 0.5) * f.width / f.ledCount, c = between(cell, 0.5 + uu * (cw - 1), 0.5 + (f.y + f.height / 2) * (ch - 1), cw, ch);
        [...f.colorOrder].forEach((q: string, k) => { const A = Math.abs(1 - c[3]!) < 1e-6 ? 1 : c[3]!, p = A > 0 ? Math.round(c['RGB'.indexOf(q)]! / A * 255) : 0, g = Math.round((p / 255) ** doc.gamma * 255); bytes.push(Math.floor(own[i * 3 + k]! * (1 - a * A) + g * a * A + 0.5)); });
      }
    }
    bytes.forEach((b, i) => { u[f.startAddress - 1 + i] = b; });
  }
  return out;
}
const G = (v: number) => Math.round((Math.round(v * 255) / 255) ** 2.2 * 255);

const player = (more: Partial<Strip> = {}, options: Partial<EngineOptions> = {}, strips: Record<string, Partial<Strip>> = {}) => {
  const p: Project = autumn(); Object.assign(p.room.outputs.strip!, { count: 4, universe: 0, channel: 1, order: 'rgb', ...more });
  for (const [id, s] of Object.entries(strips)) p.room.outputs[id] = { ...p.room.outputs.strip as Strip, ...s };
  const o: EngineOptions = { media, ...options }, base = toEngine(p, o); let m: Memory = startMemory(), doc: any = null, docs = 0;
  const out = {
    base, get doc() { return doc; }, get docs() { return docs; }, get memory() { return m; },
    ready(file: string) { m = filmIsReady(m, `layer:film:${file}`, `C:/p/${file}`); },
    fail(file: string, why: string) { m = filmFailed(m, `layer:film:${file}`, `C:/p/${file}`, why); },
    send(now: number, layers: Layer[] | null, line: Partial<Sampled> = {}, bytes?: number[], room: Partial<RoomFrame> = {}) {
      const s = p.room.outputs.strip as Strip, r = frameToEngine(base, m, { t: 0, screens: {}, strips: { strip: bytes ?? new Array<number>(s.count * 3).fill(0) }, ...layers && { sampled: { strip: { ...LINE, ...line, layers } } }, problems: [], ...room }, now, o);
      m = r.memory; if (r.doc) { doc = r.doc.doc; docs++; }
      return { ...r, t: r.tick as any, wire: (looks: Record<string, Look>, has?: (k: string) => boolean) => { const u = engine(doc, r.tick, looks, has); return toUniverses(s, new Array<number>(s.count * 3).fill(0)).flatMap(x => u.get(x.universe)!.slice(x.start - 1, x.start - 1 + x.bytes.length)); } };
    },
  };
  return out;
};
const reds = (b: number[]) => b.filter((_, i) => i % 3 === 0), greens = (b: number[]) => b.filter((_, i) => i % 3 === 1);
/** Red says where across, green where down. */
const map: Look = (u, v) => [u, v, 0];
const near = (a: number[], b: number[], by: number, what = '') => { assert.equal(a.length, b.length); a.forEach((v, i) => assert.ok(Math.abs(v - b[i]!) <= by, `${what} light ${i}: ${v}, not ${b[i]} (±${by})`)); };

test('each light reads its place on the line: every direction, 1 to 600 lights, any start channel', () => {
  const lines = [[0, 0.5, 1, 0.5], [1, 0.5, 0, 0.5], [0, 1, 0, 0], [1, 0, 1, 1], [0, 0, 1, 1], [0.9, 0.2, 0.3, 0.7], [0.5, 0.5, 0.5, 0.5]] as const;
  for (const count of [1, 2, 3, 10, 32, 33, 120, 170, 171, 512, 600]) for (const channel of [1, 4, 100, 511]) for (const [x0, y0, x1, y1] of lines) {
    if (channel !== 1 && count > 171) continue;
    const w = player({ count, channel }).send(0, [image('m.jpg')], { from: { x: x0, y: y0 }, to: { x: x1, y: y1 }, width: 0 }).wire({ 'image:m.jpg': map }), at = (i: number) => count > 1 ? i / (count - 1) : 0;
    // With two or three lights each reads up to a tenth of the way; at the ends that moves it inwards.
    const by = count < 4 ? 14 : 4;
    near(reds(w), Array.from({ length: count }, (_, i) => G(x0 + (x1 - x0) * at(i))), by, `${count} from ${channel}, line ${[x0, y0, x1, y1]}, red`); near(greens(w), Array.from({ length: count }, (_, i) => G(y0 + (y1 - y0) * at(i))), by, `${count}, line ${[x0, y0, x1, y1]}, green`);
  }
});

test('neighbours never touch: a picture of hard stripes, one for each light', () => {
  for (const count of [5, 40, 170, 171, 600]) {
    const stripes: Look = u => Math.round(u * (count - 1)) % 2 ? [1, 1, 1] : [0, 0, 0];
    assert.deepEqual(reds(player({ count }).send(0, [image('s.jpg')]).wire({ 'image:s.jpg': stripes })), Array.from({ length: count }, (_, i) => i % 2 ? 255 : 0), `${count}`);
  }
});

test('Width: the band is across the line, in heights of the picture, and never hangs over an edge', () => {
  // White in the band asked for, black outside: all of it is read, and nothing else.
  const ask = (line: Partial<Sampled>, look: Look, file = 'w.mp4', count = 50) => { const p = player({ count }); p.send(0, [film(file)], line); p.ready(file); return reds(p.send(16, [film(file)], line).wire({ [`film:${file}`]: look })); };
  const band = (x0: number, y0: number, x1: number, y1: number): Look => (u, v) => u >= x0 && u <= x1 && v >= y0 && v <= y1 ? [1, 1, 1] : [0, 0, 0];
  const full = (b: number[]) => b.every(x => x === 255);
  const mid = { from: { x: 0, y: 0.5 }, to: { x: 1, y: 0.5 } }, left = { from: { x: 0, y: 1 }, to: { x: 0, y: 0 } };
  assert.ok(full(ask({ ...mid, width: 0.4 }, band(0, 0.299, 1, 0.701)))); assert.ok(!full(ask({ ...mid, width: 0.4 }, band(0, 0.36, 1, 0.64))));
  // A vertical line on 16:9: 0.4 of the height is 0.225 of the width, moved inside from the edge.
  assert.ok(full(ask({ ...left, width: 0.4 }, band(0, 0, 0.226, 1)))); assert.ok(!full(ask({ ...left, width: 0.4 }, band(0.03, 0, 1, 1)))); assert.ok(!full(ask({ ...left, width: 0.4 }, band(0, 0, 0.19, 1))));
  // Wider than a tall picture: all of its width, still nothing from outside.
  assert.ok(full(ask({ ...left, width: 1 }, band(0, 0, 1, 1), 'tall.mp4')));
  for (const line of [mid, left, { from: { x: 0, y: 0 }, to: { x: 1, y: 1 } }, { from: { x: 1, y: 1 }, to: { x: 1, y: 1 } }]) for (const width of [0, 0.1, 0.5, 1]) for (const file of ['w.mp4', 'tall.mp4']) for (const count of [1, 2, 7, 200]) assert.ok(full(ask({ ...line, width }, () => [1, 1, 1], file, count)), `white stays white: ${JSON.stringify(line)} ${width} ${file} ${count}`);
});

test('colour under a picture: exact alone, and a mix of light in between', () => {
  const p = player({ count: 171, order: 'grb', channel: 7 }), own = Array.from({ length: 513 }, (_, i) => i * 37 % 256), looks = { 'image:g.jpg': (): number[] => [1, 128 / 255, 0] };
  assert.deepEqual(p.send(0, [image('g.jpg', 0)], {}, own).wire(looks), own); assert.deepEqual(p.send(16, null, {}, own).wire(looks), own);
  const pic = [G(128 / 255), 255, 0];
  for (const o of [0.25, 0.5, 0.9, 1]) assert.deepEqual(p.send(32, [image('g.jpg', o)], {}, own).wire(looks), own.map((b, i) => Math.floor(b * (1 - o) + pic[i % 3]! * o + 0.5)), String(o));
  // Pictures among themselves as on a screen: half white over black is half, then the gamma, and only then the colour.
  assert.equal(p.send(48, [fill(0, 0, 0, 0.5), image('g.jpg', 0.5)], {}, new Array(513).fill(200)).wire(looks)[1], Math.floor(200 * 0.25 + G(2 / 3) * 0.75 + 0.5));
});

test('a transparent image stands on black for a strip too; what cannot be shown gives way to the colour, and it is said', () => {
  const p = player(), white = new Array<number>(12).fill(255), r = p.send(0, [image('half.png')], {}, white); assert.deepEqual(r.wire({ 'image:half.png': () => [0.5, 0.5, 0.5] }), new Array(12).fill(G(0.5)));
  assert.deepEqual(p.doc.sources['strip:strip:0'].layers.map((l: any) => l.blend), ['normal', 'add']);
  const q = p.send(16, [film('gone.mp4')], {}, white); assert.deepEqual(q.wire({}), white); assert.match(q.problems[0]!.text, /missing: the strip shows its colour/); assert.equal(q.problems[0]!.output, 'strip');
});

test('a film that opens: the strip stays as it was, its colour too, until the engine says that it is there', () => {
  const looks = { 'film:a.mp4': (): number[] => [1, 0, 0], 'film:b.mp4': (): number[] => [0, 0, 1] }, green = Array.from({ length: 12 }, (_, i) => i % 3 === 1 ? 200 : 0), dark = new Array<number>(12).fill(0), p = player(), there = new Set<string>(), has = (k: string) => !k.startsWith('layer:film') || there.has(k.slice(11));
  const now = (t: number, l: Layer[] | null, b: number[]) => p.send(t, l, {}, b).wire(looks, has).slice(0, 3);
  assert.deepEqual(now(0, null, green), [0, 200, 0]); assert.deepEqual(now(16, [film('a.mp4')], dark), [0, 200, 0]); assert.equal(p.doc.sources['layer:film:a.mp4'].kind, 'mp4');
  there.add('a.mp4'); assert.deepEqual(now(32, [film('a.mp4')], dark), [0, 200, 0]); p.ready('a.mp4'); assert.deepEqual(now(48, [film('a.mp4')], dark), [255, 0, 0]);
  // Film to film: the old one stays, still in the document, and moves on while it is listed.
  assert.deepEqual(now(64, [film('b.mp4')], dark), [255, 0, 0]); assert.deepEqual(now(80, [film('a.mp4', 0, 1234), film('b.mp4')], dark), [255, 0, 0]); assert.equal((p.send(90, [film('a.mp4', 0, 1234), film('b.mp4')], {}, dark).t).mp4['layer:film:a.mp4'], 1_234_000);
  there.add('b.mp4'); p.ready('b.mp4'); assert.deepEqual(now(96, [film('b.mp4')], dark), [0, 0, 255]); assert.equal(p.doc.sources['layer:film:a.mp4'], undefined);
  // It left the document: when it comes back it opens again, and is waited for again.
  there.delete('a.mp4'); assert.deepEqual(now(112, [film('a.mp4')], dark), [0, 0, 255]);
  // Fading in over the colour before it is there: the colour, not black.
  const q = player(); there.clear(); assert.deepEqual(q.send(0, [film('a.mp4', 0.3)], {}, green).wire(looks, has).slice(0, 3), [0, 200, 0]);
});

test('a film that never opens: the strip keeps what it had for ever, and the file is said', () => {
  const looks = { 'film:a.mp4': (): number[] => [1, 0, 0] }, colour = new Array<number>(12).fill(200), dark = new Array<number>(12).fill(0), has = (k: string) => k !== 'layer:film:bad.mp4';
  const p = player(), at = (t: number, l: Layer[] | null, b = dark) => { const r = p.send(t, l, {}, b); return [r.wire(looks, has)[0], r.problems.map(x => x.text).join()]; };
  at(0, null, colour); for (const t of [16, 2000, 3100, 9000]) assert.deepEqual(at(t, [film('bad.mp4')]), [200, ''], `${t}`);
  // The engine says nothing at all: late, but said.
  for (const t of [10_100, 60_000]) assert.deepEqual(at(t, [film('bad.mp4')]), [200, 'bad.mp4 has not opened yet. The strip keeps what it had.']);
  const q = player(); q.send(0, [film('a.mp4')]); q.ready('a.mp4'); q.send(16, [film('a.mp4')]); q.send(32, [film('bad.mp4')]); q.fail('bad.mp4', 'no picture in it');
  const r = q.send(48, [film('bad.mp4')]); assert.equal(r.wire(looks, has)[0], 255); assert.deepEqual(r.problems.map(x => [x.output, x.text]), [['strip', 'bad.mp4 cannot be shown: no picture in it. The strip keeps what it had.']]);
  // It leaves the document, and is tried again when it comes back.
  q.send(64, null); assert.deepEqual(q.send(80, [film('bad.mp4')]).problems, []);
});

test('a film that opens at the bottom does not hold up what is above it', () => {
  const looks = { 'film:a.mp4': (): number[] => [1, 0, 0], 'film:b.mp4': (): number[] => [0, 1, 0] }, p = player(), dark = new Array<number>(12).fill(0), colour = new Array<number>(12).fill(200), there = new Set<string>(['b.mp4']), has = (k: string) => !k.startsWith('layer:film') || there.has(k.slice(11));
  p.send(0, [film('b.mp4', 0)], {}, colour); p.ready('b.mp4'); let last = 200;
  // B fades in over A, which is still opening and hides the colour: the colour of before stands in for A.
  for (let i = 1; i < 10; i++) { const w = p.send(i * 16, [film('a.mp4'), film('b.mp4', i / 10)], {}, dark).wire(looks, has); assert.ok(Math.abs(w[0]! - 200 * (1 - i / 10)) <= 1 && Math.abs(w[1]! - (200 + 55 * i / 10)) <= 1, `${i}: ${w.slice(0, 3)}`); assert.ok(w[0]! < last); last = w[0]!; }
  there.add('a.mp4'); p.ready('a.mp4'); const w = p.send(160, [film('a.mp4'), film('b.mp4', 0.9)], {}, dark).wire(looks, has); assert.ok(w[0]! >= 1 && w[2] === 0, `${w.slice(0, 3)}`);
});

test('a fade to a film that opens on the way: no step greater than its own, and right at the end', () => {
  // By the colour, by another film, and where the new film lies UNDER the old one that fades away.
  const looks = { 'film:a.mp4': (): number[] => [1, 1, 1], 'film:n.mp4': (): number[] => [0, 0, 0], 'film:x.mp4': (): number[] => [1, 1, 1] }, dark = new Array<number>(12).fill(0), white = new Array<number>(12).fill(255);
  for (const how of ['colour', 'film', 'under'] as const) for (const opens of [1, 20, 45, 59]) {
    const p = player(), there = new Set(['a.mp4']), has = (k: string) => !k.startsWith('layer:film') || there.has(k.slice(11)), under = how === 'colour' ? white : dark, STEPS = 60;
    const at = (i: number): Layer[] => { const w = Math.min(1, i / STEPS); return how === 'colour' ? [film('n.mp4', w)] : w === 1 ? [film('n.mp4')] : how === 'film' ? [film('a.mp4'), film('n.mp4', w)] : [film('n.mp4'), film('a.mp4', 1 - w)]; };
    if (how !== 'colour') { p.send(0, [film('a.mp4')], {}, under); p.ready('a.mp4'); }
    let was = p.send(16, how === 'colour' ? null : [film('a.mp4')], {}, under).wire(looks, has)[0]!, end = 0; assert.equal(was, 255);
    for (let i = 1; i < 140; i++) {
      if (i === opens) { there.add('n.mp4'); p.ready('n.mp4'); }
      const v = p.send(16 + i * 16, at(i), {}, under).wire(looks, has)[0]!;
      // The gamma makes the light of a mix of two FILMS fall faster at the bright end: 2.2 times a step, also of the 8 bits it is mixed in.
      const most = how === 'colour' ? 255 / STEPS + 1 : 2.2 * (255 / STEPS + 1); assert.ok(was - v <= most && v <= was, `${how}, opens at ${opens}, frame ${i}: ${was} → ${v}`);
      if (v === 0 && !end) end = i; was = v;
    }
    assert.ok(end && end <= STEPS + opens + 2, `${how} ${opens}: right at ${end}`);
  }
});

test('no new document for a moving line, a fade, a time or a colour; the strip goes back to a plain light', () => {
  const p = player({ count: 120 }); p.send(0, [film('a.mp4', 0.1)]); assert.equal(p.docs, 1); p.ready('a.mp4');
  for (let i = 1; i < 50; i++) p.send(i * 16, [film('a.mp4', i / 50, i)], { from: { x: i / 50, y: 0 }, to: { x: 1, y: i / 50 }, width: i / 50 }, new Array(360).fill(i));
  assert.equal(p.docs, 1); assert.ok(p.doc.fixtures[0].surfaceId); p.send(900, null); assert.equal(p.docs, 2); assert.equal(p.doc.fixtures[0].surfaceId, undefined); assert.equal(p.doc.fixtures[0].ledCount, 1); assert.deepEqual(Object.keys(p.doc.sources).filter(k => /strip|film/.test(k)), []);
});

test('two strips and a screen on one film: opened once, one time; each strip its own line', () => {
  const p = player({ count: 10 }, {}, { other: { count: 600, universe: 5 } }), f = film('a.mp4', 1, 5000), at = { ...LINE, layers: [f] };
  const both = () => p.send(p.docs * 16, null, {}, undefined, { screens: { wall: [f] }, strips: { strip: new Array(30).fill(0), other: new Array(1800).fill(0) }, sampled: { strip: at, other: { ...at, from: { x: 1, y: 0 }, to: { x: 1, y: 1 } } } });
  both(); p.ready('a.mp4'); const r = both(); assert.equal(Object.keys(p.doc.sources).filter(k => k.includes('a.mp4')).length, 1); assert.deepEqual(r.t.mp4, { 'layer:film:a.mp4': 5_000_000 }); assert.equal(p.doc.surfaces.filter((s: any) => s.id.startsWith('strip:')).length, 3);
  const u = engine(p.doc, r.t, { 'film:a.mp4': map }); near(reds(u.get(0)!.slice(0, 30)), Array.from({ length: 10 }, (_, i) => G(i / 9)), 5); near(greens(u.get(5)!.slice(0, 510)), Array.from({ length: 170 }, (_, i) => G(i / 599)), 3); near(greens(u.get(8)!.slice(0, 270)), Array.from({ length: 90 }, (_, i) => G((510 + i) / 599)), 3);
});

/** As Transform (SRT) 2D writes it. */
const T = (x: number, y: number, sx = 1, sy = sx, turn = 0): Transform => { const c = Math.cos(turn * Math.PI / 180), s = Math.sin(turn * Math.PI / 180); return { kind: 'transform', m: [c * sx, 0, s * sx, 0, 0, 1, 0, 0, -s * sy, 0, c * sy, 0, x, 0, y, 1] }; };
test('a placed picture on a strip: the lights read what a screen shows there, and beside it the colour is exact', () => {
  const colour = Array.from({ length: 360 }, (_, i) => i * 29 % 256);
  for (const file of ['m.jpg', 'tall.mp4']) for (const [x, y, sx, sy, turn] of [[0, 0, 1, 1, 0], [250, -100, 1, 1, 0], [0, 0, 0.5, 0.5, 0], [-300, 50, 0.7, 0.4, 30], [0, 0, 1, 1, 90], [100, 0, 2, 1.5, -200], [0, 0, -1, 1, 0]] as const) for (const [from, to] of [[{ x: 0, y: 0.5 }, { x: 1, y: 0.5 }], [{ x: 0.9, y: 0.1 }, { x: 0.2, y: 0.8 }]] as const) {
    const wide = WIDE[file] ?? 16 / 9, l = { ...(file === 'm.jpg' ? image(file) : film(file)), transform: T(x, y, sx, sy, turn) }, p = player({ count: 120 }); p.send(0, [l], { from, to }, colour); p.ready(file);
    const w = p.send(16, [l], { from, to }, colour).wire({ [`${file === 'm.jpg' ? 'image' : 'film'}:${file}`]: map }), r = turn * Math.PI / 180; let inside = 0, beside = 0;
    for (let i = 0; i < 120; i++) {
      // The light on the screen, from its middle in heights, and back through the Transform to the picture.
      const qx = (from.x + (to.x - from.x) * i / 119 - 0.5) * wide - x / 1000, qy = from.y + (to.y - from.y) * i / 119 - 0.5 - y / 1000, u = (Math.cos(r) * qx + Math.sin(r) * qy) / sx / wide + 0.5, v = (-Math.sin(r) * qx + Math.cos(r) * qy) / sy + 0.5, edge = Math.min(u, 1 - u, v, 1 - v), got = w.slice(i * 3, i * 3 + 3), what = `${file} ${[x, y, sx, sy, turn]} light ${i}`;
      if (edge > 0.04) { inside++; near(got, [G(u), G(v), 0], 5, what); } else if (edge < -0.04) { beside++; assert.deepEqual(got, colour.slice(i * 3, i * 3 + 3), what); }
    }
    assert.ok(inside + beside > 60, `${inside} ${beside}`);
  }
});

test('a placed picture on a strip: a half of it is half of its light, two of them, and nothing for a Transform that is no place', () => {
  const p = player({ count: 40 }), c = new Array<number>(120).fill(100), looks = { 'image:w.jpg': (): number[] => [1, 1, 1], 'image:k.jpg': (): number[] => [0, 0, 0] }, right = { ...image('w.jpg', 0.5), transform: T(16000 / 36, 0, 0.5, 1) };
  const w = reds(p.send(0, [right], {}, c).wire(looks)); assert.deepEqual([w[5], w[35]], [100, 178]);
  // Over a picture that fills the screen: beside it that one stays, as much as the mix gives it, and the rest is the colour.
  const two = reds(p.send(16, [image('k.jpg'), right], {}, c).wire(looks)); assert.equal(two[5], 50); assert.ok(Math.abs(two[35]! - G(0.5)) <= 1);
  for (const m of [T(0, 0, 0), T(0, 0, 1e300), T(1e300, 0), { kind: 'transform', m: new Array(16).fill(NaN) } as Transform]) { const r = p.send(32, [{ ...image('w.jpg'), transform: m }], {}, c); assert.deepEqual(r.wire(looks), c); assert.ok(!/null/.test(JSON.stringify(r.tick))); }
});
