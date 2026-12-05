// UX6 — A RECORDED TAKE AS POST READS IT. The engine writes `.vptake.jsonl` (engine vptake.rs: a header, one line per
// tracking sample, an end line); at stop the VP main half writes a `.csv` beside it from this — one row per sample, the
// columns a match-move or a 3D package imports without a script. Pure (no fs, no electron): test:vp-take runs it.
//
// THE CSV'S COORDINATES ARE ARTLUX'S, stated in its header comment: metres, Y up, the camera looking down −Z; rotation as
// pan / tilt / roll in degrees, applied Y-X-Z (pan about Y, tilt about X, roll about Z), positive pan to the RIGHT and
// positive roll CLOCKWISE seen from behind the camera — the camera operator's signs, the inspector's (vpPlace.ts). The
// quaternion is there too, for a tool that takes one. The raw FreeD packet is kept in its own columns (degrees,
// millimetres, encoder counts), so nothing is lost to ArtLux's stage / nodal / axis choices.

import { panTiltRollFromQuat } from './vpPlace';

export interface TakeSummary {
  samples: number;
  secs: number;
  cams: string[];
  /** First / last timecode over all cameras (null without a locked LTC input). */
  tcIn: string | null;
  tcOut: string | null;
  started: number | null;
  /** True when the file has its end line (the engine stopped it cleanly). */
  complete: boolean;
}

const COLS = ['cam', 't', 'tc', 'tc_frac', 'x_m', 'y_m', 'z_m', 'pan_deg', 'tilt_deg', 'roll_deg', 'qx', 'qy', 'qz', 'qw',
  'raw_pan', 'raw_tilt', 'raw_roll', 'raw_x_mm', 'raw_y_mm', 'raw_z_mm', 'raw_zoom', 'raw_focus', 'raw_user'];

const num = (x: unknown, d = 6): string => (typeof x === 'number' && Number.isFinite(x) ? String(Math.round(x * 10 ** d) / 10 ** d) : '');
const cell = (s: unknown): string => { const t = s == null ? '' : String(s); return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };

/** The CSV and the summary of a take file's text (a partial file — no end line — is read as far as it goes). */
export function takeCsv(jsonl: string): { csv: string; summary: TakeSummary } {
  const rows: string[] = [];
  const cams = new Set<string>();
  let samples = 0, secs = 0, started: number | null = null, complete = false;
  let tcIn: string | null = null, tcOut: string | null = null;
  for (const line of jsonl.split(/\r?\n/)) {
    if (!line.trim()) continue;
    let o: Record<string, unknown>;
    try { o = JSON.parse(line) as Record<string, unknown>; } catch { continue; }   // a torn last line of a crashed take
    if (o.type === 'artluxVpTake') { started = typeof o.started === 'number' ? o.started : null; continue; }
    if (o.type === 'end') { complete = true; continue; }
    if (typeof o.cam !== 'string') continue;
    const pos = (o.pos as number[]) ?? [], q = (o.quat as [number, number, number, number]) ?? [0, 0, 0, 1];
    const [pan, tilt, roll] = panTiltRollFromQuat(q);
    const raw = (o.raw ?? {}) as Record<string, unknown>;
    rows.push([cell(o.cam), num(o.t), cell(o.tc ?? ''), num(o.tcf, 4), num(pos[0]), num(pos[1]), num(pos[2]), num(pan, 4), num(tilt, 4), num(roll, 4),
      num(q[0], 9), num(q[1], 9), num(q[2], 9), num(q[3], 9),
      num(raw.pan, 4), num(raw.tilt, 4), num(raw.roll, 4), num(raw.x, 3), num(raw.y, 3), num(raw.z, 3), num(raw.zoom, 0), num(raw.focus, 0), num(raw.user, 0)].join(','));
    cams.add(o.cam);
    samples++;
    secs = Math.max(secs, typeof o.t === 'number' ? o.t : 0);
    if (typeof o.tc === 'string') { tcIn ??= o.tc; tcOut = o.tc; }
  }
  const head = [
    '# ArtLux VP take. Units: metres, degrees; Y up, the camera looks down -Z. Rotation: pan (Y, + = right), tilt (X), roll',
    '# (Z, + = clockwise from behind), applied Y-X-Z. t = seconds from the first sample; tc = the LTC frame it arrived in.',
    COLS.join(','),
  ];
  return { csv: [...head, ...rows].join('\n') + '\n', summary: { samples, secs, cams: [...cams], tcIn, tcOut, started, complete } };
}

/** A file name from a take's name: what a file system accepts everywhere, readable, never empty. */
export function takeFileName(name: string): string {
  const s = name.normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9._ -]+/g, '').trim().replace(/\s+/g, '_');
  return s || 'take';
}
