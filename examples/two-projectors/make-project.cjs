// Writes two-projectors.artlux: a 10 m wall, one video, two PT-RZ14K hung from the ceiling that share it.
//
//   node make-project.cjs
//
// The wall, the pictures and the distance are the inputs; zoom, shift, slices and soft edges are calculated from them
// with ArtLux's own optics (shared/projectorOptics.ts), so the project always agrees with the maker's table.
const { writeFileSync, mkdtempSync, rmSync } = require('node:fs');
const { join, resolve } = require('node:path');
const { tmpdir } = require('node:os');

const ROOT = resolve(__dirname, '../..');
const WORK = mkdtempSync(join(tmpdir(), 'artlux-two-'));
const entry = ['shared/projectorOptics', 'shared/projectorModels'].map((f) => `export * from ${JSON.stringify(join(ROOT, f).replace(/\\/g, '/'))};`).join('\n');
require('esbuild').buildSync({ stdin: { contents: entry, resolveDir: ROOT, loader: 'ts' }, bundle: true, platform: 'node', format: 'cjs', outfile: join(WORK, 'o.cjs'), logLevel: 'error' });
const O = require(join(WORK, 'o.cjs'));
rmSync(WORK, { recursive: true, force: true });

const WALL = { w: 10, h: 4.2 };            // metres; the wall stands on the floor, facing +Z
const PICTURE_W = 5, OVERLAP = 0.2;        // each picture 5 m wide, a fifth of it shared
const FRONT = 8.5, LENS_Y = 3.9;           // the front of the machines, and their lens height
const VIDEO = [1920, 1080];

const model = O.SHIPPED_PROJECTORS.find((m) => m.id === 'panasonic-pt-rz14k');
const lens = model.lenses.find((l) => l.id === 'et-d3lew10');
const pictureH = PICTURE_W * model.chip[1] / model.chip[0];
const total = PICTURE_W * (2 - OVERLAP);
const zoom = O.zoomFor(lens, FRONT, PICTURE_W);
const shiftV = (WALL.h / 2 - LENS_Y) / pictureH;
const limits = O.shiftLimits(lens, 'ceiling');
if (zoom == null || zoom < 0 || zoom > 1 || shiftV < limits.v[0] || shiftV > limits.v[1]) throw new Error(`the lens cannot do this: zoom ${zoom}, shift ${shiftV}`);

// The two pictures together are wider than 16:9. Each slice keeps the proportions of the video and leaves out its top
// and bottom, so a circle in the film stays a circle on the wall.
const cropH = Math.min(1, (VIDEO[0] / VIDEO[1]) / (total / pictureH));
const sliceW = PICTURE_W / total;
const SIDES = [
  { key: 'left', name: 'Left', x: -(total - PICTURE_W) / 2, cut: 0 },
  { key: 'right', name: 'Right', x: (total - PICTURE_W) / 2, cut: 1 - sliceW },
];
const round = (v) => Math.round(v * 1e6) / 1e6;

const project = {
  version: '1.2', timestamp: '2027-01-02T00:00:00.000Z', globalBrightness: 1,
  surfaces: [
    { id: 'srf_film', name: 'Film', x: 0.05, y: 0.05, width: 0.9, height: 0.5, rotation: 0, zIndex: 0, content: { type: 'VIDEO', url: 'assets/video/wall.mp4', opacity: 1 } },
    ...SIDES.map((s, i) => ({
      id: `srf_${s.key}`, name: `Film ${s.name.toLowerCase()}`, x: 0.05 + i * 0.46, y: 0.62, width: 0.44, height: 0.275, rotation: 0, zIndex: i + 1,
      content: { type: 'SLICE', sliceOf: 'srf_film', sliceRect: { x: round(s.cut), y: round((1 - cropH) / 2), w: round(sliceW), h: round(cropH) }, opacity: 1 },
    })),
  ],
  fixtures: [], controllers: [], groups: [], scenes: [], cueBanks: [], schedule: [],
  assets: [{ id: 'asset_wall', name: 'wall', type: 'video', path: 'assets/video/wall.mp4' }],
  scene3D: {
    models: [{ id: 'mdl_wall', name: 'Wall', kind: 'plane', path: '', position: { x: 0, y: WALL.h / 2, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: 1, scaleXYZ: [WALL.w / (16 / 9), WALL.h, 1], visible: true }],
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
    softEdge: { left: s.key === 'right' ? OVERLAP : 0, right: s.key === 'left' ? OVERLAP : 0, top: 0, bottom: 0, gamma: 2.2 },
  })),
  projectorRig: {
    projectors: SIDES.map((s) => ({
      id: `prj_${s.key}`, name: s.name, modelId: model.id, lensId: lens.id, outputId: `srf_${s.key}`,
      position: { x: s.x, y: LENS_Y, z: FRONT }, rotation: { x: 0, y: 0, z: 0 }, zoom: round(zoom), shift: [0, round(shiftV)], mount: 'ceiling', throwDist: FRONT, visible: true,
    })),
    models: [model],
  },
  projectorFpsCap: 0, projectorBrightness: 1,
};
writeFileSync(join(__dirname, 'two-projectors.artlux'), `${JSON.stringify(project, null, 2)}\n`);
console.log(`zoom ${Math.round(zoom * 100)} %, vertical shift ${Math.round(shiftV * 100)} %, each picture ${PICTURE_W} × ${pictureH} m, together ${total} m`);
