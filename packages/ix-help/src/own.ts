// The node that one writes oneself: five patches behind F1 on ThreeJS, and the code of its lessons. Their keys in HELP begin with `own:`.
// Whoever opens one shall want to change it: so each code is a small picture that is worth looking at, with its numbers at the top and few words beside it.
// The codes follow packages/ix-code/skill/threejs-node/SKILL.md. tests/interactive/own-nodes.cjs runs all of them in the page that really draws them.
import { THREE_CODE } from '@artlux/ix-contracts';
import type { HelpPatch, Pin, Space, Value } from '@artlux/ix-contracts';
import { coldToWarm, COLD, FILM_MS, film, is, node, part, patch, rainbow, rgb, screen, strip, table, WARM } from './make.ts';
import type { Bare, Idea } from './make.ts';
import { r2, to, wave, with_ } from './draw.ts';

type Code = Record<'Space' | 'Pins' | 'Code', string>;
const own = (Space: Space, inputs: Pin[], outputs: Pin[], events: string[], Code: string): Code => ({ Space, Pins: JSON.stringify({ inputs, outputs, events }), Code });
const colour = (value: Value): Pin => ({ name: 'Colour', kind: 'colour', value });

export const OWN: Record<'drawing' | 'touch' | 'film' | 'many', Code> = {
  drawing: own('2D', [{ name: 'Open', kind: 'number', value: 0.8, min: 0, max: 1 }, colour(rgb('ff7a3d')), { name: 'Shape', kind: 'choice', value: 'Leaf', choices: ['Leaf', 'Line', 'Dot'] }, { name: 'Glow', kind: 'switch', value: true }], [], [], `// 2D: you draw on a sheet of paper, in pixels. 0, 0 is its top left corner.
const RINGS = 6, LEAVES = 14; // change these two first

export default function make({ stage }) {
  return {
    layer() {
      const paper = stage.paper();
      const { ctx, width, height } = paper;

      // One leaf, from the middle to the right.
      function leaf(shape, long) {
        const thick = long * 0.22;
        ctx.beginPath();
        if (shape === 'Leaf') ctx.ellipse(long * 0.6, 0, long * 0.4, thick, 0, 0, Math.PI * 2);
        if (shape === 'Line') ctx.rect(long * 0.2, -4, long * 0.8, 8);
        if (shape === 'Dot') ctx.arc(long * 0.9, 0, thick * 0.6, 0, Math.PI * 2);
        ctx.fill();
      }

      return {
        group: paper.mesh,
        update({ t, since, inputs }) {
          const seconds = (t - since) / 1000;
          const { r, g, b } = inputs.Colour;
          ctx.clearRect(0, 0, width, height);
          // Glow: where two leaves lie on each other, their light is added.
          ctx.globalCompositeOperation = inputs.Glow ? 'lighter' : 'source-over';

          for (let ring = RINGS; ring >= 1; ring--) {
            const long = height * 0.48 * ring / RINGS * (0.35 + 0.65 * inputs.Open);
            const turn = seconds * 0.15 * (ring % 2 ? 1 : -1); // every second ring turns the other way
            const white = 0.25 * (1 - ring / RINGS);           // the middle is lighter
            const part = c => Math.round(255 * (c + (1 - c) * white));
            ctx.fillStyle = \`rgba(\${part(r)}, \${part(g)}, \${part(b)}, 0.3)\`;
            for (let i = 0; i < LEAVES; i++) {
              ctx.setTransform(1, 0, 0, 1, width / 2, height / 2); // 0, 0 is the middle now
              ctx.rotate(turn + i / LEAVES * Math.PI * 2);
              leaf(inputs.Shape, long);
            }
          }
          ctx.resetTransform();
          paper.changed(); // always, after drawing
        },
      };
    },
  };
}
`),
  touch: own('Table', [{ name: 'Size', kind: 'number', value: 170, min: 60, max: 260 }], [{ name: 'Colour', kind: 'colour', value: { r: 0, g: 0, b: 0 } }], ['Touched'], `// Table: millimetres. x goes right, z goes down the table, y is the height.
const COLOURS = ['#e8433f', '#f2b81f', '#35b46a', '#2f7de0', '#9a4fd0']; // one stone for each

export default function make({ THREE, table }) {
  return {
    layer() {
      const group = new THREE.Group();
      const ball = new THREE.SphereGeometry(0.5, 48, 24), wave = new THREE.RingGeometry(0.46, 0.5, 96);

      const stones = COLOURS.map((name, i) => {
        const color = new THREE.Color(name);
        const stone = new THREE.Mesh(ball, new THREE.MeshStandardMaterial({ color, roughness: 0.35 }));
        const ring = new THREE.Mesh(wave, new THREE.MeshBasicMaterial({ color, transparent: true }));
        stone.position.set((i + 0.5) * table.width / COLOURS.length, 30, table.height * 0.8);
        stone.castShadow = true;
        stone.userData.touch = true;      // a finger may touch it
        ring.rotation.x = -Math.PI / 2;   // it lies flat
        ring.position.set(stone.position.x, 4, stone.position.z);
        group.add(stone, ring);
        return { stone, ring, color: color.getRGB({}, THREE.SRGBColorSpace), touched: -Infinity };
      });
      let now = 0, last = null;

      return {
        group,
        // A finger is on a stone: note the moment, and tell the other nodes.
        tap(hit, emit) {
          last = stones.find(s => s.stone === hit.object);
          last.touched = now;
          emit('Touched');
        },
        update({ t, inputs, out }) {
          now = t;
          for (const s of stones) {
            const ago = (t - s.touched) / 1500;                       // 0 at the touch, 1 after 1.5 seconds
            const small = ago < 0.2 ? Math.sin(ago * 5 * Math.PI) * 0.25 : 0;
            const size = inputs.Size * (1 - small);
            s.stone.scale.set(size, size * 0.4, size);
            s.ring.visible = ago < 1;
            s.ring.scale.setScalar(inputs.Size * (1 + Math.min(ago, 1) * 2.5));
            s.ring.material.opacity = Math.max(0, 1 - ago);
          }
          if (last) out('Colour', last.color);
        },
      };
    },
  };
}
`),
  film: own('3D', [{ name: 'Film', kind: 'picture' }, { name: 'Turn', kind: 'number', value: 0.6, min: 0, max: 1 }], [], [], `// A film on 16 tall cards. Each card shows its own part of the film.
const CARDS = 16;

export default function make({ THREE, stage }) {
  return {
    layer() {
      const group = new THREE.Group();
      const paint = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }); // Basic: the true colours of the film
      const cards = Array.from({ length: CARDS }, (_, i) => {
        const shape = new THREE.PlaneGeometry(1, 1);
        // uv says which place of the film lies on which corner of the card.
        const uv = shape.attributes.uv;
        for (let k = 0; k < uv.count; k++) uv.setX(k, (i + uv.getX(k)) / CARDS);
        const card = new THREE.Mesh(shape, paint);
        group.add(card);
        return card;
      });

      const camera = new THREE.PerspectiveCamera(40, stage.width / stage.height, 0.1, 100);
      camera.position.set(1.4, 0.5, 4);
      camera.lookAt(0.15, 0, 0);

      return {
        group,
        camera,
        update({ t, since, inputs }) {
          const seconds = (t - since) / 1000;
          const film = inputs.Film;                    // null as long as no film is wired
          paint.map = film;
          paint.color.set(film ? 0xffffff : 0x3a5a80);
          const wide = film ? 2 * film.userData.width / film.userData.height : 3.5;
          cards.forEach((card, i) => {
            const wave = Math.sin(seconds * 0.9 - i * 0.35);
            card.scale.set(wide / CARDS, 2, 1);
            card.position.x = (i - (CARDS - 1) / 2) * wide / CARDS;
            card.position.z = wave * 0.3 * inputs.Turn;
            card.rotation.y = wave * 1.2 * inputs.Turn;
          });
        },
      };
    },
  };
}
`),
  many: own('3D', [{ name: 'Heights', kind: 'list', value: [0.1, 0.4, 0.8, 1, 0.8, 0.4, 0.1] }, colour(rgb('19a7c9'))], [], [], `// Hundreds of columns, drawn at once: an InstancedMesh.
const RADIUS = 13; // so many columns from the middle to the edge

export default function make({ THREE, stage }) {
  return {
    layer() {
      const group = new THREE.Group();
      // Each place is made one time: every second row is moved by a half.
      const places = [];
      for (let row = -RADIUS * 2; row <= RADIUS * 2; row++) for (let i = -RADIUS; i <= RADIUS; i++) {
        const x = i + (row % 2 ? 0.5 : 0), z = row * 0.866, far = Math.hypot(x, z);
        if (far <= RADIUS) places.push({ x, z, far: far / RADIUS });
      }

      const shape = new THREE.CylinderGeometry(0.52, 0.52, 1, 6).translate(0, 0.5, 0); // six sides, its foot at 0
      const columns = new THREE.InstancedMesh(shape, new THREE.MeshStandardMaterial({ roughness: 0.45 }), places.length);
      columns.frustumCulled = false;
      const sun = new THREE.DirectionalLight(0xffffff, 3);
      sun.position.set(-6, 9, 4);
      group.add(columns, sun, new THREE.HemisphereLight(0xffffff, 0x223344, 1));

      const camera = new THREE.PerspectiveCamera(35, stage.width / stage.height, 0.1, 200);
      camera.position.set(0, 23, 32);
      camera.lookAt(0, 0, 0);

      const place = new THREE.Matrix4(), paint = new THREE.Color(), base = new THREE.Color(), white = new THREE.Color(1, 1, 1);

      return {
        group,
        camera,
        update({ inputs }) {
          const list = inputs.Heights, { r, g, b } = inputs.Colour;
          base.setRGB(r, g, b, THREE.SRGBColorSpace).multiplyScalar(0.7);
          places.forEach((p, i) => {
            // The first number of the list is for the middle, the last one for the edge.
            const high = list.length ? list[Math.round(p.far * (list.length - 1))] : 0;
            place.makeScale(1, 0.3 + high * 5, 1).setPosition(p.x, 0, p.z);
            columns.setMatrixAt(i, place);
            columns.setColorAt(i, paint.copy(base).lerp(white, high * high * 0.5));
          });
          columns.instanceMatrix.needsUpdate = true;
          columns.instanceColor.needsUpdate = true;
        },
      };
    },
  };
}
`),
};

/** What the lesson "Make your own node" begins with: nothing opens it yet, and one line sleeps behind //. */
export const LESSON: Code = own('3D', [colour(rgb('e85a9b'))], [], [], `// A flower of 27 leaves.
const RINGS = 3, LEAVES = 9;

export default function make({ THREE, stage }) {
  return {
    layer() {
      const group = new THREE.Group(), flower = new THREE.Group();
      const shape = new THREE.SphereGeometry(0.5, 24, 16).scale(0.8, 2, 0.12).translate(0, 1, 0); // its foot is at 0
      const paints = Array.from({ length: RINGS }, () => new THREE.MeshStandardMaterial({ roughness: 0.5 }));
      const leaves = Array.from({ length: RINGS * LEAVES }, (_, i) => {
        const leaf = new THREE.Mesh(shape, paints[Math.floor(i / LEAVES)]);
        leaf.rotation.order = 'YXZ';
        flower.add(leaf);
        return leaf;
      });
      const sun = new THREE.DirectionalLight(0xffffff, 3);
      sun.position.set(2, 5, 3);
      group.add(flower, sun, new THREE.HemisphereLight(0xffffff, 0x443355, 1.2));

      const camera = new THREE.PerspectiveCamera(40, stage.width / stage.height, 0.1, 100);
      camera.position.set(0, 3.6, 4.8);
      camera.lookAt(0, 0.85, 0);

      return {
        group,
        camera,
        update({ t, since, inputs, out }) {
          const seconds = (t - since) / 1000;
          const open = 0.3; // 0 is closed, 1 is open
          // out('Light', open);

          flower.rotation.y = seconds * 0.2;
          leaves.forEach((leaf, i) => {
            const ring = Math.floor(i / LEAVES);
            leaf.rotation.y = (i + ring / 2) / LEAVES * Math.PI * 2;
            leaf.rotation.x = 0.1 + open * (0.5 + ring * 0.4); // the outer rings open more
          });
          const { r, g, b } = inputs.Colour;
          paints.forEach((paint, ring) => paint.color.setRGB(r, g, b, THREE.SRGBColorSpace).multiplyScalar(1.3 - ring * 0.35));
        },
      };
    },
  };
}
`);
/** The same after its last step, for the tests: what a student has then. */
export const LESSON_DONE: Code = own('3D', [colour(rgb('e85a9b')), { name: 'Open', kind: 'number', value: 0 }], [{ name: 'Light', kind: 'number', value: 0 }], [], LESSON.Code.replace('open = 0.3', 'open = inputs.Open').replace('// out(', 'out('));

const three = (name: string, code: Code): Bare => node('three', code, { name });
const h = (idea: Omit<Idea, 'use' | 'show'> & { use?: string; show?: Idea['show'] }): HelpPatch => patch({ use: THREE_CODE, show: 'outputs', ...idea });
/** By the end of their key: `own:drawing`. In this order they stand in the help. */
/** Where something is, as one group. */
const PLACE: Pin[] = ['X', 'Y', 'Size', 'Turn'].map(name => ({ name, kind: 'number', group: 'Place' }));
export const OWN_HELP: Record<string, HelpPatch> = {
  drawing: h({ title: 'A drawing: four kinds of inputs', tryThis: 'Click Flower and set Shape to Line. Then switch Glow off, and choose another shape.',
    notes: ['Each kind of input has its own field: a number, a colour, a choice, a switch.', 'Double-click Flower for the code. Change LEAVES to 5 there: it is another flower.'],
    columns: [{ breath: wave(0.12, 'Breath'), slow: wave(0.04, 'Slow') }, { hues: rainbow() }, { flower: three('Flower', OWN.drawing) }, { wall: screen() }], wires: 'breath.Wave > flower.Open; slow.Phase > hues.Value; hues.Colour > flower.Colour; flower.Picture > wall.Picture' }),
  touch: h({ title: 'A touch: your node tells the others', show: 'table', tryThis: 'Tap a stone on the table. A ring runs away from it, and both strips answer.',
    notes: ['The code says emit when a finger comes: Touched fires, and the Animator plays.', 'The code says out for a value that stays: the strip Stone keeps the colour of the last stone.'],
    columns: [{ stones: three('Stones', OWN.touch) }, { table: table(), flash: node('animator', { Seconds: 1.5, Mode: 'Go and come back' }) }, { mix: coldToWarm() }, { answer: strip('Flash'), stone: strip('Stone') }], wires: 'stones.Entity > table.3D Scene; stones.Touched > flash.Play; flash.Value > mix.Value; mix.Colour > answer.Colour; stones.Colour > stone.Colour' }),
  film: h({ title: 'A film on a shape: a picture comes in', tryThis: 'Watch the cards turn. Then click the VideoFile and choose embers.mp4 in the list of File.',
    notes: ['An input of the kind picture takes a film, an image, or the picture of another node.', 'In the code it is a texture. Without a wire it is null, so the code asks for that first.'],
    columns: [{ film: film('waves'), wave: wave(0.08) }, { play: node('timeline', { Length: FILM_MS, Loop: true }) }, { cards: three('Cards', OWN.film) }, { wall: screen() }], wires: 'film.Film > play.Film 1; play.Picture > cards.Film; wave.Wave > cards.Turn; cards.Picture > wall.Picture' }),
  many: h({ title: 'Many things: a list moves them all', tryThis: 'Watch the waves run outwards. Then click Shifts and set Width to -4: more waves, and closer.',
    notes: ['24 numbers come in as one list. The first is for the middle, the last for the edge.', 'More than 500 columns are one single thing for the graphics card. So it stays fast.'],
    columns: [{ shifts: with_('linear-spread', { Width: -2, Count: 24 }, 'Shifts') }, { wave: wave(0.25) }, { columns: three('Columns', OWN.many) }, { wall: screen() }], wires: 'shifts.Values > wave.Shift; wave.Wave > columns.Heights; columns.Picture > wall.Picture' }),
  block: h({ use: 'block', title: 'Without code: a patch is a node too', tryThis: 'Double-click Gold to enter it. Click the Star there and set Inside to 0.9: both change.',
    notes: ['Your own node needs no code. Put nodes into a block, and give it inputs and outputs.', 'Here is one block, used two times. Colour, Spikes, Speed and X are its inputs.'],
    blocks: [part('spinner', 'Spinner', [colour(WARM), { name: 'Spikes', kind: 'number', value: 7, min: 3, max: 60 }, { name: 'Speed', kind: 'number', value: 0.1 }, { name: 'X', kind: 'number', value: 0 }], [{ name: 'Drawing', kind: 'layer' }], {
      columns: [{ in: { use: 'in' } }, { wave: node('lfo') }, { turn: to('Turn', 0, 360) }, { place: node('transform-2d'), paint: node('fill-paint') }, { star: with_('star', { Radius: 340, Inside: 0.45 }) }, { out: { use: 'out' } }],
      wires: 'in.Speed > wave.Speed; wave.Phase > turn.Input; turn.Output > place.Rotation; in.X > place.Translate X; in.Colour > paint.Colour; in.Spikes > star.Spikes; place.Transform > star.Transform; paint.Paint > star.Paint; star.Layer > out.Drawing', notes: ['On the left is what comes in from outside. On the right is what the node gives.'] })],
    columns: [{ gold: { use: 'block:spinner', name: 'Gold', ...is({ Colour: WARM, Spikes: 7, Speed: 0.05, X: -400 }) }, blue: { use: 'block:spinner', name: 'Blue', ...is({ Colour: COLD, Spikes: 24, Speed: 0.15, X: 400 }) } }, { renderer: r2() }, { wall: screen() }], wires: 'gold.Drawing > renderer.Layers; blue.Drawing > renderer.Layers; renderer.Picture > wall.Picture' }),
  cable: h({ use: 'block', title: 'Many wires as one: a cable', tryThis: 'Point at the thick wire: you see its names and values. Then click Place on the left node: it opens.',
    notes: ['Four outputs with the name of one group are one line here. Their four wires are one cable.', 'Drag the dot of a group to another node. Each wire goes to the input with its name.'],
    blocks: [part('path', 'Path', [], PLACE, {
      columns: [{ wave: wave(0.12) }, { x: to('Across', -600, 600), size: to('Large', 0.3, 1.3) }, { slow: wave(0.07, 'Slow') }, { y: to('Up', -250, 250), turn: to('Turning', 0, 360) }, { out: { use: 'out' } }],
      wires: 'wave.Wave > x.Input; slow.Wave > y.Input; slow.Phase > turn.Input; wave.Wave > size.Input; x.Output > out.X; y.Output > out.Y; size.Output > out.Size; turn.Output > out.Turn', notes: ['Click Out. In Details, Group pins puts pins into a group.'] }),
    part('kite', 'Kite', [...PLACE, colour(WARM)], [{ name: 'Drawing', kind: 'layer' }], {
      columns: [{ in: { use: 'in' } }, { place: node('transform-2d'), paint: node('fill-paint') }, { star: with_('star', { Spikes: 4, Inside: 0.5, Radius: 200 }) }, { out: { use: 'out' } }],
      wires: 'in.X > place.Translate X; in.Y > place.Translate Y; in.Turn > place.Rotation; in.Size > place.Scale X; in.Size > place.Scale Y; in.Colour > paint.Colour; place.Transform > star.Transform; paint.Paint > star.Paint; star.Layer > out.Drawing', notes: ['In shows the same group. So a cable can go on into the next patch.'] })],
    columns: [{ path: { use: 'block:path' } }, { kite: { use: 'block:kite' } }, { renderer: r2() }, { wall: screen() }], wires: 'path.X > kite.X; path.Y > kite.Y; path.Size > kite.Size; path.Turn > kite.Turn; kite.Drawing > renderer.Layers; renderer.Picture > wall.Picture' }),
};
