// WHAT THE ARITHMETIC NEEDS TO KNOW. Show saves the same shapes in its project file (shared/protocol.ts, where saved types stay);
// src/renderer/services/placedProjectors.ts fails the type check when the two no longer say the same.

/** One lens ON one body (makers publish these numbers per pair). `wide`/`tele`: [a, b] of distance = a · width + b, metres. */
export interface ProjectorLensSpec {
  id: string;
  name: string;
  wide: [number, number];
  tele: [number, number];          // the same as `wide` for a fixed lens
  shiftV: [number, number];        // share of the FULL picture height, + = picture up
  shiftH: [number, number];        // share of the FULL picture width, + = picture to the right as the projector looks
  out?: number;                    // how far it sticks out of the body, metres (drawn, not computed with)
  fNumber?: [number, number];      // at the shortest and the longest throw; absent: the maker does not print it
  focal?: [number, number];        // focal length, mm, as printed; without it the chip's size gives it
  ratioOnly?: boolean;             // no distance table behind it: the throw may be a few percent off
}

export interface ProjectorModelSpec {
  id: string;
  maker: string;
  name: string;
  chip: [number, number];          // the imaging chip's pixels, not the signal's
  chipInch?: number;               // the chip's diagonal, inches: how sharp the picture is off its focus hangs on it
  lumens?: number;
  size?: [number, number, number]; // body width, height, depth, metres
  lensAt?: [number, number];       // lens axis on the front, metres: right of the middle (as it looks), above the underside
  weightKg?: number;
  source?: string;                 // where the numbers come from
  custom?: boolean;                // typed by the operator
  lenses: ProjectorLensSpec[];
}

/** Where a projector stood, and how its lens was set, when its picture was worked out. */
export interface ProjectorAim {
  modelId: string; lensId: string;
  position: { x: number; y: number; z: number }; rotation: { x: number; y: number; z: number };
  zoom: number; shift: [number, number]; mount: 'table' | 'ceiling'; throwDist: number;
}
/** PLANNED, never a calibration: this projector shows what the model `modelId` would wear of the surface `surfaceId`, as seen from `from`. */
export interface ProjectorWrap { modelId: string; surfaceId: string; from: ProjectorAim }

export interface PlacedProjector {
  id: string;
  name: string;
  modelId: string;
  lensId: string;
  outputId?: string;               // the ProjectorOutput.surfaceId it plays, once known
  position: { x: number; y: number; z: number };   // the front of the body, on the lens axis
  rotation: { x: number; y: number; z: number };   // degrees, Euler XYZ; 0 looks along −Z
  zoom: number;                    // 0 = widest … 1 = longest throw
  shift: [number, number];         // [h, v], same units and signs as the lens limits
  mount: 'table' | 'ceiling';      // ceiling: the body hangs upside down and flips its own picture
  throwDist: number;               // metres from the front to the screen; measured on the venue when the picture hits it
  focus?: number;                  // metres from the front where the picture is sharp; absent: at throwDist
  visible: boolean;
  wrap?: ProjectorWrap;            // its picture follows a model instead of lying flat; for the simulation
}

export interface Rig { projectors: PlacedProjector[]; models: ProjectorModelSpec[] }

/** Each side as a share of the picture that fades out. */
export interface EdgeSpec { left: number; right: number; top: number; bottom: number; gamma: number }
/** The soft edge of the output that a machine plays: `surfaceId` is its `outputId`. */
export interface OutputEdge { surfaceId: string; softEdge?: Partial<EdgeSpec> | null }

type XYZ = { x: number; y: number; z: number };
/** A thing in the scene. Only kind 'plane' is seen as a screen: 16:9, 1 m high, times its scale. */
export interface SceneItem { id: string; name?: string; kind?: string; position: XYZ; rotation: XYZ; scale: number; scaleXYZ?: [number, number, number]; visible?: boolean; vpWorld?: unknown }
/** A screen that the planner makes. */
export interface RoomScreen extends Omit<SceneItem, 'vpWorld'> { name: string; kind: 'plane'; path: string; visible: boolean }
