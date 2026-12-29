// What the parts of the SDF say to each other. The plan: plans/artlux-interactive/sdf.md. A shape is data: a list of numbers that one shader reads, so no value and no patch makes a new shader.
// Lengths are those of the scene, y is up. A distance is less than 0 inside.

export type V4 = readonly [number, number, number, number];

/** One formula, written twice: for the card and for the processor (touch, and the test of the shader). `a` and `b` are its settings. Both must say the same. */
export interface ShapeFormula {
  name: string; /** Never changed and never used again: it stands in the list. */ kind: number;
  /** The body of `float f(vec3 p, vec4 a, vec4 b)`. No loop without a fixed end. */ glsl: string;
  ts(x: number, y: number, z: number, a: V4, b: V4): number;
  /** The distance is never more than the true one times this: 1 for all that are exact or say too little. */ lies(a: V4, b: V4): number;
  /** Half the sides of a box around the origin that holds it. Infinite is allowed (Plane). */ box(a: V4, b: V4): readonly [number, number, number];
}
/** It changes where a shape is asked, before its formula: repeat, mirror, twist… */
export interface SpaceFormula {
  name: string; kind: number;
  /** The body of `vec3 f(vec3 p, vec4 a, vec4 b)`. */ glsl: string;
  ts(x: number, y: number, z: number, a: V4, b: V4): readonly [number, number, number];
  /** `ts` without a new list: the answer is written into `o`. */ into(o: [number, number, number], x: number, y: number, z: number, a: V4, b: V4): void;
  /** How much it stretches the distance at most, for places up to `reach` from its middle. */ lies(a: V4, b: V4, reach: number): number;
  /** How much farther from the middle the place asked can be than the place given: for the `reach` of what follows. */ farther(a: V4, b: V4): number;
  /** The box of what comes out, from the half sides of what goes in. */ box(half: readonly [number, number, number], a: V4, b: V4): readonly [number, number, number];
}
/** On the finished distance: round, shell, displace. `p` is the place in the space of the shape. */
export interface SkinFormula {
  name: string; kind: number;
  /** The body of `float f(float d, vec3 p, vec4 a, vec4 b)`. */ glsl: string;
  ts(d: number, x: number, y: number, z: number, a: V4, b: V4): number;
  lies(a: V4, b: V4): number; /** By how much the shape grows at most. */ grows(a: V4, b: V4): number;
}

/** How a shape meets all that stands before it in its group. */
export const JOIN = { melt: 0, cut: 1, intersect: 2 } as const;
export type Join = keyof typeof JOIN;
export interface Bend { op: string; a: V4; b?: V4 }
/** A shape of the tree. `m`: 16 numbers, column by column, from its own space to that around it; its size must be even in all directions. */
export interface Leaf { is: 'leaf'; shape: string; a: V4; b?: V4; m: ArrayLike<number>; /** From the outside in. */ space?: Bend[]; skin?: Bend[]; join: Join; /** How far the two melt; 0 is a hard edge. */ soft: number; /** As light, 0 to 1. */ colour: readonly [number, number, number]; /** What a finger is told. */ id: number }
export interface Branch { is: 'branch'; kids: Tree[]; m?: ArrayLike<number>; space?: Bend[]; skin?: Bend[]; join: Join; soft: number; /** How many shapes are in it, once somebody has counted. */ shapes?: number }
export type Tree = Leaf | Branch;

/** At most so many shapes in one thing, and so many groups inside groups. */
export const MOST_SHAPES = 256, DEEPEST_GROUP = 4;
