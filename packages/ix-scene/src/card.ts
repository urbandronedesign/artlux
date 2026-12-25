// What stands on the graphics card, and how a renderer is mended. three.js only counts: it says "9 textures", never which, so
// nobody could say who left them there. Every thing that goes to the card asks to hear its own `dispose`; here we listen to that.
import * as THREE from 'three';
import type { Mark } from './assets.ts';

type Thing = THREE.BufferGeometry | THREE.Texture | THREE.Material | THREE.WebGLRenderTarget;
type Kind = 'geometry' | 'texture' | 'material';
const card = new Map<Thing, { kind: Kind; id: number }>();
/** Files whose make() is running: the textures they fill, to be sent to the card before a visitor waits for them. */
const making = new Set<Set<THREE.Texture>>();
let watching = false;

const gone = (e: { target: unknown }) => { card.delete(e.target as Thing); };
const unfilled = (e: { target: unknown }) => { for (const m of making) m.delete(e.target as THREE.Texture); };
/** Once for the page: there is one three.js, and the host is alone with it. */
export function watch(): void {
  if (watching) return;
  watching = true;
  const listen = THREE.EventDispatcher.prototype.addEventListener as (this: unknown, type: string, f: unknown) => void;
  const on = (proto: object, kind: Kind, id: (x: any) => number) => Object.defineProperty(proto, 'addEventListener', { configurable: true, writable: true, value(this: Thing, type: string, f: unknown) {
    listen.call(this, type, f);
    if (type === 'dispose' && f !== unfilled) { card.set(this, { kind, id: id(this) }); listen.call(this, type, gone); }
  } });
  on(THREE.BufferGeometry.prototype, 'geometry', g => g.id);
  on(THREE.Texture.prototype, 'texture', t => t.id);
  on(THREE.Material.prototype, 'material', m => m.id);
  on(THREE.RenderTarget.prototype, 'texture', r => r.texture.id);
  const filled = Object.getOwnPropertyDescriptor(THREE.Texture.prototype, 'needsUpdate')!.set!;
  Object.defineProperty(THREE.Texture.prototype, 'needsUpdate', { configurable: true, set(this: THREE.Texture, v: boolean) { filled.call(this, v); if (v && making.size) { for (const m of making) m.add(this); this.addEventListener('dispose', unfilled as never); } } });
}
/** The textures filled from now until `end()`. Two files that load at once may each get those of the other: sending them twice costs nothing. */
export function noteTextures(): { textures: Set<THREE.Texture>; end(): void } {
  const textures = new Set<THREE.Texture>();
  making.add(textures);
  return { textures, end: () => { making.delete(textures); } };
}
/** Is there a picture in it already? Of one that is still coming, three.js would only complain. */
export const filledIn = (t: THREE.Texture): boolean => { const x = t as THREE.Texture & { isVideoTexture?: boolean; isRenderTargetTexture?: boolean }, i = x.image as { complete?: boolean } | null | undefined; return !x.isVideoTexture && !x.isRenderTargetTexture && !!i && i.complete !== false; };

export type Span = readonly [from: Mark, to: Mark];
/** In which of these spans a thing was made. The numbers only go up, so sorted spans are searched by halves: once through the card, however many there are. */
function finder(spans: readonly Span[]): (x: { kind: Kind; id: number }) => Span | null {
  const all = [...spans].sort((a, b) => a[0].object - b[0].object);
  return ({ kind, id }) => { let lo = 0, hi = all.length; while (lo < hi) { const m = (lo + hi) >> 1; if (all[m]![0][kind] < id) lo = m + 1; else hi = m; } const s = all[lo - 1]; return s && id < s[1][kind] ? s : null; };
}
/** What was made in these spans of time and is on the card now. */
export function onCard(spans: readonly Span[]): Thing[] {
  if (!spans.length) return [];
  const find = finder(spans), out: Thing[] = [];
  for (const [t, x] of card) if (find(x)) out.push(t);
  return out;
}
/** Those of the spans of which something is left there. */
export function stillOnCard(spans: readonly Span[]): Span[] {
  const find = finder(spans), some = new Set<Span>();
  for (const x of card.values()) { const s = find(x); if (s) some.add(s); }
  return spans.filter(s => some.has(s));
}
/** Memory on the card, about: enough to tell a label from a photograph, and a stone from a landscape. */
const bytes = (x: Thing): number => {
  const t = x as THREE.Texture, g = x as THREE.BufferGeometry, r = x as THREE.WebGLRenderTarget;
  if (g.isBufferGeometry) return [...Object.values(g.attributes), g.index].reduce((n, a) => n + ((a as THREE.BufferAttribute | null)?.array?.byteLength ?? 0), 0);
  if (r.isRenderTarget) return r.width * r.height * 4;
  const i = t.isTexture ? t.image as { width?: number; height?: number } | null : null;
  return (i?.width ?? 0) * (i?.height ?? 0) * 4;
};
export const count = (things: readonly Thing[]) => ({ geometries: things.filter(t => (t as THREE.BufferGeometry).isBufferGeometry).length, textures: things.filter(t => (t as THREE.Texture).isTexture || (t as THREE.WebGLRenderTarget).isRenderTarget).length, bytes: things.reduce((n, t) => n + bytes(t), 0) });

/**
 * The lists in which three.js remembers the renders that are open. It empties them at the end of a render, so after a throw one
 * stays open for good, and each depth keeps its own pictures for glass: 600 MB in 4K, for every image. They are private, and
 * nothing public closes them; so we look which lists an empty render fills and empties.
 */
export function openRenders(renderer: THREE.WebGLRenderer): unknown[][] {
  const push = Array.prototype.push, seen = new Set<unknown[]>();
  Array.prototype.push = function (...x: unknown[]) { seen.add(this); return push.apply(this, x); };
  try { renderer.render(new THREE.Scene(), new THREE.PerspectiveCamera()); } finally { Array.prototype.push = push; }
  return [...seen].filter(l => l.length === 0);
}
