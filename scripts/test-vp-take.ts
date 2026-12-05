// UX6 — a recorded take as post reads it (plugins/virtual-production/src/vpTakeFile.ts):
//   1. the CSV has its units stated, one row per sample, the world pose as pan / tilt / roll in the operator's signs (the
//      same as the inspector), the quaternion, and the raw FreeD packet untouched;
//   2. the summary: samples, length, cameras, timecode in → out, complete;
//   3. a take the engine never finished (no end line, a torn last line) is read as far as it goes, and says so;
//   4. file names: what every file system accepts, readable, never empty.
//
//   npm run test:vp-take
import { takeCsv, takeFileName } from '../plugins/virtual-production/src/vpTakeFile';
import { quatFromPanTiltRoll } from '../plugins/virtual-production/src/vpPlace';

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

console.log(fails ? `\n${fails} FAILED` : '\nall ok');
process.exit(fails ? 1 : 0);
