// The shader part of ix-draw: one Maker for each node of category Shader, and the ShaderMaterial of the 3D part.
import type { Part } from '../api.ts';
import { BENDS } from './bends.ts';
import { FILTERS, STEPS } from './filters.ts';
import { simple } from './fx.ts';
import { LIVING } from './living.ts';
import { LIGHTS, LOOKS } from './looks.ts';
import { shaderMaterial } from './material.ts';
import { shader } from './shader.ts';
import { SOURCES } from './sources.ts';
import { MORE_STEPS } from './steps.ts';
import { videoIn } from './video-in.ts';

export const shaders: Part = { makers: [...[...SOURCES, ...LIGHTS, ...FILTERS, ...LOOKS, ...BENDS].map(simple), ...STEPS, ...MORE_STEPS, ...LIVING, shader, shaderMaterial, videoIn] };
export { build, check, explain } from './code.ts';
export { SHADER_EXAMPLES } from './examples.ts';
export { LIBRARY } from './lib.ts';
