// The door to ArtLux Show: its frame for the lamps, and its mathematics of the projector. Imported, never copied, so that a picture lies where Show and the native engine put it.
// JavaScript with a .d.ts beside it, because Show's files do not pass our stricter type settings. Only this file may do it (scripts/ix-check.cjs).
export { encodeFrame, decodeFrame } from '../../../shared/frameCodec';
export { cornerQs, toClip } from '../../../src/renderer/projector/homography';
export { tessellateBezier } from '../../../src/renderer/projector/warp';
export { SOFT_EDGE_GLSL } from '../../../src/renderer/projector/blendGlsl';
