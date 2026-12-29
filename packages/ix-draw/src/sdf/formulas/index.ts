// All formulas of the SDF, and their GLSL in one text. A `kind` number is written into lists: it is never changed and never used again.
// Kind 0 is nothing: the dispatchers give the place or distance back as it was (for a shape: very far).
import type { ShapeFormula, SkinFormula } from '../api.ts';
import { COMMON_GLSL } from './common.ts';
import { SHAPE_LIST } from './shapes.ts';
import { SPACE_GLSL, SPACE_LIST, type Space } from './space.ts';
import { SKIN_GLSL, SKIN_LIST } from './skin.ts';
import { JOIN_GLSL } from './join.ts';

export const SHAPES: readonly ShapeFormula[] = SHAPE_LIST;
export const SPACES: readonly Space[] = SPACE_LIST;
export const SKINS: readonly SkinFormula[] = SKIN_LIST;
export { JOIN_GLSL, joinDistance, last, smin } from './join.ts';
export { layeredNoise, valueNoise } from './skin.ts';
export type { Out, Space } from './space.ts';

const named = <F extends { name: string }>(list: readonly F[], what: string): ((name: string) => F) => {
  const map = new Map(list.map(f => [f.name, f]));
  return name => { const f = map.get(name); if (!f) throw new Error(`There is no ${what} "${name}".`); return f; };
};
export const shapeNamed = named(SHAPES, 'shape'), spaceNamed = named(SPACES, 'space'), skinNamed = named(SKINS, 'skin');

/** The seven that most things are made of. A thing of nothing else has a shader of its own, which is twice as quick (thing.ts). */
export const COMMON: readonly ShapeFormula[] = ['sphere', 'box', 'cylinder', 'capsule', 'cone', 'torus', 'plane'].map(n => shapeNamed(n));
/** GLSL ES 3.00: every formula as a function, with `sdfShape`, `sdfSpace`, `sdfSkin` and `sdfJoin`. Put it after the precision lines. `common`: only those seven, without bends and skins. */
export function sdfGlsl(common = false): string {
  const all = (list: readonly { name: string; kind: number; glsl: string }[], type: string, head: string, params: string, pass: string, fallback: string, dispatch: string): string =>
    list.map(f => `${type} ${head}_${f.name}(${params}) {\n  ${f.glsl}\n}\n`).join('')
    + `${type} ${head}(int kind, ${params}) {\n  switch (kind) {\n${list.map(f => `    case ${f.kind}: return ${head}_${f.name}(${pass});\n`).join('')}  }\n  return ${fallback};\n}\n${dispatch}`;
  if (common) return `precision highp int;\n${COMMON_GLSL}${JOIN_GLSL}${all(COMMON, 'float', 'sdfShape', 'vec3 p, vec4 a, vec4 b', 'p, a, b', '1e9', '')}`;
  return `precision highp int;\n${COMMON_GLSL}${SPACE_GLSL}${SKIN_GLSL}${JOIN_GLSL}`
    + all(SHAPES, 'float', 'sdfShape', 'vec3 p, vec4 a, vec4 b', 'p, a, b', '1e9', '')
    + all(SPACES, 'vec3', 'sdfSpace', 'vec3 p, vec4 a, vec4 b', 'p, a, b', 'p', '')
    + all(SKINS, 'float', 'sdfSkin', 'float d, vec3 p, vec4 a, vec4 b', 'd, p, a, b', 'd', '');
}
