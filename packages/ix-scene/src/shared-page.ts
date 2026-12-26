// All code of a project runs in one page, with one three.js. What one piece of it changes for all the others is put back as soon as it has run:
// the settings of three.js, the graphics contexts of the browser, and what stands in the document. Not the prototypes: who changes those is not held up (README).
import * as THREE from 'three';

// ── The settings of three.js ──
const O = THREE.Object3D, T = THREE.Texture, C = THREE.ColorManagement, M = THREE.DefaultLoadingManager, UP = O.DEFAULT_UP, up = UP.clone();
/** As they were before any code ran. */
const plain: [string, Record<string, unknown>, string, unknown][] = ([
  ['Object3D.DEFAULT_MATRIX_AUTO_UPDATE', O, 'DEFAULT_MATRIX_AUTO_UPDATE'], ['Object3D.DEFAULT_MATRIX_WORLD_AUTO_UPDATE', O, 'DEFAULT_MATRIX_WORLD_AUTO_UPDATE'],
  ['Texture.DEFAULT_IMAGE', T, 'DEFAULT_IMAGE'], ['Texture.DEFAULT_MAPPING', T, 'DEFAULT_MAPPING'], ['Texture.DEFAULT_ANISOTROPY', T, 'DEFAULT_ANISOTROPY'],
  ['ColorManagement', C, 'enabled'], ['ColorManagement', C, 'workingColorSpace'], ['Cache', THREE.Cache, 'enabled'],
  ...['onStart', 'onLoad', 'onProgress', 'onError'].map(k => ['DefaultLoadingManager', M, k]),
] as [string, Record<string, unknown>, string][]).map(([name, of, key]) => [name, of, key, of[key]]);
/** The texts and values that all materials are made from. Many, so they are not looked at in each image. */
type Old = { name: string; of: Record<string, unknown>; key: string; v: unknown; /** For a thing with parts, as a colour: it is the same one, with these. */ copy: { equals(x: unknown): boolean } | null };
let tables: Old[] | null = null;
/** Before the first code runs, and after we have made our own changes to them (ix-draw). */
export function remember(): void {
  if (tables) return;
  const list: Old[] = tables = [], add = (name: string, of: object, keys = Object.keys(of)) => { for (const key of keys) { const v = (of as Record<string, unknown>)[key] as { clone?(): never; equals?: unknown } | null; list.push({ name, of: of as Record<string, unknown>, key, v, copy: typeof v?.clone === 'function' && typeof v.equals === 'function' ? v.clone() : null }); } };
  const uniforms = (name: string, all: object) => { add(name, all); for (const u of Object.values(all) as object[]) add(name, u, ['value']); };
  add('ShaderChunk', THREE.ShaderChunk); add('Color.NAMES', THREE.Color.NAMES);
  add('ShaderLib', THREE.ShaderLib); for (const s of Object.values(THREE.ShaderLib)) { add('ShaderLib', s, ['uniforms', 'vertexShader', 'fragmentShader']); uniforms('ShaderLib', s.uniforms); }
  add('UniformsLib', THREE.UniformsLib); for (const u of Object.values(THREE.UniformsLib)) uniforms('UniformsLib', u);
}
const ASKED = 'a file';
/** Gives the names of what was another one. `all`: the tables too. */
export function putBack(all = false): string[] {
  const out = new Set<string>();
  if (all) for (const { name, of, key, v, copy } of tables ?? []) { if (of[key] !== v) { of[key] = v; out.add(name); } if (copy && !copy.equals(v)) { (v as { copy(x: unknown): void }).copy(copy); out.add(name); } }
  if (O.DEFAULT_UP !== UP || !UP.equals(up)) { O.DEFAULT_UP = UP; UP.copy(up); out.add('Object3D.DEFAULT_UP'); }
  for (const [name, of, key, v] of plain) if (of[key] !== v) { of[key] = v; if (name === 'Cache') THREE.Cache.clear(); out.add(name); }
  let same = false;
  try { same = M.resolveURL(ASKED) === ASKED; } catch { /* Its own fault: gone with it. */ }
  if (!same) { M.setURLModifier(undefined); out.add('DefaultLoadingManager'); }
  return [...out];
}
export const wasPutBack = (names: readonly string[]): string => `changes THREE.${names.join(' and THREE.')}, which belongs to all scenes: it was put back.`;

// ── Graphics contexts ──
/** Chrome gives 16 to a page, and takes the oldest one away for the next: that would be ours. So the oldest of theirs goes long before. */
const THEIRS = 6;
const ours = new WeakSet<object>(), known = new WeakSet<object>(), said = new Set<string>();
let theirs: WeakRef<WebGLRenderingContext>[] = [];
export const own = <X extends object>(x: X): X => { ours.add(x); return x; };
for (const c of [HTMLCanvasElement, OffscreenCanvas] as unknown as { prototype: { getContext(...a: unknown[]): unknown } }[]) {
  const real = c.prototype.getContext;
  c.prototype.getContext = function (this: object, ...a: unknown[]) {
    const g = real.apply(this, a) as WebGLRenderingContext | null;
    if (!g || known.has(this) || !/webgl/.test(String(a[0]))) return g;
    known.add(this);
    if (ours.has(this)) return g;
    theirs = [...theirs.filter(r => r.deref() && !r.deref()!.isContextLost()), new WeakRef(g)];
    while (theirs.length > THEIRS) { theirs.shift()!.deref()?.getExtension('WEBGL_lose_context')?.loseContext(); said.add(`opens graphics contexts of its own (new THREE.WebGLRenderer), and more than ${THEIRS} are open: the oldest were closed. Use none: the host draws what is in the group.`); }
    return g;
  };
}

// ── What stands in the page ──
// In a window of its own, a scene would close the table with it.
// It would close at once, and Electron asks nobody.
// The closed test plays in a frame (try-page), and says it too: later the same code stands in a window.
if (parent === window || location.search === '?scene') Object.defineProperty(window, 'close', { value: () => { said.add('calls window.close(), which does nothing here.'); } });
// They do nothing here, and JavaScript says nothing. Ours, and three.js for a file in memory, may use them: also when the code of an author asked for a file through `assets`: so only who calls them directly is told.
const theirsNow = (): boolean => /scene\.js/.test(new Error().stack?.split('\n')[3] ?? '');
{
  const W = window as unknown as Record<string, (...a: unknown[]) => unknown>, real = W.fetch!.bind(window);
  W.fetch = (...a) => { if (!/^(blob|data):/.test(String((a[0] as Request | null)?.url ?? a[0])) && theirsNow()) said.add("calls fetch(), and there is no network here: nothing arrives. A file of the project is read in make(): await assets.json('name.json').");  return real(...a); };
  for (const k of ['alert', 'confirm', 'prompt']) W[k] = () => { if (theirsNow()) said.add(`calls ${k}(), which shows nothing here. Give the value to an output, and see it on the node.`); return k === 'confirm' ? false : k === 'prompt' ? null : undefined; };
}
/** Elements whose children are ours alone. */
const kept = new Set<Element>();
/** How our own things look: those that show the picture. */
const looks = new Map<Element, (string | null)[]>();
let watch: MutationObserver | null = null;
const LOOKS = ['style', 'class', 'hidden', 'inert'], isPage = (e: Element) => e === document.body || e === document.documentElement;
/** From here on nothing but this may stand in it. What is added later is `own`, or it goes before anybody has seen it. */
export function only(e: Element): void {
  for (const x of e.children) ours.add(x);
  kept.add(e); look(e);
}
/** It looks right now: nobody else may change that. Say it again after each change of ours. */
export function stand(e: Element): void { const is = LOOKS.map(k => e.getAttribute(k)), was = looks.get(e); if (was?.every((v, i) => v === is[i])) return; looks.set(e, is); if (!was) look(e); }
// It comes before the next paint, also for what a timer has done.
const look = (e: Element): void => { (watch ??= new MutationObserver(clean)).observe(e, { childList: kept.has(e), ...((isPage(e) || looks.has(e)) && { attributes: true, attributeFilter: LOOKS }) }); };
export const free = (e: Element): void => { kept.delete(e); looks.delete(e); };
const clean = (): void => {
  if (!kept.size) return;
  for (const e of kept) {
    // In the head a script may stand, and what the browser loads for one: only styles reach the picture.
    for (const x of [...e.children]) if (!ours.has(x) && (e !== document.head || x.matches('style, link[rel~=stylesheet]'))) { x.remove(); said.add(`puts a <${x.localName}> on the page, where only the finished picture may stand: it was taken away. Draw with what hangs in the group.`); }
    if (isPage(e)) for (const k of LOOKS) if (e.hasAttribute(k)) { e.removeAttribute(k); said.add('changes how the page itself looks: it was put back.'); }
  }
  for (const [e, is] of looks) LOOKS.forEach((k, i) => { if (e.getAttribute(k) === is[i]) return; if (is[i] === null) e.removeAttribute(k); else e.setAttribute(k, is[i]!); said.add('changes how the picture stands on the page: it was put back.'); });
  if (document.adoptedStyleSheets.length) document.adoptedStyleSheets = [];
};
/** What code did that ran by itself, in a timer or after an await: nobody knows whose it was. */
export function strays(): string[] { const out = [...said]; said.clear(); return out; }
/** Right after code has run: then one knows whose it was. */
export function trespass(): string[] {
  clean();
  return said.size ? strays() : [];
}
