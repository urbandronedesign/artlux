// What `make` is given beside THREE: things that every second node had to write anew. Most of them are addons of three.js under a plain name; those are only fetched when the code names them.
import * as THREE from 'three';
import { letters } from '@artlux/ix-draw';
import type { Font } from 'three/addons/loaders/FontLoader.js';
import { cells, clouds, noise } from './noise.ts';
import { Orbit } from './orbit.ts';
import type { OrbitOptions } from './orbit.ts';

export interface TextOptions { /** How high a capital letter is. */ size?: number; depth?: number; /** How round its edges are. */ round?: number; font?: Font }
export interface Helpers {
  noise: typeof noise; clouds: typeof clouds; cells: typeof cells;
  /** A camera for layer(): the fingers turn it. */ orbit(o?: OrbitOptions): Orbit;
  roundedBox(width?: number, height?: number, depth?: number, radius?: number): THREE.BufferGeometry;
  mergeShapes(all: readonly (THREE.BufferGeometry | THREE.Mesh)[]): THREE.BufferGeometry;
  textShape(text: string, o?: TextOptions): THREE.BufferGeometry;
}
export const HELPERS = ['noise', 'clouds', 'cells', 'orbit', 'roundedBox', 'mergeShapes', 'textShape'] as const;
const numbers = (what: string, ...l: unknown[]): void => { if (!l.every(v => Number.isFinite(v))) throw new Error(`${what} wants numbers.`); };

/** `code`: of what is not named in it nothing is loaded. `say`: what the author should know, and nothing stops for it. */
export async function helpersFor(code: string, aspect: number, say: (text: string) => void): Promise<Helpers> {
  const want = <T>(name: string, get: () => Promise<T>): Promise<T | null> => (new RegExp(`\\b${name}\\b`).test(code) ? get() : Promise.resolve(null));
  const [box, utils, text] = await Promise.all([want('roundedBox', () => import('three/addons/geometries/RoundedBoxGeometry.js')), want('mergeShapes', () => import('three/addons/utils/BufferGeometryUtils.js')), want('textShape', async () => ({ ...await import('three/addons/geometries/TextGeometry.js'), ours: await letters() }))]);
  // It can only be reached without its name.
  const there = <T>(x: T | null, name: string): T => { if (!x) throw new Error(`Write ${name}(…) with its whole name: only then it is loaded.`); return x; };
  return {
    noise, clouds, cells,
    orbit: (o = {}) => new Orbit(o, aspect),
    roundedBox(width = 1, height = 1, depth = 1, radius = 0.1) { numbers('roundedBox(width, height, depth, radius)', width, height, depth, radius); return new (there(box, 'roundedBox').RoundedBoxGeometry)(width, height, depth, 3, radius); },
    mergeShapes(all) {
      if (!Array.isArray(all) || !all.length) throw new Error('mergeShapes([…]) wants a list with at least one shape or mesh.');
      const { mergeGeometries } = there(utils, 'mergeShapes'), made: THREE.BufferGeometry[] = [];
      let l = (all as (THREE.BufferGeometry | THREE.Mesh)[]).map((x, i) => {
        const mesh = x as THREE.Mesh, shape = x as THREE.BufferGeometry;
        if (mesh?.isMesh) { mesh.updateMatrix(); const g = mesh.geometry.clone().applyMatrix4(mesh.matrix); made.push(g); return g; }
        if (!shape?.isBufferGeometry) throw new Error(`Number ${i + 1} in mergeShapes([…]) is no shape and no mesh.`);
        return shape;
      });
      // They may come from anywhere: one counts its corners, the next one does not, and only one has a colour.
      if (l.some(g => g.index) && !l.every(g => g.index)) l = l.map(g => { if (!g.index) return g; const n = g.toNonIndexed(); made.push(n); return n; });
      const names = Object.keys(l[0]!.attributes).filter(k => l.every(g => g.attributes[k]?.itemSize === l[0]!.attributes[k]!.itemSize && g.attributes[k]!.array.constructor === l[0]!.attributes[k]!.array.constructor));
      l = l.map(g => { const n = new THREE.BufferGeometry(); if (g.index) n.setIndex(g.index); for (const k of names) n.setAttribute(k, g.attributes[k]!); return n; });
      const out = mergeGeometries(l);
      for (const g of made) g.dispose();
      if (!out) throw new Error('These shapes could not be merged.');
      return out;
    },
    textShape(words, { size = 1, depth = size * 0.2, round = 0, font } = {}) {
      numbers('textShape(text, { size, depth, round })', size, depth, round);
      const t = there(text, 'textShape'), f = font ?? t.ours, s = String(words), lines = s.split('\n').length, known = (f as Partial<Font>).data?.glyphs;
      if (!known) throw new Error("The font of textShape() comes from a file. Write in make(): const font = await assets.font('name.ttf').");
      // three.js only tells the console, and puts a "?" there.
      const no = [...new Set([...s])].filter(c => c !== '\n' && !Object.hasOwn(known, c)); if (no.length) say(`The font has no letter ${no.slice(0, 5).map(c => `"${c}"`).join(', ')}: something else stands there.`);
      if (!s.trim()) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([], 3)); return g; }
      const g = new t.TextGeometry([...s].map(c => (c === '\n' || Object.hasOwn(known, c) ? c : Object.hasOwn(known, '?') ? '?' : ' ')).join(''), { font: f, size, depth, curveSegments: 6, bevelEnabled: round > 0, bevelThickness: round, bevelSize: round, bevelSegments: 3 });
      g.computeBoundingBox(); const b = g.boundingBox!;
      // Its middle is at 0. In height that of a capital letter: a "g" more, and the word stays where it was.
      if (!b.isEmpty()) g.translate(-(b.min.x + b.max.x) / 2, lines > 1 ? -(b.min.y + b.max.y) / 2 : -size / 2, -depth / 2);
      return g;
    },
  };
}
