// The node *ThreeJS*: three.js code that lives in the project itself, with the pins its author gives it (plans/artlux-interactive/code-node.md).
// The code is a setting, as the tracks of a Timeline are: so undo, copy, a shared block and a proposal of an assistant all carry it.
import type { Value } from './values.ts';

export const THREE_CODE = 'artlux/three@1';
/** `Table`: an entity, for the one scene of the table (in its millimetres, seen from above) or for a Renderer. The others make a picture of their own, with their own camera, for a screen, a timeline or lights. */
export const SPACES = ['3D', '2D', 'Table'] as const;
export type Space = (typeof SPACES)[number];
/** Longer is refused: no hand writes this, and it would travel with every undo step. */
export const MAX_CODE = 200_000;
/** One picture of its own, in pixels. */
export const MIN_SIDE = 16, MAX_SIDE = 4096;
/** One node, in one run, that is to be drawn as a picture of its own. The room asks for it as `Picture` `scene`. */
export interface CodeScene { space: Space; code: string; width: number; height: number }

const side = (v: unknown, or: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.round(Math.min(MAX_SIDE, Math.max(MIN_SIDE, v))) : or);
/** What the settings say, whatever stands in them. */
export function codeScene(set: Record<string, Value> | undefined): CodeScene {
  const s = set ?? {};
  return { space: SPACES.includes(s.Space as Space) ? s.Space as Space : '3D', code: typeof s.Code === 'string' ? s.Code : '', width: side(s.Width, 1920), height: side(s.Height, 1080) };
}

/** Where a new one starts: it moves at once, has one input and one output, and shows where each thing goes. */
export const STARTERS: Record<Space, { code: string; pins: string }> = {
  '3D': {
    pins: '{"inputs":[{"name":"Colour","kind":"colour","value":{"r":0.2,"g":0.6,"b":1}},{"name":"Size","kind":"number","value":1,"min":0.1,"max":3}],"outputs":[{"name":"Height","kind":"number","value":0}],"events":[]}',
    code: `// 3D: y goes up. The camera is yours.
export default function make({ THREE, stage }) {
  return {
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
        group,
        camera,
        update({ t, since, inputs, out }) {
          const seconds = (t - since) / 1000;
          box.rotation.set(seconds * 0.4, seconds * 0.7, 0);
          box.position.y = Math.sin(seconds) * 0.8;
          box.scale.setScalar(inputs.Size);
          box.material.color.setRGB(inputs.Colour.r, inputs.Colour.g, inputs.Colour.b, THREE.SRGBColorSpace);
          out('Height', box.position.y);
        },
      };
    },
  };
}
`,
  },
  '2D': {
    pins: '{"inputs":[{"name":"Colour","kind":"colour","value":{"r":1,"g":0.7,"b":0.2}},{"name":"Count","kind":"number","value":40,"min":1,"max":200}],"outputs":[{"name":"Middle","kind":"number","value":0}],"events":[]}',
    code: `// 2D: draw on a sheet of paper, in pixels. 0, 0 is the top left corner.
export default function make({ stage }) {
  return {
    layer() {
      const paper = stage.paper();
      const { ctx, width, height } = paper;

      return {
        group: paper.mesh,
        update({ t, since, inputs, out }) {
          const seconds = (t - since) / 1000, { r, g, b } = inputs.Colour, n = Math.round(inputs.Count);
          const wave = i => Math.sin(seconds * 2 + i * 0.3);
          ctx.clearRect(0, 0, width, height);
          ctx.fillStyle = \`rgb(\${r * 255} \${g * 255} \${b * 255})\`;
          for (let i = 0; i < n; i++) {
            ctx.beginPath();
            ctx.arc((i + 0.5) * width / n, height / 2 + wave(i) * height / 4, width / n / 2.5, 0, Math.PI * 2);
            ctx.fill();
          }
          paper.changed();
          out('Middle', wave(n / 2));
        },
      };
    },
  };
}
`,
  },
  Table: {
    pins: '{"inputs":[{"name":"Colour","kind":"colour","value":{"r":1,"g":0.4,"b":0.3}},{"name":"Size","kind":"number","value":120,"min":10,"max":400}],"outputs":[{"name":"Taps","kind":"number","value":0}],"events":["Tapped"]}',
    code: `// On the table: millimetres from its top left corner. x goes right, z down the table, y is the height.
// The light comes from the background.
export default function make({ THREE, table }) {
  return {
    layer() {
      const group = new THREE.Group();
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.5, 48, 24), new THREE.MeshStandardMaterial({ roughness: 0.4 }));
      ball.castShadow = true;
      ball.userData.touch = true; // a finger may tap it
      group.add(ball);
      let taps = 0;

      return {
        group,
        update({ t, since, inputs, out }) {
          const seconds = (t - since) / 1000, size = inputs.Size;
          ball.scale.setScalar(size);
          ball.position.set(table.width / 2 + Math.cos(seconds) * table.width / 4, size / 2, table.height / 2 + Math.sin(seconds) * table.height / 4);
          ball.material.color.setRGB(inputs.Colour.r, inputs.Colour.g, inputs.Colour.b, THREE.SRGBColorSpace);
          out('Taps', taps);
        },
        tap(hit, emit) { taps++; emit('Tapped'); },
      };
    },
  };
}
`,
  },
};
