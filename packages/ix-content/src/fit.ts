// "Make it fit": which size is enough for a picture or a model, what it costs before and after, and what the light one is called. Pure: the page, the app and the assistants ask the same functions.
import type { Edit, GraphNode, Id, PictureWeight, Project, Weight } from '@artlux/ix-contracts';
import { cardSum, enoughFor, LIBRARY, pictureBytes } from '@artlux/ix-contracts';
import { graphAt } from '@artlux/ix-project';
import { sameFile, useInstead, usesByFile, usesOf } from './uses.ts';
import type { Use } from './uses.ts';

// ── how large it is seen ────────────────────────────────────────────
/** A table says no pixels: it is taken as a 4K one. */
const TABLE = 2160;
export const heightOf = (p: Project): number => Math.max(0, ...Object.values(p.room.outputs).map(o => (o.kind === 'screen' ? o.picture?.height ?? o.height : o.kind === 'table' ? TABLE : 0))) || 1080;
/** The largest number that stands on an input; null: a wire or a channel decides. */
function most(n: GraphNode, wired: ReadonlySet<string>, pin: string): number | null {
  if (wired.has(pin)) return null;
  const x = n.in?.[pin]; if (x && !('value' in x)) return null;
  const v = x ? x.value : LIBRARY[n.use]?.in.find(i => i.name === pin)?.value, l = (Array.isArray(v) ? v : [v]).filter((k): k is number => typeof k === 'number' && Number.isFinite(k)).map(Math.abs);
  return l.length ? Math.max(...l) : null;
}
const short = (use: string) => /^artlux\/(.+)@\d+$/.exec(use)?.[1] ?? '';
/** How many pixels high the thing is that this node shows, about; null: that is not known without playing. Only plain numbers are followed, never what a wire brings. `made`: how large the model is without a Size, in units; a renderer without a camera then counts too. */
export function pixels(p: Project, u: Use, made?: number): number | null {
  const g = u.node ? graphAt(p, u.graph) : undefined; if (!g) return null;
  const H = heightOf(p), node = (id: Id) => (Object.hasOwn(g.nodes, id) ? g.nodes[id] : undefined), wires = (id: Id) => new Set(g.wires.filter(w => w.to[0] === id).map(w => w.to[1])), from = (id: Id, pin: string) => g.wires.filter(w => w.to[0] === id && w.to[1] === pin).map(w => w.from[0]);
  const num = (id: Id, pin: string) => { const n = node(id); return n ? most(n, wires(id), pin) : null; };
  const scale = (id: Id): number | null => { const t = from(id, 'Transform')[0]; if (t === undefined) return 1; if (short(node(t)?.use ?? '') !== 'transform-3d' || from(t, 'Transform').length) return null; const l = ['Scale X', 'Scale Y', 'Scale Z'].map(k => num(t, k)); return l.some(x => x === null) ? null : Math.max(...l as number[]); };
  const eye = (id: Id): number | null => {
    const c = from(id, 'Camera')[0], n = c === undefined ? undefined : node(c); if (!n) return c === undefined && made ? 1000 : null;
    const angle = num(c!, 'Angle'); let far: number | null = null;
    if (short(n.use) === 'orbit-camera') far = num(c!, 'Distance');
    if (short(n.use) === 'camera') { const w = wires(c!), v = (k: string) => { const x = n.in?.[k]; if (w.has(k) || x && !('value' in x)) return null; const y = x ? x.value : LIBRARY[n.use]?.in.find(i => i.name === k)?.value; return typeof y === 'number' ? y : null; }, l = ['X', 'Y', 'Z'].map(k => { const a = v(k), b = v(`Target ${k}`); return a === null || b === null ? null : a - b; }); if (!l.some(x => x === null)) far = Math.hypot(...l as number[]); }
    return angle && far ? 2 * far * Math.tan(angle * Math.PI / 360) : null;
  };
  /** From the thing on to every renderer that shows it. `size`: in the units of the scene. */
  const follow = (id: Id, size: number, deep: number): number | null => {
    const to = g.wires.filter(w => w.from[0] === id); if (!to.length || deep > 12) return null;
    let all = 0;
    for (const w of to) {
      const n = node(w.to[0]), is = short(n?.use ?? ''); let px: number | null = null;
      if (is === 'renderer-3d') { const seen = eye(w.to[0]); px = seen && size / seen * H; }
      else if (is === 'renderer-2d') px = size / 1000 * H;
      else if (is === 'group-3d') { const k = scale(w.to[0]); px = k === null ? null : follow(w.to[0], size * k, deep + 1); }
      else if (is === 'copy-to-points') { const k = scale(w.to[0]), s = num(w.to[0], 'Size'); px = k === null || s === null ? null : follow(w.to[0], size * k * s, deep + 1); }
      else if (is === 'draw-picture' && w.to[1] === 'Picture') { const h = num(w.to[0], 'Height'); px = h && follow(w.to[0], h, deep + 1); }
      else if (is === 'quad' && w.to[1] === 'Picture') { const h = num(w.to[0], 'Size'), k = scale(w.to[0]); px = h && k && follow(w.to[0], h * k, deep + 1); }
      else if (is === 'preview') continue;
      if (px === null) return null;
      all = Math.max(all, px);
    }
    return all || null;
  };
  const n = node(u.node), is = short(n?.use ?? '');
  if (is === 'model-file') { const s = num(u.node, 'Size') || (num(u.node, 'Size') === 0 ? made ?? 0 : 0), k = scale(u.node); return s && k ? follow(u.node, s * k, 0) : null; }
  return is === 'image-file' ? follow(u.node, 0, 0) : null;
}
/** In pixels, as large as it is ever seen; null: nobody can say without playing. */
export function seenAt(p: Project, uses: readonly Use[]): number | null { const l = uses.map(u => pixels(p, u)); return l.length && l.every(x => x !== null) ? Math.max(...l as number[]) : null; }

// ── the size ────────────────────────────────────────────────────────
export const SIZES = [256, 512, 1024, 2048, 4096] as const;
const isSize = (n: number): boolean => (SIZES as readonly number[]).includes(n);
/** The longer side is `n` then. What is smaller already stays. The one formula for the promise and for what is made. */
export const fitted = <T extends { width: number; height: number }>(x: T, n: number): T => { const e = Math.max(x.width, x.height); return e > n ? { ...x, width: Math.max(1, Math.round(x.width * n / e)), height: Math.max(1, Math.round(x.height * n / e)) } : x; };
export const edgeOf = (w: Weight): number => Math.max(0, ...w.pictures.map(x => Math.max(x.width, x.height)));
export const bytesAt = (w: Weight, n: number): number => w.pictures.reduce((k: number, x: PictureWeight) => k + pictureBytes(fitted(x, n)), 0);
/** `to`: the size to begin with. `sure`: it is known to be too large; otherwise it is only a guess that the person should look at. Null: there is nothing to make smaller. `px`: how large it is seen, if that is known. */
export function suggest(p: Project, w: Weight, uses: readonly Use[]): { edge: number; to: number; px: number | null; sure: boolean } | null {
  const edge = edgeOf(w), px = seenAt(p, uses), all = enoughFor(heightOf(p) / 1.5); if (!uses.length) return null;
  if (px !== null) { const to = enoughFor(px); return edge > to ? { edge, to, px, sure: true } : null; }
  return edge > all ? { edge, to: all, px, sure: true } : edge > 1024 ? { edge, to: 1024, px, sure: false } : null;
}

// ── its name ────────────────────────────────────────────────────────
/** How the numbers in a picture are meant. A normal is a direction, and roughness is no colour: each is made smaller in its own way. */
export type Role = 'colour' | 'numbers' | 'normal';
const PICTURE = /\.(png|jpe?g|webp)$/i, MODEL = /\.glb$/i, LIGHT = /^(assets\/.+) \((\d+)\)(?:-\d+)?(\.[a-z0-9]+)$/i;
/** Why this file cannot be made to fit, in words for a person; null: it can. */
export const noFit = (file: string): string | null => (PICTURE.test(file) || MODEL.test(file) ? null : /\.hdr$/i.test(file) ? 'A sky (.hdr) cannot be made smaller here yet. Save it smaller in the program it comes from.' : /\.gltf$/i.test(file) ? 'Save this model as one .glb file first.' : 'Only PNG, JPG and WebP pictures and .glb models can be made to fit.');
/** The original of a light one, by its name alone: `assets/gull (512).glb` comes from `assets/gull.glb`. Null: this is no name of a light one. */
export function originOf(file: string): { file: string; size: number } | null {
  const m = LIGHT.exec(file), size = Number(m?.[2]); if (!m || !isSize(size)) return null;
  // One that changed its kind has its whole old name in it.
  return { file: PICTURE.test(m[1]!) ? m[1]! : m[1]! + m[3]!, size };
}
/** Only a JPEG with colours stays one: numbers would be blurred by it, and it has no transparency. */
export function lightName(file: string, size: number, role: Role): string {
  const end = /\.[a-z0-9]+$/i.exec(file)?.[0] ?? '', keeps = MODEL.test(file) || /\.png$/i.test(file) || /\.jpe?g$/i.test(file) && role === 'colour';
  return keeps ? `${file.slice(0, -end.length)} (${size})${end}` : `${file} (${size}).png`;
}
const MAPS: Record<string, Role> = { 'Normal Map': 'normal', 'Roughness Map': 'numbers', 'Metalness Map': 'numbers', 'Shade Map': 'numbers' };
/** Of a picture: by the pins its nodes are wired to. Only what is wired directly is known here; who makes it also looks at the picture itself. */
export function roleOf(p: Project, uses: readonly Use[]): Role {
  const l = uses.flatMap(u => graphAt(p, u.graph)?.wires.filter(w => w.from[0] === u.node).map(w => MAPS[w.to[1]] ?? 'colour') ?? []);
  return l.includes('normal') ? 'normal' : l.length && l.every(r => r === 'numbers') ? 'numbers' : 'colour';
}

/** What is made, and what the document does with it: every use takes the light one, as one step. `file` may be a light one itself: then it is made from its original again. */
export function fitPlan(p: Project, file: string, size: number, there: (file: string) => boolean): { from: string; to: string; role: Role; edits: Edit[]; /** Uses that change, and those in code, which only the author changes. */ uses: Use[]; code: Use[] } {
  const uses = usesByFile(usesOf(p)).get(sameFile(file)) ?? [], o = originOf(file), from = o && there(o.file) ? o.file : file, role = roleOf(p, uses), to = lightName(from, size, role);
  return { from, to, role, edits: useInstead(p, file, to), uses: uses.filter(u => !u.code), code: uses.filter(u => u.code) };
}
/** A light one that has its original beside it. */
export const madeFrom = (file: string, there: (file: string) => boolean): { file: string; size: number } | null => { const o = originOf(file); return o && there(o.file) ? o : null; };
export const nowBytes = (w: Weight): number => cardSum([w]);
