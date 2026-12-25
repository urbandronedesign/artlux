// The shader part of ix-draw: one Maker for each node of category Shader, and the ShaderMaterial of the 3D part.
import type { Part } from '../api.ts';
import { FILTERS, STEPS } from './filters.ts';
import { simple } from './fx.ts';
import { shaderMaterial } from './material.ts';
import { shader } from './shader.ts';
import { SOURCES } from './sources.ts';

export const shaders: Part = { makers: [...[...SOURCES, ...FILTERS].map(simple), ...STEPS, shader, shaderMaterial] };
export { build, check, explain } from './code.ts';
export { SHADER_EXAMPLES } from './examples.ts';
export { LIBRARY } from './lib.ts';
