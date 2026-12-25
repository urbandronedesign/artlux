/// <reference path="./md.d.ts" />
// How code for our nodes is written, for a language model. The files are the one place where it stands; the build takes their text in.
import three from '../skill/threejs-node/SKILL.md?raw';
import shader from '../skill/shader-node/SKILL.md?raw';
import nodes from '../skill/node-scenes/SKILL.md?raw';

export const SKILLS = { three, shader, material: shader } as const;
/** How a scene is built from nodes, for the canvas. */
export const NODE_SCENES = nodes;
