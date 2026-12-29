// Trees of shapes for the tests of the SDF: one that is nice to look at, many that are made by chance.
import type { Bend, Branch, Join, Leaf, Tree, V4 } from '../../src/sdf/api.ts';
import { random } from './sdf-formulas-cases.ts';

type P = readonly [number, number, number];
/** Turned around x, then y, then z, in degrees. */
export function place(at: P, size = 1, turn: P = [0, 0, 0]): number[] {
  const [a, b, c] = turn.map(v => v * Math.PI / 180) as [number, number, number], ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), cc = Math.cos(c), sc = Math.sin(c), s = size;
  return [cc * cb * s, sc * cb * s, -sb * s, 0, (cc * sb * sa - sc * ca) * s, (sc * sb * sa + cc * ca) * s, cb * sa * s, 0, (cc * sb * ca + sc * sa) * s, (sc * sb * ca - cc * sa) * s, cb * ca * s, 0, at[0], at[1], at[2], 1];
}
const light = (hex: string): P => [1, 3, 5].map(i => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }) as unknown as P;
interface More { size?: number; turn?: P; colour?: string; soft?: number; join?: Join; space?: Bend[]; skin?: Bend[]; b?: V4; id?: number }
export const leaf = (shape: string, a: V4, at: P, o: More = {}): Leaf => ({ is: 'leaf', shape, a, ...(o.b && { b: o.b }), m: place(at, o.size, o.turn), ...(o.space && { space: o.space }), ...(o.skin && { skin: o.skin }), join: o.join ?? 'melt', soft: o.soft ?? 0, colour: light(o.colour ?? '#d8d4cc'), id: o.id ?? 0 });
export const group = (kids: Tree[], o: Omit<More, 'colour' | 'b' | 'id' | 'turn' | 'size'> & { m?: number[] } = {}): Branch => ({ is: 'branch', kids, ...(o.m && { m: o.m }), ...(o.space && { space: o.space }), ...(o.skin && { skin: o.skin }), join: o.join ?? 'melt', soft: o.soft ?? 0 });

/** Ten shapes that melt, one that is cut open, one that is twisted: a stone garden for the water. */
export function garden(t = 0): Tree {
  const s = Math.sin(t), c = Math.cos(t * 0.8);
  return group([
    leaf('ellipsoid', [210, 62, 150, 0], [0, -46, 0], { colour: '#d9c7a4' }),
    leaf('capsule', [40, 74, 0, 0], [-92, 60, -20], { turn: [6, 0, 9], colour: '#c96a4a', soft: 70 }),
    leaf('sphere', [66, 0, 0, 0], [-112 + 10 * s, 186 + 8 * c, -26], { colour: '#e08a5c', soft: 60 }),
    leaf('sphere', [30, 0, 0, 0], [-44 + 14 * c, 244 + 6 * s, 4], { colour: '#f0b46c', soft: 46 }),
    leaf('torus', [66, 19, 0, 0], [40, 92, -10], { turn: [74, 24, 0], colour: '#efe4cc', soft: 44 }),
    leaf('capsule', [17, 60, 0, 0], [-28, 118, -18], { turn: [0, 0, 62], colour: '#d9825c', soft: 40 }),
    group([leaf('sphere', [70, 0, 0, 0], [150, 34, 66], { colour: '#2f7f86' }), leaf('sphere', [58, 0, 0, 0], [138, 80, 122], { join: 'cut', soft: 9, colour: '#f3c74f' })], { soft: 34 }),
    leaf('box', [22, 84, 22, 7], [186, 92, -70], { space: [{ op: 'twist', a: [0.016 + 0.002 * s, 0, 0, 0] }], colour: '#3f9a94', soft: 40 }),
    leaf('sphere', [27, 0, 0, 0], [-6, 22, 128], { colour: '#e9ddc2', soft: 26 }),
    leaf('sphere', [18, 0, 0, 0], [-150, 14, 96 + 8 * s], { colour: '#c96a4a', soft: 26 }),
  ]);
}
/** `n` shapes that all melt, in the same room: for the clock. */
export function many(n: number, t = 0): Tree {
  const r = random(7), s = 130 / Math.cbrt(n / 8), kids: Tree[] = [], hues = ['#c96a4a', '#efe4cc', '#2f7f86', '#f0b46c', '#8a9a5b'];
  for (let i = 0; i < n; i++) { const at: P = [(r() * 2 - 1) * 200 + 6 * Math.sin(t + i), (r() * 2 - 1) * 150 + 90, (r() * 2 - 1) * 200 + 6 * Math.cos(t + i)], turn: P = [r() * 360, r() * 360, r() * 360], q = () => s * (0.35 + 0.4 * r()), k = i % 4; kids.push(leaf(['sphere', 'box', 'capsule', 'torus'][k]!, k === 0 ? [q(), 0, 0, 0] : k === 1 ? [q(), q(), q(), s * 0.08] : k === 2 ? [q() * 0.6, q(), 0, 0] : [q(), q() * 0.4, 0, 0], at, { turn, soft: s * 0.4, colour: hues[i % 5]!, id: i })); }
  return group(kids);
}
/** Anything that a patch could make, some units large. `deep`: groups in groups. */
export function chance(seed: number, most: number): Tree {
  const r = random(seed), of = <T>(l: readonly T[]): T => l[Math.floor(r() * l.length)]!, x = (lo: number, hi: number) => lo + (hi - lo) * r(); let left = most;
  const at = (s: number): P => [x(-s, s), x(-s, s), x(-s, s)], turn = (): P => [x(0, 360), x(0, 360), x(0, 360)];
  const bend = (): Bend[] | undefined => r() < 0.8 ? undefined : [of<Bend>([{ op: 'mirror', a: [1, 0, 0, 0], b: [0.4, 0, 0, 0] }, { op: 'twist', a: [x(-0.6, 0.6), 0, 0, 0] }, { op: 'repeat', a: [1.1, 0, 0, 0], b: [3, 0, 0, 0] }, { op: 'ring', a: [5, 0.8, 0, 0] }, { op: 'bend', a: [x(-0.3, 0.3), 0, 0, 0] }, { op: 'stretch', a: [0.3, 0, 0.1, 0] }])];
  const skin = (): Bend[] | undefined => r() < 0.8 ? undefined : [of<Bend>([{ op: 'round', a: [0.05, 0, 0, 0] }, { op: 'shell', a: [0.04, 0, 0, 0] }, { op: 'noise', a: [0.04, 3, 2, 5] }, { op: 'ripples', a: [0.02, 2, 0, 1] }])];
  const join = (first: boolean): Join => first ? 'melt' : of(['melt', 'melt', 'melt', 'cut', 'intersect'] as const), soft = (): number => r() < 0.25 ? 0 : x(0.05, 0.5);
  const one = (first: boolean): Leaf => { const n = of(['sphere', 'box', 'cylinder', 'capsule', 'cone', 'torus', 'ellipsoid', 'octahedron', 'link', 'prism', 'pyramid', 'vesica'] as const), j = join(first), big = j === 'intersect' ? 3 : 1, s = bend(), k = skin(); left--; return { ...leaf(n, [x(0.2, 0.6) * big, x(0.2, 0.6) * big, n === 'prism' ? 5 : x(0.1, 0.4) * big, x(0, 0.1)], at(j === 'intersect' ? 0.5 : 1.6), { size: x(0.6, 1.4), turn: turn(), join: j, soft: soft() }), ...(s && { space: s }), ...(k && { skin: k }), colour: [r(), r(), r()], id: left }; };
  const all = (deep: number, first: boolean): Branch => { const n = 2 + Math.floor(r() * 5), kids: Tree[] = []; for (let i = 0; i < n && left > 0; i++) kids.push(deep < 4 && r() < 0.4 ? all(deep + 1, !kids.length) : one(!kids.length)); const s = bend(), k = skin(); return { is: 'branch', kids, ...(r() < 0.5 && { m: place(at(0.6), x(0.7, 1.3), turn()) }), ...(s && { space: s }), ...(k && { skin: k }), join: join(first), soft: soft() }; };
  const kids: Tree[] = []; while (left > 0) kids.push(r() < 0.5 ? all(1, !kids.length) : one(!kids.length)); return group(kids);
}
