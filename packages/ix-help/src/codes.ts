// The codes and drawings that stand in the patches as text. Each is short enough to be read in a minute.
import { STARTERS } from '@artlux/ix-contracts';
import type { Value } from '@artlux/ix-contracts';

/** A mill whose wheel turns once in 4 seconds. Made by test/make-mill.ts. */
export const MILL = 'assets/mill.glb';
/** The one that a new ThreeJS node begins with: what one reads here, one meets again in one's own. */
export const THREE: Record<string, Value> = { Space: '3D', Pins: STARTERS['3D'].pins, Code: STARTERS['3D'].code };
export const BUMPS = `// Each uniform is an input of the node.
uniform float Height; // 60, 0 to 300
uniform vec3 Colour; // colour 0.2 0.5 0.9

float bumps(vec3 at) { return noise(at / 70.0 + time * 0.3); }

// Where each point of the surface goes. normal shows outwards.
vec3 push(vec3 at, vec3 normal) { return at + normal * Height * bumps(at); }

// What colour it has there: the high parts are bright.
void main() {
  colour = Colour * (0.3 + bumps(at));
  roughness = 0.4;
}
`;
export const RINGS = `// Each uniform is an input of the node. Behind it: its start, and its limits.
uniform float Bend; // 0.5, 0 to 1
uniform vec3 Colour; // colour 1 0.55 0.12

void main() {
  vec2 p = middle(uv); // 0, 0 is the middle now
  p.x += Bend * 0.3 * sin(p.y * 4.0 + time);
  float rings = 0.5 + 0.5 * sin(length(p) * 6.0 * TAU - time * 2.0);
  fragColour = vec4(Colour * rings, 1.0); // red, green, blue, and 1.0: nothing shines through
}
`;
/** Eight leaves in one line, around the middle. */
export const FLOWER = `M0 0 ${Array.from({ length: 8 }, (_, i) => { const p = (turn: number, r: number) => { const a = (i / 8 + turn) * 2 * Math.PI; return `${Math.round(Math.sin(a) * r)} ${Math.round(-Math.cos(a) * r)}`; }; return `C${p(-0.09, 420)} ${p(-0.03, 480)} ${p(0, 440)} C${p(0.03, 480)} ${p(0.09, 420)} 0 0`; }).join(' ')}`;
