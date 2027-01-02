// A room of screens with its projectors, from its size → an .artlux project.   node scripts/plan-room.cjs --help
//
// The arithmetic is shared/projectionPlan.ts, the same that the app's assistant answers from. This script chooses nothing silently:
// it prints the candidates, what it took, and what every beam does in the finished room.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const ROOT = path.resolve(__dirname, '..');
function load() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'artlux-room-')), out = path.join(dir, 'o.cjs');
  const contents = ['projectionPlan', 'projectionLight', 'projectorModels', 'projectorOptics'].map((f) => `export * from ${JSON.stringify(path.join(ROOT, 'shared', f).replace(/\\/g, '/'))};`).join('\n');
  require('esbuild').buildSync({ stdin: { contents, resolveDir: ROOT, loader: 'ts' }, bundle: true, platform: 'node', format: 'cjs', outfile: out, logLevel: 'error' });
  const m = require(out); fs.rmSync(dir, { recursive: true, force: true }); return m;
}
const HELP = `node scripts/plan-room.cjs --width 10 --depth 10 --height 4 [options]
  --no-floor             walls only
  --model NAME --lens NAME   take this machine (default: the first candidate)
  --lux 300 --pixel 4    at least this much light of one machine on white, at most this pixel in mm
  --lens-height 4.25     height of the wall machines' lenses (default: wall height + 0.25)
  --film FILE            the film, a path beside the project: the room unfolded, as the report lays it out
  --shader FILE          instead of a film: a shader that draws the same layout (examples/immersive-room/room.frag)
  --out FILE             write the project; without it only the report`;

function main() {
  const a = process.argv.slice(2), has = (k) => a.includes(`--${k}`), str = (k, d) => (has(k) ? a[a.indexOf(`--${k}`) + 1] : d), num = (k, d) => { const v = Number(str(k, d)); if (!Number.isFinite(v)) throw new Error(`--${k} needs a number`); return v; };
  if (has('help') || !a.length) { console.log(HELP); return; }
  const O = load(), room = { width: num('width', 10), depth: num('depth', 10), height: num('height', 4), floor: !has('no-floor') };
  const wallY = num('lens-height', room.height + 0.25), minLux = num('lux', 300), maxPixelMm = num('pixel', 4);
  const same = (x, y) => x.toLowerCase().replace(/[^a-z0-9]/g, '') === y.toLowerCase().replace(/[^a-z0-9]/g, '');
  let models = O.SHIPPED_PROJECTORS;
  if (str('model')) { models = models.filter((m) => same(m.name, str('model'))); if (!models.length) throw new Error(`The library has no ${str('model')}`); }
  if (str('lens')) { models = models.map((m) => ({ ...m, lenses: m.lenses.filter((l) => same(l.name, str('lens'))) })).filter((m) => m.lenses.length); if (!models.length) throw new Error(`No such lens: ${str('lens')}`); }
  const best = O.bestRoom(models, room, wallY, { minLux, maxPixelMm });
  if (!best) throw new Error(`No machine and lens lights this room with one setting, hung from ${wallY} m. Allow less light, larger pixels or another height.`);
  console.log(`Candidates, one setting for everything (${best.others.length}):`);
  for (const { setup: s, total } of best.others.slice(0, 8)) console.log(`  ${total} x ${s.model.maker} ${s.model.name}, ${s.model.lumens} lm, ${s.lens.name}: from ${s.distance.toFixed(2)} m, ${Math.round(s.lux)} lux, pixel ${s.pixelMm.toFixed(2)} mm`);
  const { setup: s, total, plan, report, faults } = best;
  const outputs = plan.tiles.map((t) => ({ surfaceId: t.id, name: t.name, enabled: false, displayId: null, cornerPin: { tl: [0, 0], tr: [1, 0], br: [1, 1], bl: [0, 1] }, warp: null, gamma: 1, softEdge: { ...t.edge, gamma: 2.2 } }));
  const rig = { projectors: plan.projectors, models: plan.machines };
  console.log(`\nTaken: ${total} x ${s.model.maker} ${s.model.name} with ${s.lens.name}. The hung machines need ${plan.ceiling.toFixed(2)} m of free height.`);
  for (const x of report.screens) console.log(`  ${x.name}: ${(x.covered * 100).toFixed(1)} % lit, lux ${Math.round(x.lux.min)} to ${Math.round(x.lux.max)}, pixel ${x.pixelMm.min.toFixed(2)} to ${x.pixelMm.max.toFixed(2)} mm, stretch ${x.stretch.toFixed(3)}, up to ${x.layers} machines on a point${x.clearFrom ? `, no shadow of a person beyond ${x.clearFrom.toFixed(1)} m from it` : ''}`);
  for (const m of report.machines) console.log(`  ${m.name}: picture ${m.picture.map((v) => v.toFixed(2)).join(' x ')} m from ${m.throwDist} m, shift ${m.shiftUsed.map((v) => `${Math.round(v * 100)} %`).join(' / ')} of its limit${m.blockedBy.length ? `, BLOCKED by ${m.blockedBy.map((b) => `${b.name} ${(b.share * 100).toFixed(1)} %`).join(', ')}` : ''}`);
  for (const t of report.touching) console.log(`  TOO CLOSE: ${t.join(' and ')}`);
  const perMetre = Math.floor(3840 / plan.film[0]), size = plan.film.map((v) => Math.round((v * perMetre) / 2) * 2);
  console.log(`  The film is the room unfolded: ${plan.film.map((v) => v.toFixed(2)).join(' x ')} m, for example ${size.join(' x ')} pixels. Its parts, in shares of the film:`);
  for (const f of plan.pictures) console.log(`    ${f.name}: x ${f.map.x.toFixed(4)}, y ${f.map.y.toFixed(4)}, ${f.map.w.toFixed(4)} x ${f.map.h.toFixed(4)}; the surface itself begins ${((f.w - f.screen[0]) / 2).toFixed(2)} m in from left and right and ${((f.h - f.screen[1]) / 2).toFixed(2)} m from top and bottom`);
  if (faults.length) { console.log(`\nFaults, so nothing was written:\n${faults.map((f) => `  ${f}`).join('\n')}`); process.exitCode = 1; return; }
  const glsl = str('shader') ? fs.readFileSync(str('shader'), 'utf8') : null, film = glsl ? undefined : str('film');
  if (!str('out')) return;

  const r6 = (v) => Math.round(v * 1e6) / 1e6;
  const surfaces = [{ id: 'srf_film', name: glsl ? 'Shader' : 'Film', x: 0.02, y: 0.02, width: 0.5, height: r6((0.5 * plan.film[1]) / plan.film[0]), rotation: 0, zIndex: 0, content: glsl ? { type: 'SHADER', shaderId: 'plasma', shaderSource: glsl, shaderRes: 1440, opacity: 1 } : film ? { type: 'VIDEO', url: film, opacity: 1 } : { type: 'NONE' } },
    ...plan.tiles.map((t, i) => { const c = O.filmRect(plan, t); return { id: t.id, name: t.name, x: 0.02 + (i % 5) * 0.195, y: 0.4 + Math.floor(i / 5) * 0.2, width: 0.18, height: 0.18, rotation: 0, zIndex: i + 1, content: { type: 'SLICE', sliceOf: 'srf_film', sliceRect: { x: r6(c.x), y: r6(c.y), w: r6(c.w), h: r6(c.h) }, opacity: 1 } }; })];
  const far = Math.max(room.width, room.depth);
  const project = {
    version: '1.2', timestamp: '2027-01-02T00:00:00.000Z', globalBrightness: 1, surfaces, fixtures: [], controllers: [], groups: [], scenes: [], cueBanks: [], schedule: [],
    assets: film ? [{ id: 'asset_film', name: path.parse(film).name, type: 'video', path: film }] : [],
    scene3D: { models: plan.models, lightIntensity: 1, environment: true, exposure: 1, gridVisible: false, trackingViz: false, trackingZones: [], views: [
      { id: 'view_above', name: 'The whole room', kind: 'persp', position: [far * 0.55, far * 1.15, far * 1.05], target: [0, 1, 0] },
      { id: 'view_inside', name: 'A visitor', kind: 'persp', position: [far * 0.32, 1.7, far * 0.4], target: [-far * 0.12, 1.5, -far * 0.3] }] },
    timeline: { layers: [], clips: [], duration: 20, fps: 30, markers: [], inPoint: null, outPoint: null, loop: true, automation: [] },
    projectorOutputs: outputs, projectorRig: rig, projectorFpsCap: 0, projectorBrightness: 1,
  };
  fs.writeFileSync(str('out'), `${JSON.stringify(project, null, 2)}\n`);
  console.log(`\nWritten: ${str('out')}`);
}
if (require.main === module) { try { main(); } catch (e) { console.error(e.message); process.exitCode = 1; } } else module.exports = { load };
