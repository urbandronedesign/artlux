// Where to begin. The first three are those of a new node (contracts); the others show one thing each. All of them: the same picture for the same time and the same seed.
import { STARTERS } from '@artlux/ix-contracts';
import type { Space } from '@artlux/ix-contracts';

export interface Starter { name: string; about: string; space: Space; code: string; pins: string }
export const STARTS: Starter[] = [
  { name: '3D', about: 'A box, a lamp, a camera', space: '3D', ...STARTERS['3D'] },
  { name: '2D', about: 'Draw on a sheet of paper', space: '2D', ...STARTERS['2D'] },
  { name: 'Table', about: 'A ball that can be tapped', space: 'Table', ...STARTERS.Table },
  { name: 'Shader', about: 'Every pixel by itself', space: '2D',
    pins: '{"inputs":[{"name":"Colour","kind":"colour","value":{"r":0.1,"g":0.75,"b":0.8}},{"name":"Zoom","kind":"number","value":4,"min":1,"max":20}],"outputs":[{"name":"Light","kind":"number","value":0}],"events":[]}',
    code: `// Shader: the graphics card asks for the colour of each pixel, all at once.
const picture = \`
  uniform float time, zoom, wide;
  uniform vec3 colour;
  varying vec2 at;                 // 0, 0 is the bottom left corner, 1, 1 the top right one

  void main() {
    vec2 p = (at - 0.5) * vec2(wide, 1.0) * zoom;
    for (int i = 1; i < 5; i++) p += sin(p.yx * float(i) + time * 0.3) / float(i);
    float light = 0.5 + 0.5 * sin(p.x + p.y);
    gl_FragColor = vec4(colour * light, 1.0);
    #include <colorspace_fragment>
  }\`;

export default function make({ THREE, stage }) {
  return {
    layer() {
      // What JavaScript gives to the shader.
      const uniforms = { time: { value: 0 }, zoom: { value: 1 }, wide: { value: stage.width / stage.height }, colour: { value: new THREE.Color() } };
      const sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
        uniforms,
        vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
        fragmentShader: picture,
      }));
      sheet.frustumCulled = false; // it always fills the picture

      return {
        group: sheet,
        update({ t, since, inputs, out }) {
          // After ten minutes it begins again, where nobody sees it: a large number is not exact in a shader.
          const seconds = ((t - since) / 1000) % (Math.PI * 200);
          uniforms.time.value = seconds;
          uniforms.zoom.value = inputs.Zoom;
          uniforms.colour.value.setRGB(inputs.Colour.r, inputs.Colour.g, inputs.Colour.b, THREE.SRGBColorSpace);
          out('Light', 0.5 + 0.5 * Math.sin(seconds * 0.3));
        },
      };
    },
  };
}
` },
  { name: 'Particles', about: 'Thousands of small things', space: '3D',
    pins: '{"inputs":[{"name":"Colour","kind":"colour","value":{"r":1,"g":0.75,"b":0.4}},{"name":"Count","kind":"number","value":3000,"min":1,"max":5000},{"name":"Spread","kind":"number","value":1,"min":0.2,"max":3}],"outputs":[{"name":"Turn","kind":"number","value":0,"min":0,"max":1}],"events":[]}',
    code: `// Particles: one shape, drawn thousands of times in one go.
const MOST = 5000;

export default function make({ THREE, stage }) {
  return {
    // random gives the same numbers again after a restart. Math.random() would not.
    layer({ random }) {
      const dots = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.02, 0), new THREE.MeshBasicMaterial(), MOST);
      dots.frustumCulled = false;
      // Each one has its own place and speed, chosen once.
      const each = Array.from({ length: MOST }, () => ({ angle: random() * Math.PI * 2, far: 0.4 + random() * 1.8, high: random() * 2 - 1, speed: 0.1 + random() * 0.5, size: 0.4 + random() }));

      const camera = new THREE.PerspectiveCamera(45, stage.width / stage.height, 0.1, 100);
      camera.position.set(0, 1.6, 5);
      camera.lookAt(0, 0, 0);

      const place = new THREE.Matrix4();
      return {
        group: dots,
        camera,
        update({ t, since, inputs, out }) {
          const seconds = (t - since) / 1000;
          dots.count = Math.min(MOST, Math.round(inputs.Count));
          for (let i = 0; i < dots.count; i++) {
            const p = each[i], angle = p.angle + seconds * p.speed, far = p.far * inputs.Spread;
            place.makeScale(p.size, p.size, p.size);
            place.setPosition(Math.cos(angle) * far, p.high * 0.5 + Math.sin(seconds + p.angle * 3) * 0.25, Math.sin(angle) * far);
            dots.setMatrixAt(i, place);
          }
          dots.instanceMatrix.needsUpdate = true;
          dots.material.color.setRGB(inputs.Colour.r, inputs.Colour.g, inputs.Colour.b, THREE.SRGBColorSpace);
          out('Turn', (seconds / 20) % 1);
        },
      };
    },
  };
}
` },
  { name: 'Picture in', about: 'A film or an image on a shape', space: '3D',
    pins: '{"inputs":[{"name":"Film","kind":"picture"},{"name":"Swing","kind":"number","value":0.5,"min":0,"max":1.5}],"outputs":[{"name":"Angle","kind":"number","value":0}],"events":[]}',
    code: `// Picture in: wire a film, an image or a live feed into Film.
export default function make({ THREE, stage }) {
  return {
    layer() {
      // A piece of a tube, seen from inside: a bent screen.
      const shape = new THREE.CylinderGeometry(3, 3, 2, 64, 1, true, Math.PI - 0.6, 1.2);
      shape.translate(0, 0, 3);
      shape.scale(-1, 1, 1); // so that the picture is not mirrored
      const screen = new THREE.Mesh(shape, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));

      const camera = new THREE.PerspectiveCamera(45, stage.width / stage.height, 0.1, 100);
      camera.position.set(0, 0, 4);

      return {
        group: screen,
        camera,
        update({ t, since, inputs, out }) {
          const seconds = (t - since) / 1000, material = screen.material;
          // Without a wire there is no picture: then it is plain grey.
          if (material.map !== inputs.Film) { material.map = inputs.Film; material.needsUpdate = true; }
          material.color.set(inputs.Film ? 0xffffff : 0x555555);
          screen.rotation.y = Math.sin(seconds * 0.6) * inputs.Swing;
          out('Angle', THREE.MathUtils.radToDeg(screen.rotation.y));
        },
      };
    },
  };
}
` },
  { name: 'Lines', about: 'Waves behind each other', space: '2D',
    pins: '{"inputs":[{"name":"Colour","kind":"colour","value":{"r":0.9,"g":0.95,"b":1}},{"name":"Lines","kind":"number","value":24,"min":2,"max":60},{"name":"Height","kind":"number","value":0.12,"min":0,"max":0.4}],"outputs":[{"name":"Top","kind":"number","value":0}],"events":[]}',
    code: `// Lines: waves behind each other, on a sheet of paper. 0, 0 is the top left corner.
export default function make({ stage }) {
  return {
    layer() {
      const paper = stage.paper();
      const { ctx, width, height } = paper;

      return {
        group: paper.mesh,
        update({ t, since, inputs, out }) {
          const seconds = (t - since) / 1000, { r, g, b } = inputs.Colour, n = Math.round(inputs.Lines);
          // How high line i is at x: from 0, 0 to 1, 1. Quiet at both ends, wild in the middle.
          const wave = (i, x) => Math.sin(x * Math.PI) ** 3 * (Math.sin(x * 14 + i * 0.7 + seconds) + Math.sin(x * 31 - i * 1.3 + seconds * 1.7)) / 2;
          let top = 0;
          ctx.fillStyle = 'black';
          ctx.fillRect(0, 0, width, height);
          ctx.strokeStyle = \`rgb(\${r * 255} \${g * 255} \${b * 255})\`;
          ctx.lineWidth = height / 400;
          for (let i = 0; i < n; i++) {
            const base = height * (0.2 + 0.65 * i / (n - 1));
            ctx.beginPath();
            for (let x = 0; x <= 1; x += 0.005) {
              const up = Math.abs(wave(i, x)) * inputs.Height;
              top = Math.max(top, up);
              ctx.lineTo(width * (0.1 + 0.8 * x), base - up * height);
            }
            ctx.fill(); // black, so that it hides the lines behind
            ctx.stroke();
          }
          paper.changed();
          out('Top', top);
        },
      };
    },
  };
}
` },
];
/** Nothing of the author's own would be lost: empty, or a starter as it came. */
export const untouched = (code: string, pins: string): boolean => !code.trim() || STARTS.some(s => s.code === code && (s.pins === pins || !pins));
