// The signatures of show.js. test/show.test.ts holds the values to them.
import type { Mapping } from '@artlux/ix-contracts';
type Spot = [number, number];
type Pin = Mapping['cornerPin'];
interface Net { points: Spot[] }
export function squareToQuad(pin: Pin): number[];
export function applyH(m: number[], u: number, v: number): Spot;
export function makeBezierWarp(pin: Pin): Net;
export function evalBezier(w: Net, u: number, v: number): Spot;
export function tessellateBezier(w: Net, n: number): { cols: number; rows: number; points: Spot[] };
/** Top left, top right, bottom right, bottom left, among the 16 points. */
export const BEZIER_CORNERS: number[];
export function defaultCornerPin(): Pin;
export function defaultSoftEdge(): NonNullable<Mapping['softEdge']>;
