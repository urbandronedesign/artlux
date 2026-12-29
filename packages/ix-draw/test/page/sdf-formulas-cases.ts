// Settings of each formula that the two tests of the formulas share: the processor one and the one that compares with the card.
import type { V4 } from '../../src/sdf/api.ts';

export function random(seed: number): () => number { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export type Case = readonly [V4, V4];
const z: V4 = [0, 0, 0, 0];
const c = (...a: number[][]): Case[] => a.map(x => [[x[0] ?? 0, x[1] ?? 0, x[2] ?? 0, x[3] ?? 0], z]);
const H = Math.PI;
export const SHAPE_CASES: Record<string, Case[]> = {
  sphere: c([1], [0.3]),
  box: c([1, 0.6, 0.8], [1, 0.6, 0.8, 0.25], [0.5, 0.02, 0.9, 1]),
  cylinder: c([0.7, 1], [0.7, 1, 0, 0.3], [1.2, 0.05, 0, 0.2]),
  capsule: c([0.4, 0.8], [1, 0]),
  cone: c([1, 0.8, 0.3], [0.2, 0.6, 1], [0.8, 0.9, 0], [0.5, 0.5, 0.5]),
  torus: c([1, 0.3], [0.5, 0.7], [1, 0.02]),
  plane: c([0, 1, 0, 0.2], [1, 2, -1, -0.5], []),
  ellipsoid: c([1, 0.5, 0.8], [1.3, 0.15, 1], [0.7, 0.7, 0.7]),
  prism: c([1, 0.6, 3], [0.9, 1, 5], [1, 0.3, 6], [1, 0.5, 12]),
  pyramid: c([1, 0.8], [0.4, 1.3], [1.3, 0.1]),
  octahedron: c([1], [0.5]),
  link: c([0.5, 0.6, 0.2], [0, 0.8, 0.3], [0.7, 0.3, 0.05]),
  frame: c([1, 0.7, 0.9, 0.2], [0.6, 0.6, 0.6, 0.02]),
  gyroid: c([1.3, 0.9, 0.08], [1.2, 1.4, 0.15, 1], [1, 0.6, 0]),
  moebius: c([1, 0.35, 0.1, 1], [1, 0.3, 0.3, 4], [0.8, 0.5, 0.02, 3], [0.5, 2, 2, 8], [1, 0.4, 0.1, 0]),
  tetrahedron: c([1], [0.4]),
  vesica: c([1.2, 0.5], [0.8, 0.8], [1, 0.05]),
  solidAngle: c([0.6, 1.2], [2.2, 1], [H, 1], [H / 2, 0.8]),
  arc: c([1.2, 1, 0.25], [2.8, 0.8, 0.1], [H, 0.9, 0.2]),
  helix: c([1, 0.15, 0.6, 1.2], [0.8, 0.05, 1.5, 1], [0.6, 0.3, 0.3, 0.9], [1, 0.9, 4, 1.5]),
};
/** All sizes nought: no formula may give NaN. */
export const NOUGHT: Case = [z, z];
export const SPACE_CASES: Record<string, Case[]> = {
  repeat: [[[1.5, 0, 1.2, 0], z], [[1.5, 2, 1.2, 0], [4, 0, 3, 0]], [[0.7, 0.9, 0.8, 1], [2, 3, 5, 0]], [[0.6, 0, 0, 0], [1, 0, 0, 0]]],
  ring: c([6, 1.5], [5, 1], [1, 0.5], [7, 1.2, 0, 1], [3, 0, 0, 0]),
  mirror: [[[1, 0, 0, 0], z], [[1, 1, 1, 0], [0.5, 0.2, -0.3, 0]]],
  twist: c([1.2], [-0.4]),
  bend: c([0.7], [-0.3], [0]),
  stretch: c([0.8, 0, 0.3], [0.2, 0.5, 1]),
  fold: c([1, 0, 0, 0.3], [1, 1, 0, -0.4], [-0.3, 0.8, 0.5, 0.2], []),
};
export const SKIN_CASES: Record<string, Case[]> = {
  round: c([0.2], [-0.1]),
  shell: c([0.05], [0]),
  noise: c([0.2, 2, 1, 0], [0.1, 4, 4, 7], [0.3, 1.3, 2.6, -3]),
  ripples: c([0.1, 1.5, 0.4, 0], [0.05, 3, 1, 1], [0.08, 2, 0, 2]),
};
