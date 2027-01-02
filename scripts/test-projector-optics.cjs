// Does packages/projection reproduce the maker's own distance table, and does a placed projector become the
// right K and pose?   node scripts/test-projector-optics.cjs
//
// Pure arithmetic, about a second. A wrong sign here throws nothing and draws a plausible cone; it is found on the wall.

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const WORK = fs.mkdtempSync(path.join(os.tmpdir(), 'artlux-optics-'));
const entry = path.join(WORK, 'entry.ts'), bundle = path.join(WORK, 'bundle.cjs');
fs.writeFileSync(entry, ['packages/projection/src/index.ts', 'src/renderer/services/projectorRig', 'src/renderer/services/lightView', 'src/renderer/services/pictureFit'].map((f) => `export * from ${JSON.stringify(path.join(ROOT, f).replace(/\\/g, '/'))};`).join('\n'), 'utf8');
require('esbuild').buildSync({ entryPoints: [entry], bundle: true, platform: 'node', format: 'cjs', outfile: bundle, logLevel: 'error', absWorkingDir: ROOT });
const O = require(bundle);
fs.rmSync(WORK, { recursive: true, force: true });
const THREE = require('three');

let bad = 0, n = 0;
const ok = (cond, what) => { n++; if (!cond) { bad++; console.error(`✗ ${what}`); } };
const near = (a, b, tol, what) => ok(Math.abs(a - b) <= tol, `${what}: ${a} ≠ ${b} (±${tol})`);

const rz = O.SHIPPED_PROJECTORS.find((m) => m.id === 'panasonic-pt-rz14k');
const lensOf = (id) => rz.lenses.find((l) => l.id === id);

// 1 — THE MAKER'S TABLE (PT-RZ14K spec file, 16:10): lens, diagonal in inches, shortest and longest distance in metres,
// from the EDGE OF THE LENS (sheet p. 5), while ours starts at the front of the body: `out` is the difference.
for (const [id, inch, lw, lt] of [
  ['et-d3les20', 100, 4.28, 6.22], ['et-d3les20', 150, 6.46, 9.39], ['et-d3les20', 200, 8.64, 12.56], ['et-d3les20', 300, 13.00, 18.90], ['et-d3les20', 500, 21.73, 31.58],
  ['et-d3lew60', 100, 2.38, 2.84], ['et-d3lew60', 200, 4.81, 5.75], ['et-d3lew60', 300, 7.24, 8.67],
  ['et-d3lew10', 100, 3.23, 4.43], ['et-d3lew10', 200, 6.55, 8.97], ['et-d3lew10', 300, 9.87, 13.50],
  ['et-d3lew300', 100, 1.98, 2.41], ['et-d3lew300', 200, 4.00, 4.85],
  ['et-d3let30', 200, 12.44, 24.25],
]) {
  const w = inch * 0.0254 * 16 / Math.hypot(16, 10), l = lensOf(id), out = { 'et-d3les20': 0.122, 'et-d3lew60': 0.213, 'et-d3lew10': 0.211, 'et-d3lew300': 0.272, 'et-d3let30': 0.179 }[id];
  near(l.wide[0] * w + l.wide[1] - out, lw, 0.011, `${id} ${inch}" shortest`);
  near(l.tele[0] * w + l.tele[1] - out, lt, 0.011, `${id} ${inch}" longest`);
  near(O.widthAt(l, 0, lw + out), w, 0.012, `${id} ${inch}" width back`);
}

// 2 — zoom ↔ width, and the limits of the lens
const les = lensOf('et-d3les20');
for (const z of [0, 0.3, 1]) near(O.zoomFor(les, 8, O.widthAt(les, z, 8)), z, 1e-9, `zoom ${z} round trip`);
ok(O.zoomFor(les, 8, 6) === null && O.zoomFor(les, 8, 2) === null, 'a width the lens cannot make is refused');

// 3 — the shift conventions: Barco's 100 % is half a picture height; upside down a one-sided range changes sides
near(O.shiftFromSheet(100, 'half'), 0.5, 0, 'half basis'); near(O.shiftFromSheet(100, 'full'), 1, 0, 'full basis');
const oneSided = { ...les, shiftV: [0, 0.6], shiftH: [-0.25, 0.3] };
ok(JSON.stringify(O.shiftLimits(oneSided, 'ceiling')) === JSON.stringify({ h: [-0.3, 0.25], v: [-0.6, 0] }), 'ceiling turns the shift range');

// 4 — K + pose against three's own camera: every picture corner must land where the body's geometry says
const placed = (o = {}) => ({ id: 'p', name: 'P', modelId: rz.id, lensId: les.id, position: { x: 1, y: 3, z: 8 }, rotation: { x: -12, y: 25, z: 4 }, zoom: 0.4, shift: [0.1, 0.5], mount: 'table', throwDist: 7, visible: true, ...o });
const project = (K, pose, X) => {
  const c = [0, 1, 2].map((r) => pose.rotation[r * 3] * X[0] + pose.rotation[r * 3 + 1] * X[1] + pose.rotation[r * 3 + 2] * X[2] + pose.translation[r]);
  return [K[0] * c[0] / c[2] + K[2], K[4] * c[1] / c[2] + K[5]];
};
for (const p of [placed(), placed({ shift: [0, 0], rotation: { x: 0, y: 0, z: 0 } }), placed({ rotation: { x: 80, y: -170, z: 33 }, zoom: 1, shift: [-0.2, -0.4] })]) {
  const pose = O.placedPose(les, p), K = O.projectorK(rz, les, p, [1920, 1200]);
  const body = new THREE.Matrix4().compose(new THREE.Vector3(p.position.x, p.position.y, p.position.z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(p.rotation.x * Math.PI / 180, p.rotation.y * Math.PI / 180, p.rotation.z * Math.PI / 180)), new THREE.Vector3(1, 1, 1));
  const w = O.widthAt(les, p.zoom, p.throwDist), h = w * 1200 / 1920;
  for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
    // right and up in the body's axes, the screen `throwDist` in front of the FRONT (not of the optical centre)
    const X = new THREE.Vector3((u - 0.5 + p.shift[0]) * w, (0.5 - v + p.shift[1]) * h, -p.throwDist).applyMatrix4(body).toArray();
    const [x, y] = project(K, pose, X);
    near(x, u * 1920, 1e-6, `corner ${u},${v} x`); near(y, v * 1200, 1e-6, `corner ${u},${v} y`);
  }
  // The picture's own centre ray reaches the same plane at the picture's centre.
  const ray = O.pictureRay(rz, les, p), s = (p.throwDist - O.throwLine(les, p.zoom).b) / ray.axial;
  const mid = project(K, pose, ray.origin.map((o, i) => o + ray.dir[i] * s));
  near(mid[0], 960, 1e-6, 'centre ray x'); near(mid[1], 600, 1e-6, 'centre ray y');
}

// 5 — a 16:9 signal on the 16:10 chip: same focal in pixels, shift counted in chip heights; 4K in is scaled, not cropped
const K = O.projectorK(rz, les, { zoom: 0, shift: [0, 0.5] }, [1920, 1080]);
near(K[0], les.wide[0] * 1920, 1e-9, '16:9 focal'); near(K[5], 540 + 600, 1e-9, '16:9 shift');
near(O.projectorK(rz, les, { zoom: 0, shift: [0, 0] }, [3840, 2400])[0], les.wide[0] * 3840, 1e-9, '4K focal');

// 6 — what ships passes the form's own checks; what is wrong is said
for (const m of O.SHIPPED_PROJECTORS) {
  ok(O.modelProblems(m).length === 0, `${m.name}: ${O.modelProblems(m).join(' ')}`);
  ok(!!m.source, `${m.name} names its source`);
  ok(new Set(m.lenses.map((l) => l.id)).size === m.lenses.length, `${m.name}: lens ids are unique`);
}
ok(O.modelProblems({ ...rz, name: '', lenses: [{ ...les, tele: [1, 0] }] }).length === 2, 'a bad entry is refused');

// 6b — THE LIBRARY FILES. Every printed table row is recomputed from what the app will use, the printed ratio must agree,
// and the conventions that are easy to get wrong are bounded. `node scripts/test-projector-optics.cjs <file.json>` checks
// one file that is not shipped yet (the projector-specs skill works that way).
const extra = process.argv[2] ? [JSON.parse(fs.readFileSync(process.argv[2], 'utf8'))] : [];
const seen = new Set();
let rows = 0, lensesN = 0;
for (const f of extra.length ? extra : O.LIBRARY_FILES) {
  const specs = O.toSpecs(f);
  f.models.forEach((m, mi) => {
    const s = specs[mi], who = `${f.maker} ${m.name}`;
    ok(!seen.has(s.id), `${who}: listed once`); seen.add(s.id);
    ok(O.modelProblems(s).length === 0, `${who}: ${O.modelProblems(s).join(' ')}`);
    ok(m.size.length === 3 && m.size.every((v) => v >= 50 && v <= 2500), `${who}: body size in mm, got ${m.size}`);
    ok(m.lumens >= 500 && m.lumens <= 80000, `${who}: ${m.lumens} lm`);
    if (m.lensAt) ok(Math.abs(m.lensAt[0]) < m.size[0] / 2 && m.lensAt[1] > 0 && m.lensAt[1] < m.size[1], `${who}: the lens is on the front, got ${m.lensAt}`);
    ok(m.source.length > 0 && m.source.every((u) => /^https:\/\//.test(u)), `${who}: names its source`);
    ok(m.lenses.some((l) => l.name === m.defaultLens), `${who}: its default lens exists`);
    ok(new Set(s.lenses.map((l) => l.id)).size === m.lenses.length, `${who}: lens names are unique`);
    for (const l of m.lenses) {
      lensesN++;
      const x = s.lenses.find((y) => y.name === l.name), at = `${who} ${l.name}`;
      const out = m.from === 'lens' ? (l.out ?? 0) / 1000 : 0, w1 = O.widthPer(m) * Math.max(1, (m.chip[0] / m.chip[1]) / (m.aspect[0] / m.aspect[1]));
      // A long lens has its optical centre far behind its glass: the allowance grows with the throw.
      ok(Math.abs(x.wide[1]) < Math.max(0.9, x.wide[0] * 0.2) && Math.abs(x.tele[1]) < Math.max(0.9, x.tele[0] * 0.2), `${at}: the light starts inside the machine, got ${x.wide[1].toFixed(2)} / ${x.tele[1].toFixed(2)} m`);
      for (const r of l.table ?? []) {
        rows++;
        for (const [end, d] of [['wide', r[1]], ['tele', r[2]]]) near(x[end][0] * r[0] * w1 + x[end][1] - out, d, Math.max(0.02, d * 0.01), `${at}: ${end} distance at size ${r[0]}`);
      }
      // The printed ratio holds at one size; across the table it may differ by the offset, never by more than a tenth.
      const mid = (l.table?.[Math.floor(l.table.length / 2)]?.[0] ?? 3 / w1) * w1;
      for (const [end, i] of [['wide', 0], ['tele', 1]]) near((x[end][0] * mid + x[end][1] - out) / mid, l.ratio[i] / Math.max(1, (m.chip[0] / m.chip[1]) / (m.aspect[0] / m.aspect[1])), l.ratio[i] * 0.1, `${at}: printed ratio (${end})`);
    }
  });
}
if (!bad) console.log(`✓ projector library: ${seen.size} models, ${lensesN} lenses, ${rows} printed distances recomputed`);

// 7 — the rig's edits: inside the lens, its models carried, one output on one machine, a bad file survived
let rig = O.addProjector(O.emptyRig(), 'a', 'A', () => 6);
ok(rig.models.length === 1 && rig.models[0].id === rz.id, 'a placed projector embeds its model');
near(rig.projectors[0].throwDist, 6 + O.throwLine(les, 0).b, 1e-3, 'the distance is measured from the front');
rig = O.patchProjector(rig, 'a', { zoom: 4, shift: [9, -9], outputId: 's1' });
ok(rig.projectors[0].zoom === 1 && rig.projectors[0].shift[0] === 0.24 && rig.projectors[0].shift[1] === -0.66, 'zoom and shift stop at the lens');
rig = O.patchProjector(O.addProjector(rig, 'b', 'B'), 'b', { outputId: 's1' });
ok(rig.projectors[0].outputId === undefined && rig.projectors[1].outputId === 's1', 'an output belongs to one projector');
rig = O.saveModel(rig, { id: 'mine', maker: '', name: 'Mine', chip: [1920, 1080], lenses: [{ ...les, id: 'x', shiftV: [0, 0.1] }] }, 'a');
ok(rig.projectors[0].modelId === 'mine' && rig.projectors[0].lensId === 'x' && rig.projectors[0].shift[1] === 0, 'a typed model is used and its limits applied');
ok(JSON.stringify(O.normalizeRig(JSON.parse(JSON.stringify(rig)))) === JSON.stringify(rig), 'save and open gives the same rig');
const empty = JSON.stringify(O.emptyRig());
for (const junk of [undefined, null, 5, { projectors: 3, models: [null, { id: 'q', lenses: [{}] }] }]) ok(JSON.stringify(O.normalizeRig(junk)) === empty, `junk file: ${JSON.stringify(junk)}`);
ok(O.normalizeRig({ projectors: rig.projectors, models: [] }).projectors.length === 2, 'a projector whose model is missing is kept');
ok(O.removeProjector(O.removeProjector(rig, 'a'), 'b').models.every((m) => m.custom), 'unused shipped models leave the file, typed ones stay');

// 8 — LIGHT, FOCUS, SHADER MATRIX (light.ts)
const L8 = O.toSpecs(O.LIBRARY_FILES.find((f) => f.maker === 'Vivitek')).find((m) => m.name === 'DU7299Z'), l8 = L8.lenses.find((l) => l.name === 'D86-1519');
const p8 = { id: 'p', name: 'p', modelId: L8.id, lensId: l8.id, position: { x: 1, y: 3, z: 6 }, rotation: { x: -12, y: 25, z: 3 }, zoom: 0.4, shift: [0.1, -0.3], mount: 'table', throwDist: 7, visible: true };
const beam8 = O.beamOf(L8, l8, p8, { left: 0.2, top: 0.1 });
// Lux summed over a slanted wall gives the lumens back.
{ const bare = O.beamOf(L8, l8, p8), N = 200, n = [0.3, 0.1, 0.94], k = Math.hypot(...n), nn = n.map((v) => v / k); let lm = 0;
  const hit = (u, v) => { const d = bare.ray(u, v), c = bare.from, t = -(c[0] * nn[0] + c[1] * nn[1] + (c[2] + 2) * nn[2]) / (d[0] * nn[0] + d[1] * nn[1] + d[2] * nn[2]); return [0, 1, 2].map((i) => c[i] + d[i] * t); };
  const sub = (a, b) => a.map((v, i) => v - b[i]), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) lm += bare.at(hit((i + .5) / N, (j + .5) / N), nn).lux * Math.hypot(...cross(sub(hit((i + 1) / N, j / N), hit(i / N, j / N)), sub(hit(i / N, (j + 1) / N), hit(i / N, j / N))));
  near(lm, L8.lumens, L8.lumens * 0.003, 'lux over a wall adds up to the lumens'); }
// The shaders see the same place and the same lux: beamMaterial.ts computes perMetre · cos · range / w³ from this matrix.
for (const gpu of [true, false]) for (const [u, v, r] of [[0.02, 0.9, 3], [0.5, 0.5, 7], [0.8, 0.1, 12]]) {
  const d = beam8.ray(u, v), q = [0, 1, 2].map((i) => beam8.from[i] + d[i] * r), m = O.beamMatrix(L8, l8, p8, gpu);
  const c = [0, 1, 2, 3].map((i) => m[i] * q[0] + m[4 + i] * q[1] + m[8 + i] * q[2] + m[12 + i]), at = beam8.at(q, [0, 0, 1]);
  near(c[0] / c[3] / 2 + 0.5, u, 1e-6, 'matrix: across'); near(0.5 - c[1] / c[3] / 2, v, 1e-6, 'matrix: down');
  near(beam8.perMetre * Math.abs(d[2]) * r / c[3] ** 3 * O.edgeShare(u, v, { left: 0.2, top: 0.1 }), at.lux, at.lux * 1e-6, 'the shader formula is the lux');
  ok(c[2] > (gpu ? 0 : -c[3]) && c[2] < c[3], 'the point is inside the depth range');
}
{ const front = [1, 3, 6].map((v, i) => v - O.rotationOf(p8.rotation)[i * 3 + 2] * (l8.out ?? 0.05) * 0.9), m = O.beamMatrix(L8, l8, p8, true);
  ok(m[2] * front[0] + m[6] * front[1] + m[10] * front[2] + m[14] < 0, 'a projector does not stand in its own light'); }
// Focus: the printed focal length, and the one the chip and the throw give, are one lens.
for (const f of O.LIBRARY_FILES) for (const m of f.models) for (const l of m.lenses) {
  if (l.fNumber) ok(l.fNumber[0] > 1 && l.fNumber[1] < 6 && l.fNumber[0] <= l.fNumber[1] && !!(l.focal || m.chipInch), `${m.name} ${l.name}: F-number ${l.fNumber}`);
  if (l.focal && m.chipInch) for (const i of [0, 1]) near(l.focal[i] / (m.chipInch * 25.4 * m.chip[0] / Math.hypot(...m.chip)) / l.ratio[i], 1, 0.1, `${f.maker} ${m.name} ${l.name}: focal length against chip and throw`);
}
{ const f = O.focusOf(L8, l8, { ...p8, focus: 6 }), { a, b } = O.throwLine(l8, p8.zoom);
  near(f.blur(6), 0, 1e-12, 'sharp at its focus');
  for (const d of [f.near, f.far]) near(f.blur(d), (d - b) / (a * 1920), 1e-9, 'at the ends of the sharp range the blur is one pixel');
  ok(f.near < 6 && f.far > 6, 'the focus lies in its range');
  // 24.9 mm at F2.17: an opening of 11.5 mm, so 3 m behind a 6 m focus a point is 5.7 mm wide.
  near(f.blur(9), 0.0057, 0.0003, 'blur by hand');
  ok(O.focusOf({ ...L8, chipInch: undefined }, { ...l8, focal: undefined }, p8) === null && O.focusOf(L8, { ...l8, fNumber: undefined }, p8) === null, 'no numbers on the sheet: no answer'); }
near(O.luminance(1000, 0.8), 254.65, 0.01, 'cd/m2 of a matt white wall');
let r8 = O.addPerson(O.patchLight(rig, { ambient: 20 }), 'who', 'Person 1');
r8 = O.patchProjector(r8, 'who', { position: { x: 1, y: 0, z: 2 }, rotation: { x: 9, y: 9, z: 9 } });
ok(r8.people[0].position.z === 2 && !('rotation' in r8.people[0]) && r8.light.reflectance === 0.8, 'the gizmo moves a person and leaves them upright');
ok(JSON.stringify(O.normalizeRig(JSON.parse(JSON.stringify(r8)))) === JSON.stringify(r8), 'people and light survive save and open');
ok(O.removeProjector(r8, 'who').people.length === 0, 'a person can be removed');
ok(O.scaleTop(437) === 500 && O.scaleTop(1000) === 1000 && O.scaleTop(0) === 100, 'the scale ends on a round number');

// ── a picture on a model (packages/projection/src/wrap.ts, services/pictureFit.ts) ──
{ const put = (id, x, more) => ({ ...p8, id, name: id, visible: true, position: { x, y: 2, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, shift: [0, 0], ...more }), q = (p) => ({ p, model: L8, lens: l8 });
  const a = put('a', 0), b = put('b', 0.05), c = put('c', 3);
  ok(JSON.stringify(O.stacks([a, b, c].map(q))) === '[0,0,1]', `two machines on one picture are a stack, the neighbour is not: ${JSON.stringify(O.stacks([a, b, c].map(q)))}`);
  ok(JSON.stringify(O.stacks([c, a, b].map(q))) === '[0,1,1]', 'whatever their order');
  const w = { projectors: [a, c], models: [{ ...L8, lenses: [l8] }] }; w.models[0].id = a.modelId; w.models[0].lenses[0] = { ...l8, id: a.lensId };
  const got = O.wrapPictures(w, 'house', 'pic', (o) => ({ distance: 5, id: o[0] < 1 ? 'house' : 'tree' })), [a2, c2] = got.rig.projectors;
  ok(got.fitted === 1 && got.others.join() === 'c' && a2.wrap.surfaceId === 'pic' && !c2.wrap, 'only who reaches the model gets its picture');
  ok(!O.movedSince(a2) && O.wrapState(got.rig).moved.length === 0, 'just fitted: not moved');
  const far = { ...a2, position: { ...a2.position, x: 0.5 } };
  ok(O.movedSince(far) && O.asFitted(far).position.x === 0 && far.position.x === 0.5, 'moved: known, and its picture stays as it was fitted');
  ok(!O.movedSince({ ...a2, name: 'other', throwDist: 9, focus: 3 }), 'a name or the focus is no move');
  ok(JSON.stringify(O.normalizeRig(JSON.parse(JSON.stringify(got.rig)))) === JSON.stringify(got.rig), 'the fit survives save and open');
}

if (bad) { console.error(`\n${bad} of ${n} projector optics checks failed`); process.exit(1); }
console.log(`✓ projector optics: ${n} checks`);
