// DOOR 1 to ArtLux Show: its pure mathematics, imported, never copied, so that both apps put a picture on the same place. What Show changes, changes here too.
// JavaScript with a .d.ts beside it, because Show's files do not pass our stricter type settings. Only the show*.js of this package may do this (scripts/ix-check.cjs).
export { squareToQuad, applyH } from '../../../src/renderer/projector/homography';
export { makeBezierWarp, evalBezier, tessellateBezier, BEZIER_CORNERS } from '../../../src/renderer/projector/warp';
export { defaultCornerPin, defaultSoftEdge } from '../../../shared/protocol';
