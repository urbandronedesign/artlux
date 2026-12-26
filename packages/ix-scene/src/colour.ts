// A colour of an input works as it is: `color.set(inputs.Colour)`, `ctx.fillStyle = inputs.Colour`. It stays { r, g, b } as on the screen, 0 to 1, because code that reads these three has always worked; what is new hangs on its class.
import * as THREE from 'three';
import { PLAIN_TOO } from './file.ts';

const c255 = (v: number): number => Math.round(Math.min(1, Math.max(0, v)) * 25500) / 100;
export class Tint {
  r: number; g: number; b: number;
  /** Only when it is not whole: so the usual one has the three fields it always had. */ declare a?: number;
  constructor(r: number, g: number, b: number, a?: number) { this.r = r; this.g = g; this.b = b; if (a !== undefined && a !== 1) this.a = a; }
  /** So three.js takes it for a colour (`taught` then reads it rightly). */
  get isColor(): true { return true; }
  /** The same, seen through: 0 to 1. For a sheet; three.js has `material.opacity`. */
  alpha(a: number): Tint { if (!Number.isFinite(a)) throw new Error('alpha(…) of a colour wants a number from 0 to 1.'); return new Tint(this.r, this.g, this.b, Math.min(1, Math.max(0, a))); }
  /** What a sheet asks for. */
  toString(): string { const rgb = `${c255(this.r)} ${c255(this.g)} ${c255(this.b)}`; return this.a === undefined ? `rgb(${rgb})` : `rgb(${rgb} / ${this.a})`; }
  /** As a colour of three.js. */
  clone(): THREE.Color { return new THREE.Color().setRGB(this.r, this.g, this.b, THREE.SRGBColorSpace); }
}
PLAIN_TOO.add(Tint.prototype);
const isColour = (v: unknown): v is { r: number; g: number; b: number; a?: number } => typeof v === 'object' && v !== null && typeof (v as Tint).r === 'number' && typeof (v as Tint).g === 'number' && typeof (v as Tint).b === 'number';
/** A colour, or a list with colours in it, ready for the author. Everything else stays what it is. */
export function tinted(v: unknown, deep = 0): unknown {
  if (Array.isArray(v)) { if (deep < 4) for (let i = 0; i < v.length; i++) if (typeof v[i] === 'object') v[i] = tinted(v[i], deep + 1); return v; }
  return isColour(v) && Object.keys(v).every(k => k.length === 1 && 'rgba'.includes(k)) ? new Tint(v.r, v.g, v.b, typeof v.a === 'number' ? v.a : undefined) : v;
}

/** three.js computes in light: copied field by field, a colour of the screen would be too bright. Once for the page; every other colour goes the old way. */
let done = false;
export function taught(): void {
  if (done) return;
  done = true;
  const P = THREE.Color.prototype as unknown as Record<string, (...a: unknown[]) => unknown>, real = (v: unknown) => (v instanceof Tint ? v.clone() : v), copy = P.copy!;
  P.copy = function (this: THREE.Color, c: unknown) { return c instanceof Tint ? this.setRGB(c.r, c.g, c.b, THREE.SRGBColorSpace) : copy.call(this, c); };
  for (const k of ['lerp', 'lerpColors', 'lerpHSL', 'add', 'addColors', 'sub', 'multiply', 'equals']) { const f = P[k]!; P[k] = function (this: unknown, a: unknown, b: unknown, c: unknown) { return f.call(this, real(a), real(b), c); }; }
}
