// UX6 — a recorded take as post reads it (plugins/virtual-production/src/vpTakeFile.ts):
//   1. the CSV has its units stated, one row per sample, the world pose as pan / tilt / roll in the operator's signs (the
//      same as the inspector), the quaternion, and the raw FreeD packet untouched;
//   2. the summary: samples, length, cameras, timecode in → out, complete;
//   3. a take the engine never finished (no end line, a torn last line) is read as far as it goes, and says so;
//   4. file names: what every file system accepts, readable, never empty;
//   5. OpenTrackIO (vpOpenTrackIO.ts): Z up, + pan = LEFT — proven on the camera's own forward / up vectors, not on
//      Euler angles; timing, timecode + sub-frame, static every ~2 s, one sourceId per camera, sampleIds unique.
//      With OTIO_SCHEMA=<path to the official schema.json> (and ajv installed) every sample is validated against it.
//
//   npm run test:vp-take
import { takeCsv, takeFileName } from '../plugins/virtual-production/src/vpTakeFile';
import { quatFromPanTiltRoll } from '../plugins/virtual-production/src/vpPlace';
import { takeOpenTrackIO, otioRotation, otioTranslation, rational } from '../plugins/virtual-production/src/vpOpenTrackIO';

let fails = 0;
const check = (ok: boolean, what: string, detail = ''): void => { if (!ok) fails++; console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${what}${detail ? ` — ${detail}` : ''}`); };

const q = quatFromPanTiltRoll(30, -10, 5);
const line = (t: number, tc: string | null, pan: number) => JSON.stringify({ cam: 'cam1', t, tc, tcf: tc ? 0.25 : null,
  raw: { pan, tilt: -10, roll: 5, x: 1000, y: 1500, z: 2000, zoom: 1234, focus: 567, user: 0 }, pos: [1, 1.5, -2], quat: q });
const file = [
  JSON.stringify({ type: 'artluxVpTake', version: 1, started: 1765000000000, cams: ['cam1'], ltc: null, meta: { name: 'Stage A T1' } }),
  line(0, '10:00:00:00', 30), line(0.04, '10:00:00:01', 30), line(0.08, '10:00:00:02', 30),
  JSON.stringify({ type: 'end', samples: 3, secs: 0.08 }),
].join('\n');

console.log('1. the CSV');
const { csv, summary } = takeCsv(file);
const rows = csv.trim().split('\n');
check(rows[0].startsWith('# ArtLux VP take. Units: metres') && rows[1].startsWith('#'), 'the units and conventions are stated at the top');
const cols = rows[2].split(',');
check(cols[0] === 'cam' && cols.includes('pan_deg') && cols.includes('qw') && cols.includes('raw_zoom'), 'a header row with the columns', rows[2]);
check(rows.length === 3 + 3, 'one row per sample', String(rows.length - 3));
const r1 = Object.fromEntries(cols.map((c, i) => [c, rows[3].split(',')[i]]));
check(Math.abs(Number(r1.pan_deg) - 30) < 1e-3 && Math.abs(Number(r1.tilt_deg) + 10) < 1e-3 && Math.abs(Number(r1.roll_deg) - 5) < 1e-3, 'pan / tilt / roll in the operator’s signs (the inspector’s)', `${r1.pan_deg} ${r1.tilt_deg} ${r1.roll_deg}`);
check(r1.x_m === '1' && r1.y_m === '1.5' && r1.z_m === '-2', 'the position in metres', `${r1.x_m} ${r1.y_m} ${r1.z_m}`);
check(r1.tc === '10:00:00:00' && r1.tc_frac === '0.25', 'the timecode and how far into its frame');
check(r1.raw_x_mm === '1000' && r1.raw_zoom === '1234', 'the raw FreeD packet untouched');

console.log('2. the summary');
check(summary.samples === 3 && Math.abs(summary.secs - 0.08) < 1e-9 && summary.cams.join() === 'cam1', 'samples, length, cameras', JSON.stringify(summary));
check(summary.tcIn === '10:00:00:00' && summary.tcOut === '10:00:00:02' && summary.complete && summary.started === 1765000000000, 'timecode in → out, complete, started');

console.log('3. a take the engine never finished');
const torn = file.split('\n').slice(0, 3).join('\n') + '\n{"cam":"cam1","t":0.1';
const p = takeCsv(torn);
check(p.summary.samples === 2 && !p.summary.complete, 'read as far as it goes, and not complete', JSON.stringify(p.summary));

console.log('4. file names');
check(takeFileName('Stage A T3') === 'Stage_A_T3', 'spaces become underscores', takeFileName('Stage A T3'));
check(takeFileName('Plateau é/1: "x"') === 'Plateau_e1_x', 'accents and reserved characters go', takeFileName('Plateau é/1: "x"'));
check(takeFileName('///') === 'take', 'never empty');

console.log('5. OpenTrackIO');
{
  const D2R = Math.PI / 180;
  // OpenTrackIO's own rotation, R = Rz(pan)·Rx(tilt)·Ry(roll), applied to its rest axes (forward +Y, up +Z).
  const otioApply = (r: { pan: number; tilt: number; roll: number }, v: [number, number, number]): [number, number, number] => {
    const rot = (axis: 0 | 1 | 2, a: number, [x, y, z]: [number, number, number]): [number, number, number] => {
      const c = Math.cos(a * D2R), s = Math.sin(a * D2R);
      return axis === 2 ? [c * x - s * y, s * x + c * y, z] : axis === 0 ? [x, c * y - s * z, s * y + c * z] : [c * x + s * z, y, -s * x + c * z];
    };
    return rot(2, r.pan, rot(0, r.tilt, rot(1, r.roll, v)));
  };
  // ArtLux's: the quaternion applied to its rest axes (forward −Z, up +Y), then carried to Z-up (x, −z, y).
  const artluxApply = (q: number[], v: [number, number, number]): [number, number, number] => {
    const [x, y, z, w] = q, [vx, vy, vz] = v;
    const tx = 2 * (y * vz - z * vy), ty = 2 * (z * vx - x * vz), tz = 2 * (x * vy - y * vx);
    const o = [vx + w * tx + (y * tz - z * ty), vy + w * ty + (z * tx - x * tz), vz + w * tz + (x * ty - y * tx)];
    return [o[0], -o[2], o[1]];
  };
  const near = (a: number[], b: number[], e = 1e-3): boolean => a.every((x, i) => Math.abs(x - b[i]) < e);
  const r30 = otioRotation(quatFromPanTiltRoll(30, 0, 0));
  check(Math.abs(r30.pan + 30) < 1e-3 && Math.abs(r30.tilt) < 1e-3 && Math.abs(r30.roll) < 1e-3, 'ArtLux pan +30 (right) is OpenTrackIO pan −30 (+ = left, the spec’s “X to Y”)', JSON.stringify(r30));
  const f30 = otioApply(r30, [0, 1, 0]);
  check(f30[0] > 0.49 && f30[1] > 0.86, '… and the lens really looks to camera-right (+X) in OpenTrackIO’s frame', f30.map((x) => x.toFixed(3)).join(' '));
  const rt = otioRotation(quatFromPanTiltRoll(0, 20, 0)), ft = otioApply(rt, [0, 1, 0]);
  check(Math.abs(rt.tilt - 20) < 1e-3 && ft[2] > 0.34, '+ tilt looks UP in both', `${rt.tilt} ${ft.map((x) => x.toFixed(3)).join(' ')}`);
  const rr = otioRotation(quatFromPanTiltRoll(0, 0, 15)), ur = otioApply(rr, [0, 0, 1]);
  check(Math.abs(rr.roll - 15) < 1e-3 && ur[0] > 0.25, '+ roll is clockwise from behind in both (the top goes right)', `${rr.roll} ${ur.map((x) => x.toFixed(3)).join(' ')}`);
  let worst = 0;
  for (const [p, t, r] of [[30, -10, 5], [-120, 45, -30], [170, -80, 60], [0, 89.5, 10], [45, 0, 179]]) {
    const q2 = quatFromPanTiltRoll(p, t, r), o = otioRotation(q2);
    for (const v of [[0, 1, 0], [0, 0, 1], [1, 0, 0]] as [number, number, number][]) {
      // The same rest axis in ArtLux's frame is Cᵀ·v (OpenTrackIO forward +Y = ArtLux −Z, up +Z = ArtLux +Y).
      const a = otioApply(o, v), b = artluxApply(q2, [v[0], v[2], -v[1]]);
      worst = Math.max(worst, ...a.map((x, i) => Math.abs(x - b[i])));
    }
  }
  check(worst < 1e-3, 'any pose: OpenTrackIO’s pan / tilt / roll rebuild the same camera (forward, up, right) as ArtLux’s quaternion', `worst ${worst.toExponential(1)}`);
  check(near(Object.values(otioTranslation([1, 1.5, -2])), [1, 2, 1.5]), 'position (x, y, z) Y-up → (x, −z, y) Z-up, metres', JSON.stringify(otioTranslation([1, 1.5, -2])));
  check(JSON.stringify(rational(50)) === '{"num":50,"denom":1}' && JSON.stringify(rational(29.97)) === '{"num":30000,"denom":1001}', 'rates as rationals (29.97 = 30000/1001)');

  // A two-camera take, 50 Hz tracking on 25 fps LTC, 3 s long.
  let u = 0;
  const uuid = (): string => `00000000-0000-4000-8000-${(u++).toString(16).padStart(12, '0')}`;
  const L: string[] = [JSON.stringify({ type: 'artluxVpTake', version: 1, started: 1765000000000, cams: ['camA', 'camB'], ltc: { locked: true, fps: 25, df: false },
    meta: { name: 'Stage A T1', cameras: [{ id: 'camA', name: 'Camera A', fovDeg: 40, sensor: { widthMm: 36, heightMm: 24, resolution: [3840, 2160] } }, { id: 'camB', name: 'Camera B', fovDeg: 60 }] } })];
  for (let i = 0; i < 150; i++) {
    const t = i * 0.02, fr = Math.floor(t * 25);
    const tc = `10:00:${String(Math.floor(fr / 25)).padStart(2, '0')}:${String(fr % 25).padStart(2, '0')}`;
    for (const cam of ['camA', 'camB']) L.push(JSON.stringify({ cam, t, tc, tcf: (t * 25) % 1, raw: { pan: 30, tilt: 0, roll: 0, x: 0, y: 0, z: 0, zoom: 1000 + i, focus: 500, user: 0 }, pos: [1, 1.5, -2], quat: quatFromPanTiltRoll(30, 0, 0) }));
  }
  L.push(JSON.stringify({ type: 'end', samples: 300, secs: 2.98 }));
  const out = takeOpenTrackIO(L.join('\n') + '\n{"cam":"camA","t":3', { uuid });
  const S = out.text.trim().split('\n').map((x) => JSON.parse(x));
  check(out.samples === 300 && S.length === 300, 'one OpenTrackIO sample per recorded sample (the torn last line skipped)', String(S.length));
  check(S.every((s) => s.protocol.name === 'OpenTrackIO' && s.protocol.version.join('.') === '1.0.1'), 'protocol OpenTrackIO 1.0.1 on every sample');
  const A = S.filter((s) => s.sourceNumber === 1), B = S.filter((s) => s.sourceNumber === 2);
  check(A.length === 150 && B.length === 150 && new Set(A.map((s) => s.sourceId)).size === 1 && A[0].sourceId !== B[0].sourceId, 'one sourceId + sourceNumber per camera');
  check(new Set(S.map((s) => s.sampleId)).size === 300 && S.every((s) => /^urn:uuid:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(s.sampleId)), 'every sampleId unique, urn:uuid form');
  check(A.every((s, i) => s.timing.sequenceNumber === i), 'sequenceNumber counts each camera’s samples');
  check(JSON.stringify(A[5].timing.sampleRate) === '{"num":50,"denom":1}' && A[5].timing.mode === 'external', 'sampleRate measured (50/1), mode external', JSON.stringify(A[5].timing));
  const tc0 = A[0].timing.timecode, tc1 = A[1].timing.timecode, tc2 = A[2].timing.timecode;
  check(tc0.frames === 0 && tc0.subFrame === 0 && tc1.frames === 0 && tc1.subFrame === 1 && tc2.frames === 1 && tc2.subFrame === 0 && JSON.stringify(tc0.frameRate) === '{"num":25,"denom":1}',
    'timecode at 25/1 with the sub-frame (two 50 Hz samples per frame)', JSON.stringify([tc0, tc1, tc2]));
  check(A[1].timing.recordedTimestamp.seconds === 1765000000 && A[1].timing.recordedTimestamp.nanoseconds === 20_000_000, 'recordedTimestamp = the arrival wall clock', JSON.stringify(A[1].timing.recordedTimestamp));
  check(A[0].transforms[0].rotation.pan === -30 && A[0].transforms[0].translation.y === 2 && A[0].tracker.slate === 'Stage A T1' && A[0].tracker.recording === true, 'transform, tracker slate = the take’s name');
  check(A[3].lens.rawEncoders.zoom === 1003 && Math.abs(A[3].lens.pinholeFocalLength - 49.4542) < 1e-3, 'raw encoders + the focal length rendered with (36 mm sensor at 40°)', JSON.stringify(A[3].lens));
  const st = A.filter((s) => s.static);
  check(st.length === 2 && st[0] === A[0] && A[100].static && st[0].static.camera.label === 'Camera A' && st[0].static.camera.activeSensorResolution.width === 3840 && st[0].static.duration.num === 2980,
    'static on the first sample and every 2 s (label, sensor, duration)', `${st.length} statics`);
  check(!B[0].static.camera.activeSensorPhysicalDimensions && B[0].static.camera.label === 'Camera B', 'a camera without a sensor leaves the sensor out (never zeros)');

  const schemaPath = process.env.OTIO_SCHEMA;
  if (schemaPath) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const Ajv = require('ajv/dist/2020').default; const ajv = new Ajv({ strict: false });
    const validate = ajv.compile(JSON.parse(require('fs').readFileSync(schemaPath, 'utf-8')));
    const bad = S.filter((s) => !validate(s));
    check(bad.length === 0, 'every sample is valid against the official OpenTrackIO schema', bad.length ? JSON.stringify(validate.errors) : `${S.length} valid`);
  } else console.log('  (skip) schema validation — set OTIO_SCHEMA to the official schema.json');
}

console.log(fails ? `\n${fails} FAILED` : '\nall ok');
process.exit(fails ? 1 : 0);
