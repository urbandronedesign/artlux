// Does packages/projection/src/plan.ts light a room evenly and without distortion, and does it see what is wrong with a rig?
//   node scripts/test-projection-plan.cjs      Pure arithmetic, a few seconds.
const { load } = require('./plan-room.cjs');
const O = load();
let bad = 0, n = 0;
const ok = (c, what) => { n++; if (!c) { bad++; console.error(`✗ ${what}`); } };
const near = (a, b, tol, what) => ok(Math.abs(a - b) <= tol, `${what}: ${a} ≠ ${b} (±${tol})`);

// ── rooms of other shapes: every surface lit, one pixel size, no distortion, nothing in the way ──
for (const [width, depth, height] of [[10, 10, 4], [12, 10, 4], [10, 13, 3.6], [9, 9, 3.5]]) {
  const name = `${width} x ${depth} x ${height}`, best = O.bestRoom(O.SHIPPED_PROJECTORS, { width, depth, height }, height + 0.25, { minLux: 200, maxPixelMm: 5 });
  ok(best, `${name}: a way is found`); if (!best) continue;
  const { plan, report: rep } = best, px = rep.screens.map((s) => s.pixelMm);
  ok(!best.faults.length, `${name}: ${best.faults.slice(0, 4).join('; ')}`);
  ok(plan.projectors.length === best.total, `${name}: as many machines as were counted`);
  ok(rep.screens.length === 5 && rep.screens.every((s) => s.covered === 1), `${name}: every surface is lit: ${rep.screens.map((s) => s.covered)}`);
  ok(Math.max(...px.map((p) => p.max)) / Math.min(...px.map((p) => p.min)) < 1.001, `${name}: one pixel size on walls and floor`);
  ok(rep.screens.every((s) => s.stretch < 1.001), `${name}: a pixel is a square everywhere`);
  ok(rep.screens.every((s) => s.lux.max / s.lux.min < 1.005), `${name}: soft edges add up to even light: ${rep.screens.map((s) => (s.lux.max / s.lux.min).toFixed(3))}`);
  ok(!rep.touching.length && rep.machines.every((m) => !m.blockedBy.length), `${name}: nothing touches or blocks: ${rep.touching.join(' | ')} ${rep.machines.flatMap((m) => m.blockedBy.map((b) => `${b.name} in ${m.name}`)).join(' | ')}`);
  // The film: a metre is the same number of pixels on every side, and the sides do not lie on each other.
  for (const f of plan.pictures) { near((f.map.w * plan.film[0]) / f.w, 1, 1e-9, `${name}: scale of ${f.name}, across`); near((f.map.h * plan.film[1]) / f.h, 1, 1e-9, `${name}: scale of ${f.name}, up`); }
  plan.pictures.forEach((a, i) => plan.pictures.slice(i + 1).forEach((b) => ok(a.map.x + a.map.w <= b.map.x + 1e-9 || b.map.x + b.map.w <= a.map.x + 1e-9 || a.map.y + a.map.h <= b.map.y + 1e-9 || b.map.y + b.map.h <= a.map.y + 1e-9, `${name}: ${a.name} and ${b.name} share a part of the film`)));
  // Each output plays the part of the film that belongs where its light falls.
  for (const t of plan.tiles) {
    const p = plan.projectors.find((x) => x.outputId === t.id), pic = plan.pictures.find((f) => f.side === t.side), scr = plan.models.find((m) => m.id === `scr_${t.side}`), lens = plan.machines[0].lenses.find((l) => l.id === p.lensId);
    const beam = O.beamOf(plan.machines[0], lens, p), d = beam.ray(0.5, 0.5), nrm = t.side === 'floor' ? [0, 1, 0] : [Math.sin((scr.rotation.y * Math.PI) / 180), 0, Math.cos((scr.rotation.y * Math.PI) / 180)];
    const c = [scr.position.x, scr.position.y, scr.position.z], k = nrm.reduce((s, v, i) => s + v * (c[i] - beam.from[i]), 0) / nrm.reduce((s, v, i) => s + v * d[i], 0), q = d.map((v, i) => beam.from[i] + v * k - c[i]);
    const right = t.side === 'floor' ? [1, 0, 0] : [nrm[2], 0, -nrm[0]], up = t.side === 'floor' ? [0, 0, -1] : [0, 1, 0], dot = (a) => a.reduce((s, v, i) => s + v * q[i], 0);
    near(dot(right), (t.rect.x + t.rect.w / 2 - 0.5) * pic.w, 0.003, `${name}: ${t.name} lands where its film is, across`); near(dot(up), (0.5 - t.rect.y - t.rect.h / 2) * pic.h, 0.003, `${name}: ${t.name}, up`);
  }
}

// ── the light: lumens in, lumens out; a slant is seen ──
{
  const m = O.SHIPPED_PROJECTORS.find((x) => x.name === 'EB-PU2010B'), lens = m.lenses.find((l) => l.name.includes('ELPLU04')), zoom = 1;
  const wall = (rot) => ({ id: 'w', name: 'Wall', kind: 'plane', path: '', position: { x: 0, y: 0, z: -5 }, rotation: { x: 0, y: rot, z: 0 }, scale: 1, scaleXYZ: [18 / (16 / 9), 18, 1], visible: true });
  const rig = (o = {}) => ({ models: [m], projectors: [{ id: 'p', name: 'P', modelId: m.id, lensId: lens.id, mount: 'table', visible: true, zoom, throwDist: 5, shift: [0, 0], position: { x: 0, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, ...o }] });
  // Finer than the report's cells, whose edge alone is worth 2 %.
  const arrives = (deg) => { const p = rig().projectors[0], beam = O.beamOf(m, lens, p), c = Math.cos((deg * Math.PI) / 180), s = Math.sin((deg * Math.PI) / 180), step = 0.02; let sum = 0; for (let x = -12; x < 12; x += step) for (let y = -6; y < 6; y += step) sum += (beam.at([x * c, y, -5 - x * s], [s, 0, c])?.lux ?? 0) * step * step; return sum; };
  for (const a of [0, 30]) { const r = O.reportRig([wall(a)], rig()).screens[0]; near(arrives(a) / m.lumens, 1, 0.005, `all lumens arrive on a wall at ${a} degrees`); if (!a) near(r.stretch, 1, 1e-6, 'straight on: square pixels'); else ok(r.stretch > 1.15 && r.pixelMm.max > r.pixelMm.min * 1.2, `a slant is seen: ${r.stretch}`); }
}
// The two example projects are one rig with two contents, and the shader in the project is the file beside it.
{
  const fs = require('node:fs'), dir = `${__dirname}/../examples/immersive-room/`, a = JSON.parse(fs.readFileSync(`${dir}immersive-room.artlux`, 'utf8')), b = JSON.parse(fs.readFileSync(`${dir}immersive-room-shader.artlux`, 'utf8'));
  ok(JSON.stringify(a.projectorRig) === JSON.stringify(b.projectorRig) && JSON.stringify(a.surfaces.slice(1)) === JSON.stringify(b.surfaces.slice(1)), 'both rooms have the same rig and the same slices');
  ok(b.surfaces[0].content.shaderSource.replace(/\r/g, '') === fs.readFileSync(`${dir}room.frag`, 'utf8').replace(/\r/g, ''), 'the shader of the project is room.frag');
}
console.log(bad ? `${bad} of ${n} FAILED` : `projection plan OK (${n} checks)`); process.exit(bad ? 1 : 0);
