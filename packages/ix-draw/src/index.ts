// Draws the nodes of the shelves 3D, 2D and Shader (plans/artlux-interactive/draw.md). README.md says how it is used.
import type { Drawer, DrawerIn } from './api.ts';
import { makeDrawer } from './core/drawer.ts';
import { shaders } from './shaders/index.ts';
import { threeD } from './three-d/index.ts';
import { twoD } from './two-d/index.ts';

export * from './api.ts';
export { count, cut, num, slice } from './core/copies.ts';
// For the pictures of a *ThreeJS*, which are drawn beside ours: the same letters, the same glow.
export { direct, letters } from './core/files.ts';
export { Finish } from './three-d/finish.ts';
export { noCard } from './core/drawer.ts';
export { PLAIN } from './three-d/around.ts';
export const createDrawer = (o: DrawerIn): Drawer => makeDrawer(o, [threeD(), twoD, shaders]);
