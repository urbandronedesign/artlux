// Does shared/projectorOptics.ts reproduce the maker's own distance table, and does a placed projector become the
// right K and pose?   node scripts/test-projector-optics.cjs
//
// Pure arithmetic, about a second. A wrong sign here throws nothing and draws a plausible cone; it is found on the wall.

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const WORK = fs.mkdtempSync(path.join(os.tmpdir(), 'artlux-optics-'));
const entry = path.join(WORK, 'entry.ts'), bundle = path.join(WORK, 'bundle.cjs');
fs.writeFileSync(entry, ['shared/projectorOptics', 'shared/projectorLibrary', 'shared/projectorModels', 'src/renderer/services/projectorRig'].map((f) => `export * from ${JSON.stringify(path.join(ROOT, f).replace(/\\/g, '/'))};`).join('\n'), 'utf8');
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

if (bad) { console.error(`\n${bad} of ${n} projector optics checks failed`); process.exit(1); }
console.log(`✓ projector optics: ${n} checks`);
