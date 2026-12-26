// orbit(): a camera that the fingers turn. How a hand moves it is decided in one place, the node *TouchOrbit* (ix-graph, moves.ts): this plays that node, and puts a camera of three.js where it says.
import * as THREE from 'three';
import type { Ms, NodeCtx, Point, Value } from '@artlux/ix-contracts';
import { TOUCH_MOVES } from '@artlux/ix-graph';
import { lacks } from './file.ts';

const NODE = TOUCH_MOVES['artlux/touch-orbit@1']!, TURN = Math.PI * 2, HERE = 'here', SET = { Where: HERE, 'Orbit With': '1', 'Zoom With': '2', 'Pan With': '3', Reach: 500 };
/** The node counts in thousandths of a usual scene: there 1000 is far, here 5. */
const K = 1000;
export interface OrbitOptions { /** From the target to the first place. */ distance?: number; /** In turns, as everywhere: 0.25 is from the side. */ yaw?: number; pitch?: number; target?: THREE.Vector3 | readonly number[]; angle?: number; min?: number; max?: number; minPitch?: number; maxPitch?: number; /** How far the target can be moved. */ pan?: number; speed?: number; smooth?: number }
const NAMES = ['distance', 'yaw', 'pitch', 'target', 'angle', 'min', 'max', 'minPitch', 'maxPitch', 'pan', 'speed', 'smooth'];

export class Orbit extends THREE.PerspectiveCamera {
  /** What it looks at now. */
  readonly target = new THREE.Vector3();
  private readonly pins: Record<string, Value>;
  private memory: unknown;
  private readonly down = new Map<number, Point>();
  private ups: number[] = [];
  private back = false;
  /** One unit of the node, in this scene. */
  private readonly scaleOf: number;
  constructor(o: OrbitOptions, aspect: number) {
    if (typeof o !== 'object' || o === null) throw new Error('orbit() is written orbit({ distance: 5 }).');
    for (const [k, v] of Object.entries(o)) { if (!NAMES.includes(k)) throw new Error(lacks('orbit()', NAMES)(k)); if (k !== 'target' && v !== undefined && !Number.isFinite(v)) throw new Error(`"${k}" of orbit() must be a number.`); }
    const { distance = 5, yaw = 0, pitch = 0.06, angle = 45, min = distance / 4, max = distance * 3, minPitch = 0.01, maxPitch = 0.24, pan = distance * 0.4, speed = 1, smooth = 0.12 } = o, t = o.target ?? [0, 0, 0], [x = NaN, y = NaN, z = NaN] = Array.isArray(t) ? t as number[] : [(t as THREE.Vector3).x, (t as THREE.Vector3).y, (t as THREE.Vector3).z];
    if (!(distance > 0)) throw new Error('"distance" of orbit() must be more than 0.');
    if (!Number.isFinite(x + y + z)) throw new Error('"target" of orbit() is written [x, y, z].');
    super(angle, aspect, distance / 100, Math.max(max, distance) * 50);
    const k = K / distance;
    this.pins = { Yaw: yaw, Pitch: pitch, Distance: K, 'Target X': x * k, 'Target Y': y * k, 'Target Z': z * k, 'Focus X': 0, 'Focus Y': 0, 'Focus Z': 0, 'Focus Size': 0, 'Min Distance': min * k, 'Max Distance': max * k, 'Min Pitch': minPitch, 'Max Pitch': maxPitch, 'Pan Limit': pan * k, Speed: speed, Smooth: smooth, Angle: angle, Enabled: true };
    this.scaleOf = 1 / k;
    this.memory = NODE.create!({} as NodeCtx);
    this.step(0, 0);
  }
  /** Goes softly back to the first view. */
  reset(): void { this.back = true; }
  /** For the host. `at`: in units, from the middle of the picture, y down. */
  press(kind: 'down' | 'move' | 'up' | 'cancel', id: number, at: Point): void { if (kind === 'down' || kind === 'move' && this.down.has(id)) this.down.set(id, { ...at }); else if (this.down.delete(id) && kind === 'up') this.ups.push(id); }
  /** For the host, once in each image, before the code. */
  step(t: Ms, dt: Ms): void {
    const ctx = { t, dt, since: 0, set: SET, touches: [], screens: [...this.down].map(([id, p]) => ({ id, output: HERE, x: p.x, y: p.y })), ups: this.ups, taken: [], resumed: false, pucks: [], events: this.back ? [{ pin: 'Reset' }] : [] } as unknown as NodeCtx;
    const r = NODE.update(ctx, this.pins as never, this.memory as never), o = r.out as Record<string, number>;
    this.memory = r.memory; this.ups = []; this.back = false;
    const y = -o.Yaw! * TURN, p = Math.min(0.2499, Math.max(-0.2499, o.Pitch!)) * TURN, away = o.Distance! * this.scaleOf;
    this.target.set(o['Target X']!, o['Target Y']!, o['Target Z']!).multiplyScalar(this.scaleOf);
    this.position.set(Math.sin(y) * Math.cos(p), Math.sin(p), Math.cos(y) * Math.cos(p)).multiplyScalar(away).add(this.target);
    this.lookAt(this.target); this.updateMatrixWorld();
  }
}
