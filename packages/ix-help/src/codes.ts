// The codes and drawings that stand in the patches as text. Each is short enough to be read in a minute.
import { STARTERS } from '@artlux/ix-contracts';
import type { Value } from '@artlux/ix-contracts';

/** A mill whose wheel turns once in 4 seconds. Made by scripts/make-mill.ts. */
export const MILL = 'assets/mill.glb';
/** The one that a new ThreeJS node begins with: what one reads here, one meets again in one's own. Here it also says what each part is for; a test holds the rest of it to the starter. */
export const THREE: Record<string, Value> = { Space: '3D', Pins: STARTERS['3D'].pins, Code: `// 3D: y goes up. The camera is yours.
// make runs once, when the code is opened. Files are loaded here.
export default function make({ THREE, stage }) {
  return {
    // layer runs once for each place where the node plays. Make all things here.
    layer() {
      const group = new THREE.Group();
      const box = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial());
      const sun = new THREE.DirectionalLight(0xffffff, 3);
      sun.position.set(2, 4, 3);
      group.add(box, sun, new THREE.HemisphereLight(0xffffff, 0x334455, 1));

      const camera = new THREE.PerspectiveCamera(45, stage.width / stage.height, 0.1, 100);
      camera.position.set(0, 1, 5);
      camera.lookAt(0, 0, 0);

      return {
        group, // what one sees
        camera, // from where one sees it
        // update runs for each image, 60 times a second. Say where all is NOW.
        update({ t, since, inputs, out }) {
          const seconds = (t - since) / 1000; // since the node began
          box.rotation.set(seconds * 0.4, seconds * 0.7, 0);
          box.position.y = Math.sin(seconds) * 0.8;
          box.scale.setScalar(inputs.Size); // Size comes in from a wire
          box.material.color.set(inputs.Colour);
          out('Height', box.position.y); // Height goes out to other nodes
        },
      };
    },
  };
}
` };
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
export const LAND = `// Each uniform is an input of the node. Behind it: its start, and its limits.
uniform float Height; // 350, 0 to 1000
uniform float Way; // 0, 0 to 100000

// How high the land is there. The place goes by with Way: that is the flight.
float high(vec3 at) { return clouds(vec3(at.x / 500.0, at.z / 500.0 - Way * 0.3, 0.0)); }

vec3 push(vec3 at, vec3 normal) { return at + normal * Height * high(at); }

void main() {
  float h = high(at);
  colour = mix(vec3(0.06, 0.2, 0.25), vec3(0.45, 0.6, 0.35), smoothstep(0.3, 0.55, h));
  colour = mix(colour, vec3(1.0), smoothstep(0.55, 0.7, h));
  roughness = 0.9;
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
/** A paper plane from its side: one sees at once when it lies on its back. */
/** A duck from the side, its beak to the right, standing on 0. */
export const DUCK = 'M-26 0 L-36 -26 C-114 -26 -151 -73 -166 -135 C-120 -114 -62 -120 -21 -120 C-5 -146 -10 -166 -5 -192 C10 -250 99 -250 109 -187 L161 -166 L109 -151 C104 -120 120 -104 109 -73 C94 -36 52 -26 21 -26 L31 0 Z';
export const PLANE = 'M80 0 L-70 -46 L-48 -4 L-70 14 L-30 8 L-22 44 L0 12 Z';
export const FLOWER = `M0 0 ${Array.from({ length: 8 }, (_, i) => { const p = (turn: number, r: number) => { const a = (i / 8 + turn) * 2 * Math.PI; return `${Math.round(Math.sin(a) * r)} ${Math.round(-Math.cos(a) * r)}`; }; return `C${p(-0.09, 420)} ${p(-0.03, 480)} ${p(0, 440)} C${p(0.03, 480)} ${p(0.09, 420)} 0 0`; }).join(' ')}`;
/** For *People in a Shader*: its picture comes from soft dots at the people. */
export const PEOPLE_RINGS = `// Each uniform is an input of the node. Behind it: its start, and its limits.
uniform sampler2D People;
uniform float Rings; // 8, 1 to 40
uniform vec3 Colour; // colour 1 0.65 0.3

void main() {
  float near = texture(People, uv).r; // 1 where somebody stands, 0 far away
  float ring = 0.5 + 0.5 * sin(near * Rings * TAU - time * 4.0);
  fragColour = vec4(Colour * ring * smoothstep(0.0, 0.25, near), 1.0);
}
`;
