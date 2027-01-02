// Writes two-projectors.artlux: a 10 m wall, one video, two PT-RZ14K hung from the ceiling that share it.
//
//   node make-project.cjs
//
// The wall and the places of the machines are the inputs. Which part of the film each one shows and how wide its soft edge is
// are calculated from them with ArtLux's own optics (shared/projectionPlan.ts pictureLayout), as the button "Fit the pictures" does.
const { writeFileSync, mkdtempSync, rmSync } = require('node:fs');
const { join, resolve } = require('node:path');
const { tmpdir } = require('node:os');

const ROOT = resolve(__dirname, '../..');
const WORK = mkdtempSync(join(tmpdir(), 'artlux-two-'));
const entry = ['shared/projectorOptics', 'shared/projectorModels', 'shared/projectionPlan'].map((f) => `export * from ${JSON.stringify(join(ROOT, f).replace(/\\/g, '/'))};`).join('\n');
require('esbuild').buildSync({ stdin: { contents: entry, resolveDir: ROOT, loader: 'ts' }, bundle: true, platform: 'node', format: 'cjs', outfile: join(WORK, 'o.cjs'), logLevel: 'error' });
const O = require(join(WORK, 'o.cjs'));
rmSync(WORK, { recursive: true, force: true });

const WALL = { w: 10, h: 4.2 };            // metres; the wall stands on the floor, facing +Z
const ZOOM = 0.239838, SHIFT_V = -0.576;   // 0 = widest picture; share of the full picture height, down
const SIDES = [                            // the front of each machine, at its lens
  { key: 'left', name: 'Left', position: { x: -2, y: 4.203212918781208, z: 10.166840271740007 } },
  { key: 'right', name: 'Right', position: { x: 2, y: 4.220433037896322, z: 10.150646084381469 } },
];
const VIDEO = [1920, 1080];

const model = O.SHIPPED_PROJECTORS.find((m) => m.id === 'panasonic-pt-rz14k');
const lens = model.lenses.find((l) => l.id === 'et-d3lew10');
const limits = O.shiftLimits(lens, 'ceiling').v;
if (SHIFT_V < limits[0] || SHIFT_V > limits[1]) throw new Error(`the lens cannot shift ${SHIFT_V}`);
const wall = { id: 'mdl_wall', name: 'Wall', kind: 'plane', path: '', position: { x: 0, y: WALL.h / 2, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: 1, scaleXYZ: [WALL.w / (16 / 9), WALL.h, 1], visible: true };
const round = (v) => Math.round(v * 1e6) / 1e6;
const rig = { models: [model], projectors: SIDES.map((s) => ({
  id: `prj_${s.key}`, name: s.name, modelId: model.id, lensId: lens.id, outputId: `srf_${s.key}`,
  position: s.position, rotation: { x: 0, y: 0, z: 0 }, zoom: ZOOM, shift: [0, SHIFT_V], mount: 'ceiling', throwDist: Math.round(s.position.z * 1000) / 1000, visible: true,
})) };

// The two pictures together are wider than 16:9. The film fills their width and leaves out its top and bottom, so a circle in
// the film stays a circle on the wall.
const { screens: [both], alone } = O.pictureLayout([wall], rig);
if (alone.length || both.parts.length !== 2) throw new Error('a projector does not look square at the wall');
const film = O.coverOf(VIDEO[0] / VIDEO[1], both.size), part = (s) => both.parts.find((q) => q.projector === `prj_${s.key}`);

const project = {
  version: '1.2', timestamp: '2027-01-02T00:00:00.000Z', globalBrightness: 1,
  surfaces: [
    { id: 'srf_film', name: 'Film', x: 0.05, y: 0.05, width: 0.9, height: 0.50625, rotation: 0, zIndex: 0, content: { type: 'VIDEO', url: 'assets/video/wall.mp4', opacity: 1 } },
    ...SIDES.map((s, i) => ({
      id: `srf_${s.key}`, name: `Film ${s.name.toLowerCase()}`, x: 0.05 + i * 0.46, y: 0.62, width: 0.44, height: 0.275, rotation: 0, zIndex: i + 1,
      content: { type: 'SLICE', sliceOf: 'srf_film', sliceRect: Object.fromEntries(Object.entries(O.within(film, part(s).rect)).map(([k, v]) => [k, round(v)])), opacity: 1 },
    })),
  ],
  fixtures: [], controllers: [], groups: [], scenes: [], cueBanks: [], schedule: [],
  assets: [{ id: 'asset_wall', name: 'wall', type: 'video', path: 'assets/video/wall.mp4' }],
  scene3D: {
    models: [wall],
    lightIntensity: 1, environment: true, exposure: 1, gridVisible: true, trackingViz: false, trackingZones: [],
    views: [
      { id: 'view_room', name: 'The whole room', kind: 'persp', position: [-7.5, 4.8, 12], target: [0, 2, 3] },
      { id: 'view_audience', name: 'From the audience', kind: 'persp', position: [0, 1.7, 9.5], target: [0, 2.1, 0] },
    ],
  },
  timeline: { layers: [], clips: [], duration: 20, fps: 30, markers: [], inPoint: null, outPoint: null, loop: true, automation: [] },
  // Off, so that opening the example puts no window on a display. Switch them on in Projection Outputs.
  projectorOutputs: SIDES.map((s) => ({
    surfaceId: `srf_${s.key}`, name: s.name, enabled: false, displayId: null,
    cornerPin: { tl: [0, 0], tr: [1, 0], br: [1, 1], bl: [0, 1] }, warp: null, gamma: 1,
    softEdge: { ...Object.fromEntries(Object.entries(part(s).edge).map(([k, v]) => [k, round(v)])), gamma: 2.2 },
  })),
  projectorRig: rig,
  projectorFpsCap: 0, projectorBrightness: 1,
};
writeFileSync(join(__dirname, 'two-projectors.artlux'), `${JSON.stringify(project, null, 2)}\n`);
const m = (v) => v.toFixed(2);
console.log(`together ${both.size.map(m).join(' × ')} m; ${both.parts.map((q) => `${q.projector}: ${m(q.rect.w * both.size[0])} × ${m(q.rect.h * both.size[1])} m, soft edge ${Math.round(Math.max(q.edge.left, q.edge.right) * 100)} %`).join('; ')}; the film shows ${Math.round(film.h * 100)} % of its height`);
