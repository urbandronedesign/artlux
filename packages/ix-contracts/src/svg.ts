// A whole SVG file as shapes with their own colours: for who draws it (ix-draw), and for who lists the names of its parts (the app, the assistant). Pure.
// The file is a stranger's: nothing of it runs, no link is followed, no entity is expanded, and all that can multiply has an end.
import { flatten, line, round, svg as path, T, type Outline, type Run } from './path.ts';
import type { Colour } from './values.ts';

/** As the canvas counts: x' = a x + c y + e, y' = b x + d y + f. */
export type M6 = readonly [number, number, number, number, number, number];
export interface Stop { at: number; colour: Colour; opacity: number }
/** `line`: from x, y to x, y. `ring`: x, y, r of the focus, then of the circle. `m`: from the space of the gradient into that of the shape. */
export type SvgPaint = { opacity: number } & ({ colour: Colour } | { stops: Stop[]; m: M6; line?: [number, number, number, number]; ring?: [number, number, number, number, number, number] });
export interface SvgPen { width: number; cap: 'butt' | 'round' | 'square'; join: 'miter' | 'round' | 'bevel'; miter: number; dash: number[]; offset: number }
/** Its line lies in its own space, `m` brings it into the drawing: so a stroke is squeezed as the drawing program does it. */
export interface SvgShape { is: 'shape'; names: string[]; outline: Outline; m: M6; even: boolean; fill: SvgPaint | null; stroke: SvgPaint | null; pen: SvgPen; /** The stroke lies below the fill. */ under: boolean }
/** `clip`: only inside of these, all of them. `mask`: as much as it covers, or as it is bright. */
export interface SvgGroup { is: 'group'; names: string[]; kids: SvgThing[]; opacity: number; clip?: SvgShape[][]; mask?: { by: 'alpha' | 'light'; group: SvgGroup } }
export type SvgThing = SvgShape | SvgGroup;
/** 0, 0 is the middle of the drawing. */
export interface SvgArt { root: SvgGroup; width: number; height: number; /** Of its parts, as they were called in the drawing program, in their order. */ names: string[]; /** What is in it and is not drawn, in plain words. */ cannot: string[]; shapes: number }

export const MAX_SVG = 8 << 20;
const MOST_TAGS = 200_000, MOST_SHAPES = 50_000, DEEP = 200, DEEP_USE = 20, MOST_NAMES = 2000;

// ── The text as a tree ──
interface Tag { name: string; at: Record<string, string>; kids: Tag[]; text: string; up: Tag | null }
const SIGNS: Record<string, string> = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" };
/** Only what every XML knows. An entity that the file makes itself says nothing: that is how a small file becomes a huge one. */
const plain = (s: string): string => s.includes('&') ? s.replace(/&(#x[\da-f]{1,6}|#\d{1,7}|\w{1,40});/gi, (_, e: string) => { if (e[0] !== '#') return SIGNS[e] ?? ''; const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : Number(e.slice(1)); return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : ''; }) : s;
const NOT = 'This is no SVG drawing. Save it as SVG in the drawing program.', CUT = 'This SVG file is not complete. Save it again.';
function read(text: string): Tag {
  let i = 0, now: Tag | null = null, root: Tag | null = null, tags = 0, deep = 0;
  /** The next `end` that does not stand in quotes. */
  const past = (from: number, end: string): number => { for (let k = from; k < text.length; k++) { const c = text[k]!; if (c === end) return k; if (c === '"' || c === "'") { k = text.indexOf(c, k + 1); if (k < 0) break; } } throw new Error(CUT); };
  const skip = (end: string): void => { const k = text.indexOf(end, i); if (k < 0) throw new Error(CUT); i = k + end.length; };
  for (;;) {
    const a = text.indexOf('<', i); if (a < 0) break;
    if (now?.name === 'style' && a > i) now.text += plain(text.slice(i, a));
    i = a;
    if (text.startsWith('<!--', i)) { i += 4; skip('-->'); continue; }
    if (text.startsWith('<![CDATA[', i)) { const from = i + 9; skip(']]>'); if (now?.name === 'style') now.text += text.slice(from, i - 3); continue; }
    if (text.startsWith('<?', i)) { skip('?>'); continue; }
    if (text.startsWith('<!', i)) { const e = past(i, '>'), b = text.indexOf('[', i); i = (b > 0 && b < e ? past(past(b, ']'), '>') : e) + 1; continue; }
    const e = past(i, '>'), end = text[i + 1] === '/', alone = text[e - 1] === '/', m = /^[^\s/>]+/.exec(text.slice(i + (end ? 2 : 1), Math.min(e, i + 200)));
    if (end) { if (!now) throw new Error(NOT); now = now.up; deep--; i = e + 1; if (!now) break; continue; }
    if (!m) throw new Error(NOT);
    if (++tags > MOST_TAGS) throw new Error('This drawing has more than 200,000 things in it. Make it simpler.');
    const t: Tag = { name: m[0], at: {}, kids: [], text: '', up: now };
    for (const [, k, x, y] of text.slice(i + 1 + m[0].length, e).matchAll(/([^\s=/"']+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) t.at[k!] = plain(x ?? y!);
    if (now) now.kids.push(t); else { if (!/^([\w.-]+:)?svg$/.test(t.name)) throw new Error(NOT); root = t; }
    i = e + 1; if (alone) { if (!now) break; continue; }
    if (++deep > DEEP) throw new Error('This drawing has too many groups in groups.'); now = t;
  }
  if (!root) throw new Error(NOT); if (now) throw new Error(CUT);
  const own = root.name.slice(0, -3);
  if (own) { const all = [root]; while (all.length) { const t = all.pop()!; if (t.name.startsWith(own)) t.name = t.name.slice(own.length); all.push(...t.kids); } }
  return root;
}

// ── Numbers, colours, places ──
const PER: Record<string, number> = { '': 1, px: 1, pt: 4 / 3, pc: 16, mm: 96 / 25.4, cm: 96 / 2.54, q: 96 / 101.6, in: 96, em: 16, rem: 16, ex: 8 };
/** A length, in the pixels of an SVG: 96 for an inch. `of`: what 100 % is. */
function size(s: string | undefined, of: number, or: number): number {
  const m = /^\s*([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)\s*([a-z]*|%)\s*$/i.exec(s ?? ''); if (!m) return or;
  const k = m[2] === '%' ? of / 100 : PER[m[2]!.toLowerCase()], n = Number(m[1]) * (k ?? NaN); return Number.isFinite(n) ? n : or;
}
const all = (s: string | undefined): number[] => (s?.match(/[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/gi) ?? []).map(Number).filter(Number.isFinite);
const share = (s: string | undefined, or = 1): number => Math.min(1, Math.max(0, size(s, 1, or)));
const SAME: M6 = [1, 0, 0, 1, 0, 0];
export const by = (p: M6, q: M6): M6 => p === SAME ? q : q === SAME ? p : [p[0] * q[0] + p[2] * q[1], p[1] * q[0] + p[3] * q[1], p[0] * q[2] + p[2] * q[3], p[1] * q[2] + p[3] * q[3], p[0] * q[4] + p[2] * q[5] + p[4], p[1] * q[4] + p[3] * q[5] + p[5]];
const shift = (x: number, y: number): M6 => [1, 0, 0, 1, x, y];
function moves(s: string | undefined): M6 {
  let m = SAME;
  for (const [, name, inner] of (s ?? '').matchAll(/([a-z]+)\s*\(([^)]*)\)/gi)) {
    const v = all(inner), [a = 0, b, c] = v, r = Math.PI / 180, k = name!.toLowerCase(), cos = Math.cos(a * r), sin = Math.sin(a * r);
    const q: M6 | null = k === 'matrix' ? v.length === 6 ? v as unknown as M6 : null : k === 'translate' ? shift(a, b ?? 0) : k === 'translatex' ? shift(a, 0) : k === 'translatey' ? shift(0, a) : k === 'scale' ? [a, 0, 0, b ?? a, 0, 0] : k === 'scalex' ? [a, 0, 0, 1, 0, 0] : k === 'scaley' ? [1, 0, 0, a, 0, 0]
      : k === 'rotate' ? by(by(shift(b ?? 0, c ?? 0), [cos, sin, -sin, cos, 0, 0]), shift(-(b ?? 0), -(c ?? 0))) : k === 'skewx' ? [1, 0, Math.tan(a * r), 1, 0, 0] : k === 'skewy' ? [1, Math.tan(a * r), 0, 1, 0, 0] : null;
    if (q) m = by(m, q);
  }
  return m;
}
const NAMED = Object.fromEntries('aliceblue f0f8ff antiquewhite faebd7 aqua 00ffff aquamarine 7fffd4 azure f0ffff beige f5f5dc bisque ffe4c4 black 000000 blanchedalmond ffebcd blue 0000ff blueviolet 8a2be2 brown a52a2a burlywood deb887 cadetblue 5f9ea0 chartreuse 7fff00 chocolate d2691e coral ff7f50 cornflowerblue 6495ed cornsilk fff8dc crimson dc143c cyan 00ffff darkblue 00008b darkcyan 008b8b darkgoldenrod b8860b darkgray a9a9a9 darkgreen 006400 darkgrey a9a9a9 darkkhaki bdb76b darkmagenta 8b008b darkolivegreen 556b2f darkorange ff8c00 darkorchid 9932cc darkred 8b0000 darksalmon e9967a darkseagreen 8fbc8f darkslateblue 483d8b darkslategray 2f4f4f darkslategrey 2f4f4f darkturquoise 00ced1 darkviolet 9400d3 deeppink ff1493 deepskyblue 00bfff dimgray 696969 dimgrey 696969 dodgerblue 1e90ff firebrick b22222 floralwhite fffaf0 forestgreen 228b22 fuchsia ff00ff gainsboro dcdcdc ghostwhite f8f8ff gold ffd700 goldenrod daa520 gray 808080 green 008000 greenyellow adff2f grey 808080 honeydew f0fff0 hotpink ff69b4 indianred cd5c5c indigo 4b0082 ivory fffff0 khaki f0e68c lavender e6e6fa lavenderblush fff0f5 lawngreen 7cfc00 lemonchiffon fffacd lightblue add8e6 lightcoral f08080 lightcyan e0ffff lightgoldenrodyellow fafad2 lightgray d3d3d3 lightgreen 90ee90 lightgrey d3d3d3 lightpink ffb6c1 lightsalmon ffa07a lightseagreen 20b2aa lightskyblue 87cefa lightslategray 778899 lightslategrey 778899 lightsteelblue b0c4de lightyellow ffffe0 lime 00ff00 limegreen 32cd32 linen faf0e6 magenta ff00ff maroon 800000 mediumaquamarine 66cdaa mediumblue 0000cd mediumorchid ba55d3 mediumpurple 9370db mediumseagreen 3cb371 mediumslateblue 7b68ee mediumspringgreen 00fa9a mediumturquoise 48d1cc mediumvioletred c71585 midnightblue 191970 mintcream f5fffa mistyrose ffe4e1 moccasin ffe4b5 navajowhite ffdead navy 000080 oldlace fdf5e6 olive 808000 olivedrab 6b8e23 orange ffa500 orangered ff4500 orchid da70d6 palegoldenrod eee8aa palegreen 98fb98 paleturquoise afeeee palevioletred db7093 papayawhip ffefd5 peachpuff ffdab9 peru cd853f pink ffc0cb plum dda0dd powderblue b0e0e6 purple 800080 rebeccapurple 663399 red ff0000 rosybrown bc8f8f royalblue 4169e1 saddlebrown 8b4513 salmon fa8072 sandybrown f4a460 seagreen 2e8b57 seashell fff5ee sienna a0522d silver c0c0c0 skyblue 87ceeb slateblue 6a5acd slategray 708090 slategrey 708090 snow fffafa springgreen 00ff7f steelblue 4682b4 tan d2b48c teal 008080 thistle d8bfd8 tomato ff6347 turquoise 40e0d0 violet ee82ee wheat f5deb3 white ffffff whitesmoke f5f5f5 yellow ffff00 yellowgreen 9acd32'.match(/\w+ \w+/g)!.map(x => x.split(' ')));
type Dye = { colour: Colour; opacity: number };
/** Null: it is none that we know. */
function dye(s: string): Dye | null {
  s = s.trim().toLowerCase(); if (s === 'transparent') return { colour: { r: 0, g: 0, b: 0 }, opacity: 0 };
  const hex = /^#([\da-f]{3,8})$/.exec(s)?.[1] ?? (Object.hasOwn(NAMED, s) ? NAMED[s]! : null);
  if (hex) { const n = hex.length; if (n === 5 || n === 7) return null; const p = n < 6 ? [...hex].map((c: string) => parseInt(c + c, 16)) : hex.match(/../g)!.map((c: string) => parseInt(c, 16)); return { colour: { r: p[0]! / 255, g: p[1]! / 255, b: p[2]! / 255 }, opacity: (p[3] ?? 255) / 255 }; }
  const f = /^(rgb|hsl)a?\(([^)]*)\)$/.exec(s); if (!f) return null;
  const v = f[2]!.split(/[\s,/]+/).filter(Boolean); if (v.length < 3) return null;
  const opacity = share(v[3]), c = (x: number): number => Math.min(1, Math.max(0, x));
  if (f[1] === 'rgb') { const [r, g, b] = v.map(x => c(size(x, 255, 0) / 255)); return { colour: { r: r!, g: g!, b: b! }, opacity }; }
  const h = (((parseFloat(v[0]!) || 0) / 30) % 12 + 12) % 12, S = c(size(v[1], 1, 0)), L = c(size(v[2], 1, 0)), at = (n: number): number => { const k = (n + h) % 12; return L - S * Math.min(L, 1 - L) * Math.max(-1, Math.min(k - 3, 9 - k, 1)); };
  return { colour: { r: at(0), g: at(8), b: at(4) }, opacity };
}

// ── How things look: attributes, then the classes of <style>, then style="" ──
type Look = Record<string, string>;
const DOWN = ['fill', 'fill-opacity', 'fill-rule', 'stroke', 'stroke-width', 'stroke-opacity', 'stroke-linecap', 'stroke-linejoin', 'stroke-miterlimit', 'stroke-dasharray', 'stroke-dashoffset', 'color', 'visibility', 'clip-rule', 'paint-order', 'marker', 'marker-start', 'marker-mid', 'marker-end'];
const OWN = ['opacity', 'display', 'clip-path', 'mask', 'mask-type', 'filter', 'mix-blend-mode', 'transform', 'transform-origin', 'stop-color', 'stop-opacity', 'vector-effect'];
const KNOWN = new Set([...DOWN, ...OWN]);
interface Rule { tag: string; id: string; classes: string[]; weight: number; says: Look }
const written = (s: string): Look => { const o: Look = {}; for (const x of s.split(';')) { const k = x.indexOf(':'); if (k > 0) { const n = x.slice(0, k).trim().toLowerCase(); if (KNOWN.has(n)) o[n] = x.slice(k + 1).replace(/!\s*important/i, '').trim(); } } return o; };
function sheet(css: string, no: (what: string) => void): Rule[] {
  const out: Rule[] = []; css = css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/<!--|-->/g, '');
  // What stands in @media, @font-face and the like is left out, with all its braces.
  for (let i = 0; i < css.length;) {
    if (/\s/.test(css[i]!)) { i++; continue; }
    const a = css.indexOf('{', i), semi = css.indexOf(';', i);
    if (css[i] === '@' && (a < 0 || semi >= 0 && semi < a)) { if (/^@import/i.test(css.slice(i, i + 8))) no('styles from another file'); if (semi < 0) break; i = semi + 1; continue; }
    if (a < 0) break;
    let z = css.indexOf('}', a); if (z < 0) z = css.length;
    if (css[i] === '@') { let deep = 1, k = a + 1; for (; k < css.length && deep; k++) if (css[k] === '{') deep++; else if (css[k] === '}') deep--; if (/^@(media|supports)/i.test(css.slice(i, i + 9))) no('styles that count only sometimes (@media)'); i = k; continue; }
    const says = written(css.slice(a + 1, z));
    if (Object.keys(says).length) for (const s of css.slice(i, a).split(',')) {
      const w = s.trim(), m = /^([\w-]+|\*)?((?:[.#][^\s.#:>+~[\]]+)*)$/.exec(w); if (!w || !m) { if (w) no('styles for things inside of others'); continue; }
      const bits = m[2]!.match(/[.#][^.#]+/g) ?? [], id = bits.find(b => b[0] === '#')?.slice(1) ?? '', classes = bits.filter(b => b[0] === '.').map(b => b.slice(1)), tag = m[1] && m[1] !== '*' ? m[1] : '';
      out.push({ tag, id, classes, says, weight: (id ? 1e4 : 0) + classes.length * 100 + (tag ? 1 : 0) });
    }
    i = z + 1;
  }
  return out.sort((x, y) => x.weight - y.weight);
}

// ── Names ──
/** Illustrator writes the signs that an id may not have as _x20_. */
const decoded = (s: string): string => s.replace(/_x([\da-f]{2,5})_/gi, (_, h: string) => String.fromCodePoint(Math.min(0x10ffff, parseInt(h, 16)))).replace(/\s+/g, ' ').trim().slice(0, 200);
/** A name that the program gave by itself: path1234, g12, Vector_2. */
const NUMBERED = /^(path|g|rect|circle|ellipse|line|polyline|polygon|use|svg|layer|text|tspan|image|clippath|mask|vector|group|frame|union|subtract|svgid|xmlid|shape|curve)?[ _-]*[\d _-]*$/i;
function namesOf(t: Tag): string[] {
  const label = t.at['inkscape:label'] ?? t.at['serif:id'] ?? t.at['data-name'], id = t.at.id;
  return [...new Set([label, id && decoded(id)].filter((x): x is string => !!x?.trim()).map(x => x.trim().slice(0, 200)))];
}

const HINT: Record<string, string> = { text: 'turn it into paths in the drawing program', 'pictures in the file': 'take ImageFile and DrawPicture for them', 'filter effects': 'the things are there, without the effect' };
/** It throws in plain words. */
export function readSvg(text: string): SvgArt {
  if (text.length > MAX_SVG) throw new Error(`This drawing is too large: ${(text.length / 1048576).toFixed(1)} MB, ${MAX_SVG >> 20} MB at most. Make it simpler, or take ImageFile for it.`);
  const root = read(text), ids = new Map<string, Tag>(), css: string[] = [], missed = new Map<string, { n: number; names: Set<string> }>(), names: string[] = [];
  const no = (what: string, t?: Tag): void => { const m = missed.get(what) ?? { n: 0, names: new Set() }; m.n++; const n = t && namesOf(t)[0]; if (n && m.names.size < 3) m.names.add(n); missed.set(what, m); };
  for (const walk = [root]; walk.length;) { const t = walk.pop()!; if (t.at.id && !ids.has(t.at.id)) ids.set(t.at.id, t); if (t.name === 'style') css.unshift(t.text); for (let k = t.kids.length - 1; k >= 0; k--) walk.push(t.kids[k]!); }
  const rules = sheet(css.reverse().join('\n'), no), fine = rules.filter(r => r.id || r.classes.length), byTag = rules.filter(r => !r.id && !r.classes.length);
  // Most rules are for one class: looked up by it, a file with 5000 classes stays quick.
  const byClass = new Map<string, Rule[]>(); for (const r of fine) { const k = r.id ? `#${r.id}` : `.${r.classes[0]!}`; (byClass.get(k) ?? byClass.set(k, []).get(k)!).push(r); }
  let seen = 0, shapes = 0;
  const lookOf = (t: Tag, up: Look): Look => {
    const o: Look = {}; for (const k of DOWN) if (up[k] !== undefined) o[k] = up[k]!;
    const put = (k: string, v: string): void => { if (v === 'inherit') { if (up[k] !== undefined) o[k] = up[k]!; else delete o[k]; } else o[k] = v; };
    for (const k in t.at) if (KNOWN.has(k)) put(k, t.at[k]!.trim());
    const cl = t.at.class?.split(/\s+/).filter(Boolean) ?? [], mine = byTag.filter(r => !r.tag || r.tag === t.name);
    if (cl.length || t.at.id) for (const k of new Set([...cl.map(c => `.${c}`), ...t.at.id ? [`#${t.at.id}`] : []])) for (const r of byClass.get(k) ?? []) if ((!r.tag || r.tag === t.name) && (!r.id || r.id === t.at.id) && r.classes.every(c => cl.includes(c))) mine.push(r);
    for (const r of mine.length > 1 ? mine.sort((x, y) => x.weight - y.weight) : mine) for (const k in r.says) put(k, r.says[k]!);
    if (t.at.style) { const s = written(t.at.style); for (const k in s) put(k, s[k]!); }
    return o;
  };
  const link = (s: string | undefined): string | null => /^\s*url\(\s*["']?#([^"')]+)["']?\s*\)/.exec(s ?? '')?.[1] ?? null;
  /** The thing in the file that a `use` or a gradient speaks of. Others are not fetched. */
  const other = (t: Tag): Tag | null => { const h = (t.at.href ?? t.at['xlink:href'] ?? '').trim(); if (!h) return null; if (h[0] !== '#') { no('things from other files', t); return null; } return ids.get(h.slice(1)) ?? null; };

  // ── Paints ──
  interface Grade { round: boolean; at: Record<string, string>; stops: Stop[]; look: Look }
  const grades = new Map<Tag, Grade | null>();
  function grade(t: Tag, way: Tag[] = []): Grade | null {
    const had = grades.get(t); if (had !== undefined) return had; if (way.includes(t) || way.length > DEEP_USE) return null;
    const from = other(t), below = from && /Gradient$/.test(from.name) ? grade(from, [...way, t]) : null, own = lookOf(t, {}); let last = 0;
    const stops = t.kids.filter(k => k.name === 'stop').map((k): Stop => { const l = lookOf(k, own), c = l['stop-color'] ?? 'black', d = dye(c === 'currentColor' ? l.color ?? 'black' : c) ?? { colour: { r: 0, g: 0, b: 0 }, opacity: 1 }; last = Math.max(last, share(k.at.offset, 0)); return { at: last, colour: d.colour, opacity: d.opacity * share(l['stop-opacity']) }; });
    const { id: _, ...at } = t.at, g: Grade = { round: t.name === 'radialGradient', at: { ...below?.at, ...at }, stops: stops.length ? stops : below?.stops ?? [], look: own };
    if (own.transform) g.at.gradientTransform = own.transform;
    if (g.at.spreadMethod && g.at.spreadMethod !== 'pad') no('gradients that repeat', t);
    grades.set(t, g); return g;
  }
  type Box4 = [number, number, number, number];
  function paint(s: string | undefined, l: Look, opacity: number, t: Tag, box: () => Box4 | null, w: number, h: number): SvgPaint | null {
    if (!s || s === 'none') return null;
    const id = link(s);
    if (id !== null) {
      const g = ids.get(id), or = s.slice(s.indexOf(')') + 1).trim();
      if (!g || !/^(linear|radial)Gradient$/.test(g.name)) { if (g) no(g.name === 'pattern' ? 'patterns' : 'colours of a kind that we do not know', t); return or && !link(or) ? paint(or, l, opacity, t, box, w, h) : null; }
      const v = grade(g); if (!v?.stops.length) return null;
      const end = v.stops.at(-1)!; if (v.stops.length === 1) return { colour: end.colour, opacity: opacity * end.opacity };
      const own = v.at.gradientUnits === 'userSpaceOnUse', b = own ? null : box(); if (!own && (!b || b[2] <= b[0] || b[3] <= b[1])) return { colour: end.colour, opacity: opacity * end.opacity };
      const m = by(b ? [b[2] - b[0], 0, 0, b[3] - b[1], b[0], b[1]] : SAME, moves(v.at.gradientTransform)), W = b ? 1 : w, H = b ? 1 : h, D = b ? 1 : Math.hypot(w, h) / Math.SQRT2, n = (k: string, of: number, or: string): number => size(v.at[k] ?? or, of, 0);
      if (!v.round) { const line: Box4 = [n('x1', W, '0%'), n('y1', H, '0%'), n('x2', W, '100%'), n('y2', H, '0%')]; return line[0] === line[2] && line[1] === line[3] ? { colour: end.colour, opacity: opacity * end.opacity } : { opacity, stops: v.stops, m, line }; }
      const cx = n('cx', W, '50%'), cy = n('cy', H, '50%'), r = n('r', D, '50%'); let fx = size(v.at.fx, W, cx), fy = size(v.at.fy, H, cy); if (!(r > 0)) return { colour: end.colour, opacity: opacity * end.opacity };
      // A focus on or outside of the circle would make a cone.
      const far = Math.hypot(fx - cx, fy - cy) / r; if (far > 0.99) { fx = cx + (fx - cx) * 0.99 / far; fy = cy + (fy - cy) * 0.99 / far; }
      return { opacity, stops: v.stops, m, ring: [fx, fy, Math.max(0, size(v.at.fr, D, 0)), cx, cy, r] };
    }
    const d = dye(s === 'currentColor' || s === 'currentcolor' ? l.color ?? 'black' : s); if (!d) { if (/^context-/.test(s)) return null; no('colours of a kind that we do not know', t); return null; }
    return { colour: d.colour, opacity: opacity * d.opacity };
  }

  // ── Shapes ──
  function outline(t: Tag, w: number, h: number): Outline {
    const a = t.at, x = (k: string, or = 0): number => size(a[k], w, or), y = (k: string, or = 0): number => size(a[k], h, or), D = Math.hypot(w, h) / Math.SQRT2;
    const oval = (cx: number, cy: number, rx: number, ry: number): Outline => { if (!(rx > 0 && ry > 0)) return []; const r: Run = { x: cx + rx, y: cy, to: [], closed: true }; round(r, cx, cy, rx, ry, 0, 0, T); return [r]; };
    if (t.name === 'path') { if (!a.d?.trim() || a.d.trim() === 'none') return []; const r = path(a.d, MAX_SVG); if (r.wrong) no('paths with a mistake', t); return r.outline; }
    if (t.name === 'circle') { const r = size(a.r, D, 0); return oval(x('cx'), y('cy'), r, r); }
    if (t.name === 'ellipse') return oval(x('cx'), y('cy'), x('rx', y('ry')), y('ry', x('rx')));
    if (t.name === 'rect') {
      const X = x('x'), Y = y('y'), W = x('width'), H = y('height'); if (!(W > 0 && H > 0)) return [];
      const rx = Math.min(W / 2, Math.max(0, x('rx', y('ry')))), ry = Math.min(H / 2, Math.max(0, y('ry', x('rx')))), r: Run = { x: X + rx, y: Y, to: [], closed: true }, c = rx > 0 && ry > 0; if (!c) r.x = X;
      line(r, X + W - (c ? rx : 0), Y); if (c) round(r, X + W - rx, Y + ry, rx, ry, 0, -T / 4, T / 4); line(r, X + W, Y + H - (c ? ry : 0)); if (c) round(r, X + W - rx, Y + H - ry, rx, ry, 0, 0, T / 4);
      line(r, X + (c ? rx : 0), Y + H); if (c) { round(r, X + rx, Y + H - ry, rx, ry, 0, T / 4, T / 4); line(r, X, Y + ry); round(r, X + rx, Y + ry, rx, ry, 0, T / 2, T / 4); }
      return [r];
    }
    const p = t.name === 'line' ? [x('x1'), y('y1'), x('x2'), y('y2')] : all(a.points); if (p.length < 4) return [];
    const r: Run = { x: p[0]!, y: p[1]!, to: [], closed: t.name === 'polygon' }; for (let i = 2; i + 1 < p.length; i += 2) line(r, p[i]!, p[i + 1]!); return [r];
  }
  const boxOf = (o: Outline): Box4 | null => { const b: Box4 = [Infinity, Infinity, -Infinity, -Infinity]; for (const r of o) { const p = flatten(r); for (let i = 0; i < p.length; i += 2) { b[0] = Math.min(b[0], p[i]!); b[1] = Math.min(b[1], p[i + 1]!); b[2] = Math.max(b[2], p[i]!); b[3] = Math.max(b[3], p[i + 1]!); } } return b[2] >= b[0] ? b : null; };
  /** Of all in a thing, in the space that `into` goes back to: what a clip or a mask in shares of it needs. */
  const boxIn = (g: SvgThing[], m: M6): Box4 | null => { const k = m[0] * m[3] - m[1] * m[2]; if (!k) return null; const back: M6 = [m[3] / k, -m[1] / k, -m[2] / k, m[0] / k, (m[2] * m[5] - m[3] * m[4]) / k, (m[1] * m[4] - m[0] * m[5]) / k], b: Box4 = [Infinity, Infinity, -Infinity, -Infinity], go = (t: SvgThing): void => { if (t.is === 'group') { t.kids.forEach(go); return; } const q = by(back, t.m); for (const r of t.outline) { const p = flatten(r); for (let i = 0; i < p.length; i += 2) { const x = q[0] * p[i]! + q[2] * p[i + 1]! + q[4], y = q[1] * p[i]! + q[3] * p[i + 1]! + q[5]; b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); } } }; g.forEach(go); return b[2] >= b[0] ? b : null; };
  const SHAPES = new Set(['path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon']), GROUPS = new Set(['g', 'a', 'svg', 'switch', 'use', 'symbol']), QUIET = new Set(['defs', 'style', 'title', 'desc', 'metadata', 'linearGradient', 'radialGradient', 'clipPath', 'mask', 'symbol', 'pattern', 'marker', 'filter', 'view', 'cursor', 'font', 'font-face', 'color-profile', 'solidColor']);
  const WORD: Record<string, string> = { text: 'text', image: 'pictures in the file', foreignObject: 'parts of a web page', script: 'scripts', animate: 'movements', animateTransform: 'movements', animateMotion: 'movements', set: 'movements', video: 'films', audio: 'sounds' };
  /** `viewBox` and `preserveAspectRatio`: from the inside into a frame of w, h. */
  function fits(t: Tag, w: number, h: number): { m: M6; w: number; h: number } {
    const v = all(t.at.viewBox); if (v.length !== 4 || !(v[2]! > 0 && v[3]! > 0)) return { m: SAME, w, h };
    const how = t.at.preserveAspectRatio ?? '', sx = w / v[2]!, sy = h / v[3]!, k = /slice/.test(how) ? Math.max(sx, sy) : Math.min(sx, sy), X = /none/.test(how) ? sx : k, Y = /none/.test(how) ? sy : k, at = (s: string): number => new RegExp(`${s}Min`, 'i').test(how) ? 0 : new RegExp(`${s}Max`, 'i').test(how) ? 1 : 0.5;
    return { m: [X, 0, 0, Y, (w - v[2]! * X) * at('x') - v[0]! * X, (h - v[3]! * Y) * at('Y') - v[1]! * Y], w: v[2]!, h: v[3]! };
  }
  interface Where { m: M6; w: number; h: number; look: Look; uses: Tag[]; /** In a clip: only the outlines count. */ clip?: true; /** Its names are nobody's: a mask. */ mute?: true }
  const frame = (x: number, y: number, w: number, h: number, m: M6): SvgShape => { const r: Run = { x, y, to: [], closed: true }; line(r, x + w, y); line(r, x + w, y + h); line(r, x, y + h); return { is: 'shape', names: [], outline: [r], m, even: false, fill: { colour: { r: 0, g: 0, b: 0 }, opacity: 1 }, stroke: null, pen: PEN, under: false }; };
  const PEN: SvgPen = { width: 0, cap: 'butt', join: 'miter', miter: 4, dash: [], offset: 0 };
  /** The shapes of a clipPath, and of the clips that it has itself. */
  function clips(id: string, at: Where, box: () => Box4 | null, way: string[] = []): SvgShape[][] {
    const t = ids.get(id); if (t?.name !== 'clipPath' || way.includes(id)) return []; const l = lookOf(t, {}), b = t.at.clipPathUnits === 'objectBoundingBox' ? box() : null, m = by(by(at.m, b ? [b[2] - b[0], 0, 0, b[3] - b[1], b[0], b[1]] : SAME), moves(l.transform)), flat: SvgShape[] = [];
    const go = (x: SvgThing): void => { if (x.is === 'shape') flat.push(x); else x.kids.forEach(go); };
    for (const k of t.kids) { const x = thing(k, { ...at, m, look: l, clip: true, mute: true }); if (x) go(x); }
    const more = link(l['clip-path']); return [flat, ...more ? clips(more, at, box, [...way, id]) : []];
  }
  function thing(t: Tag, at: Where): SvgThing | null {
    if (++seen > MOST_TAGS) throw new Error('This drawing uses its own parts too often. Make it simpler.');
    const shape = SHAPES.has(t.name);
    if (!shape && !GROUPS.has(t.name)) { if (QUIET.has(t.name) || t.name.includes(':')) return null; no(WORD[t.name] ?? `<${t.name.slice(0, 30)}>`, t); return null; }
    const l = lookOf(t, at.look); if (l.display === 'none') return null;
    const own = names_(t, at), m = by(at.m, moves(l.transform)); if (l.transform && l['transform-origin'] && !/^\s*(0(px|%)?\s*)+$/.test(l['transform-origin'])) no('turns around a place that a style gives', t);
    let out: SvgThing | null = null;
    if (shape) {
      const o = outline(t, at.w, at.h); if (!o.length || !at.clip && (l.visibility === 'hidden' || l.visibility === 'collapse')) return null;
      if (++shapes > MOST_SHAPES) throw new Error(`This drawing has more than 50,000 shapes. Make it simpler, or take ImageFile for it.`);
      let had: Box4 | null | undefined; const box = (): Box4 | null => had === undefined ? had = boxOf(o) : had;
      if (at.clip) out = { is: 'shape', names: [], outline: o, m, even: l['clip-rule'] === 'evenodd', fill: { colour: { r: 0, g: 0, b: 0 }, opacity: 1 }, stroke: null, pen: PEN, under: false };
      else {
        const fill = t.name === 'line' ? null : paint(l.fill ?? 'black', l, share(l['fill-opacity']), t, box, at.w, at.h), D = Math.hypot(at.w, at.h) / Math.SQRT2, width = size(l['stroke-width'], D, 1), stroke = width > 0 ? paint(l.stroke, l, share(l['stroke-opacity']), t, box, at.w, at.h) : null;
        if (['marker', 'marker-start', 'marker-mid', 'marker-end'].some(k => link(l[k]))) no('arrow heads and other marks on lines', t); if (stroke && l['vector-effect'] === 'non-scaling-stroke') no('lines that keep their width at every size', t);
        const dash = !l['stroke-dasharray'] || l['stroke-dasharray'] === 'none' ? [] : l['stroke-dasharray'].split(/[\s,]+/).filter(Boolean).map(x => size(x, D, 0)), good = dash.every(x => x >= 0) && dash.some(x => x > 0), cap = l['stroke-linecap'], join = l['stroke-linejoin'];
        if (fill || stroke) out = { is: 'shape', names: own, outline: o, m, even: l['fill-rule'] === 'evenodd', fill, stroke, under: /^\s*(stroke|markers\s+stroke)/.test(l['paint-order'] ?? ''), pen: { width, cap: cap === 'round' || cap === 'square' ? cap : 'butt', join: join === 'round' || join === 'bevel' ? join : 'miter', miter: Math.max(1, size(l['stroke-miterlimit'], 1, 4)), dash: good ? dash : [], offset: size(l['stroke-dashoffset'], D, 0) } };
      }
      if (!out) return null;
    } else {
      const g: SvgGroup = { is: 'group', names: own, kids: [], opacity: 1 }; let inner: Where = { ...at, m, look: l }, kids = t.kids;
      if (t.name === 'use') {
        const o = other(t); if (!o || at.uses.includes(o) || at.uses.length > DEEP_USE) return null;
        inner = { ...inner, m: by(m, shift(size(t.at.x, at.w, 0), size(t.at.y, at.h, 0))), uses: [...at.uses, o] }; kids = [];
        const x = o.name === 'symbol' || o.name === 'svg' ? framed(o, inner, size(t.at.width, at.w, size(o.at.width, at.w, at.w)), size(t.at.height, at.h, size(o.at.height, at.h, at.h)), g) : thing(o, inner); if (x) g.kids.push(x);
      } else if (t.name === 'symbol') return null;
      else if (t.name === 'svg') { inner.m = by(m, shift(size(t.at.x, at.w, 0), size(t.at.y, at.h, 0))); framed(t, inner, size(t.at.width, at.w, at.w), size(t.at.height, at.h, at.h), g); kids = []; }
      else if (t.name === 'switch') kids = t.kids.filter(k => !k.at.requiredExtensions && k.name !== 'foreignObject' && (SHAPES.has(k.name) || GROUPS.has(k.name))).slice(0, 1);
      for (const k of kids) { const x = thing(k, inner); if (x) g.kids.push(x); }
      if (!g.kids.length) return null; out = g;
    }
    // What counts for a thing as a whole.
    if (l.filter && l.filter !== 'none') no('filter effects', t); if (l['mix-blend-mode'] && !/^(normal|pass-through)$/.test(l['mix-blend-mode'])) no('ways to mix colours (blend modes)', t);
    const opacity = at.clip ? 1 : share(l.opacity), ci = link(l['clip-path']), mi = at.clip ? null : link(l.mask), it = out;
    if (opacity >= 1 && !ci && !mi) return it;
    const g: SvgGroup = it.is === 'group' && !it.clip ? it : { is: 'group', names: it.names, kids: [it], opacity: 1 }, box = (): Box4 | null => boxIn([it], m);
    g.opacity = opacity;
    if (ci) { const c = clips(ci, { ...at, m }, box); if (c.length) g.clip = c; }
    if (mi) {
      const k = ids.get(mi); if (k?.name === 'mask' && !at.uses.includes(k)) {
        const kl = lookOf(k, {}), b = k.at.maskContentUnits === 'objectBoundingBox' ? box() : null, mm = b ? by(m, [b[2] - b[0], 0, 0, b[3] - b[1], b[0], b[1]]) : m, kids = k.kids.map(x => thing(x, { ...at, m: mm, look: kl, mute: true, uses: [...at.uses, k] })).filter((x): x is SvgThing => !!x);
        g.mask = { by: kl['mask-type'] === 'alpha' ? 'alpha' : 'light', group: { is: 'group', names: [], kids, opacity: 1 } };
      }
    }
    return g;
  }
  const names_ = (t: Tag, at: Where): string[] => { if (at.mute) return []; const n = namesOf(t); if (n[0] && t !== root && names.length < MOST_NAMES && t.name !== 'symbol') names.push(n[0]); return n; };
  /** A frame in the drawing, with its own units: what stands out of it is cut. */
  function framed(t: Tag, at: Where, w: number, h: number, g: SvgGroup): null {
    const f = fits(t, w, h), l = lookOf(t, at.look); if (t.at.viewBox && !/visible/.test(t.at.overflow ?? '')) g.clip = [[frame(0, 0, w, h, at.m)]];
    for (const k of t.kids) { const x = thing(k, { ...at, m: by(at.m, f.m), w: f.w, h: f.h, look: l }); if (x) g.kids.push(x); }
    return null;
  }
  const v = all(root.at.viewBox), boxed = v.length === 4 && v[2]! > 0 && v[3]! > 0, side = (k: 'width' | 'height'): number => /%/.test(root.at[k] ?? '%') ? 0 : size(root.at[k], 0, 0); let w = side('width'), h = side('height');
  if (boxed) { if (!(w > 0) && !(h > 0)) { w = v[2]!; h = v[3]!; } else if (!(w > 0)) w = h * v[2]! / v[3]!; else if (!(h > 0)) h = w * v[3]! / v[2]!; }
  const given = w > 0 && h > 0, f = fits(root, given ? w : 300, given ? h : 150), top = lookOf(root, {}), g: SvgGroup = { is: 'group', names: [], kids: [], opacity: share(top.opacity) };
  const fill = (m: M6): void => { g.kids = []; for (const k of root.kids) { const x = thing(k, { m, w: f.w, h: f.h, look: top, uses: [] }); if (x) g.kids.push(x); } };
  fill(given ? by(shift(-w / 2, -h / 2), f.m) : f.m);
  // It does not say how large it is: as large as what is on it.
  if (!given) { const b = boxIn(g.kids, SAME); if (b) { w = b[2] - b[0]; h = b[3] - b[1]; const to = shift(-(b[0] + b[2]) / 2, -(b[1] + b[3]) / 2), go = (t: SvgThing): void => { if (t.is === 'shape') t.m = by(to, t.m); else { t.kids.forEach(go); t.clip?.flat().forEach(go); t.mask?.group.kids.forEach(go); } }; g.kids.forEach(go); } }
  const once = [...new Set(names)], said = once.filter(n => !NUMBERED.test(n));
  const cannot = [...missed].map(([what, { n, names }]) => `${what}${n > 1 ? ` (${n} times)` : ''}${names.size ? `: ${[...names].map(x => `"${x}"`).join(', ')}` : ''}${HINT[what] ? `, ${HINT[what]}` : ''}`);
  return { root: g, width: w || 1, height: h || 1, names: said.length ? said : once, cannot, shapes };
}
/** Bytes of a file as text: programs of Windows also write UTF-16. */
export const svgText = (b: Uint8Array): string => new TextDecoder(b[0] === 0xff && b[1] === 0xfe ? 'utf-16le' : b[0] === 0xfe && b[1] === 0xff ? 'utf-16be' : 'utf-8').decode(b);
/** Only the things with this name, each at its place in the drawing. Null: there is none. */
export function partOf(g: SvgGroup, name: string): SvgGroup | null {
  const want = name.trim().toLowerCase(), go = (t: SvgThing): SvgThing | null => { if (t.names.some(n => n.toLowerCase() === want)) return t; if (t.is === 'shape') return null; const kids = t.kids.map(go).filter((x): x is SvgThing => !!x); return kids.length ? { ...t, kids } : null; };
  return go(g) as SvgGroup | null;
}
