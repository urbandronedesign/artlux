// UX6 — A RECORDED TAKE AS OPENTRACKIO (SMPTE RIS-OSVP, v1.0.1 — https://ris-pub.smpte.org/ris-osvp-metadata-camdkit/).
// The engine's `.vptake.jsonl` (vptake.rs) is the take; at stop the VP main half writes this beside it, the way it
// writes the CSV (vpTakeFile.ts): one OpenTrackIO SAMPLE per recorded tracking sample, so an Unreal / Nuke / match-move
// pipeline that reads the open standard reads the shoot without knowing ArtLux. Pure (no fs, no electron, the UUIDs
// come from a parameter): test:vp-take runs it.
//
// THE FILE: OpenTrackIO defines a SAMPLE (one JSON document) and a UDP transport, but no recording container. We write
// JSON Lines — one complete, schema-valid sample per line, in arrival order, every camera interleaved and told apart by
// `sourceId` / `sourceNumber` — which is what a recorded UDP stream is, line by line. `.opentrackio.jsonl`.
//
// THE AXES ARE OPENTRACKIO'S, NOT ARTLUX'S (the whole point of the export — never hand a tool a frame it must guess):
//   ArtLux: right-handed, Y UP, the camera looks down −Z at rest, X right (three.js).
//   OpenTrackIO: right-handed, Z UP, the camera looks down +Y at rest, X right. Metres, degrees.
//   So a point maps (x, y, z)_artlux → (x, −z, y)_otio — a proper rotation (no mirror), the same physical camera at rest.
// ROTATION: OpenTrackIO's Euler angles are INTRINSIC Z-X-Y = [pan, tilt, roll]: R = Rz(pan)·Rx(tilt)·Ry(roll), each a
// right-handed rotation (the spec's Axis_Rotation figure: pan "+ve X to Y", tilt "+ve Y to Z", roll "+ve Z to X").
// So + pan turns the camera LEFT seen from above — the OPPOSITE of ArtLux's operator sign (vpPlace.ts: + pan = right),
// + tilt looks UP (same), + roll is clockwise seen from behind (same). We do not reason those signs through Euler
// angles: the take's quaternion becomes a matrix, the matrix is carried into OpenTrackIO's frame (C·R·Cᵀ), and the
// angles are read back out of it in OpenTrackIO's order — test:vp-take proves the signs above on known poses.
//
// WHAT A SAMPLE CARRIES: protocol, sampleId, sourceId (one per camera per export), sourceNumber (the camera's 1-based
// order in the take), timing (mode "external" — a file has no PTP clock of its own; sampleRate measured from the take;
// sequenceNumber; `recordedTimestamp` = the arrival wall clock, Unix epoch, NOT PTP/TAI; the LTC timecode with its
// frame rate and the sub-frame when the tracker runs faster than the timecode), tracker (recording, slate = the take's
// name), one transform `Camera` (the entrance pupil in the project's world, as ArtLux placed it — before the delay and
// smoothing the wall used), lens (raw zoom / focus encoders; the focal length ArtLux used, from the fixed-lens FOV).
// `static` (camera label + sensor, lens focal length, tracker, the take's duration) rides on a camera's first sample
// and every ~2 s after, as the spec recommends.

export interface OtioOptions {
  /** A fresh RFC 4122 UUID, lower-case (crypto.randomUUID in main; a fixed sequence in the test). */
  uuid: () => string;
}

export interface OtioResult {
  /** The `.opentrackio.jsonl` text. */
  text: string;
  samples: number;
}

type Q4 = [number, number, number, number];
type M3 = [number, number, number, number, number, number, number, number, number];   // row-major

const D = 180 / Math.PI;
const r6 = (x: number): number => Math.round(x * 1e6) / 1e6;
const r4 = (x: number): number => Math.round(x * 1e4) / 1e4;

function matOfQuat([x, y, z, w]: Q4): M3 {
  return [
    1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y),
    2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x),
    2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y),
  ];
}

/** An ArtLux (Y-up, −Z forward) rotation carried into OpenTrackIO's frame (Z-up, +Y forward): C·R·Cᵀ with C = (x, −z, y). */
function toOtioMat(m: M3): M3 {
  // C rows: [1,0,0], [0,0,−1], [0,1,0]. (C·R) row i = signed row of R; then ·Cᵀ permutes / signs the columns the same way.
  const row = (i: number): [number, number, number] => [m[i * 3], m[i * 3 + 1], m[i * 3 + 2]];
  const cr = [row(0), row(2).map((v) => -v), row(1)] as [number, number, number][];
  return cr.flatMap((r) => [r[0], -r[2], r[1]]) as M3;
}

/** OpenTrackIO pan / tilt / roll (degrees) of a quaternion in ArtLux's frame. R = Rz(pan)·Rx(tilt)·Ry(roll). */
export function otioRotation(q: Q4): { pan: number; tilt: number; roll: number } {
  const n = Math.hypot(q[0], q[1], q[2], q[3]) || 1;
  const m = toOtioMat(matOfQuat([q[0] / n, q[1] / n, q[2] / n, q[3] / n]));
  // R = [[cp·cr − sp·st·sr, −sp·ct, cp·sr + sp·st·cr], [sp·cr + cp·st·sr, cp·ct, sp·sr − cp·st·cr], [−ct·sr, st, ct·cr]]
  const st = Math.max(-1, Math.min(1, m[7]));
  const tilt = Math.asin(st);
  let pan: number, roll: number;
  if (Math.abs(st) < 0.9999999) { pan = Math.atan2(-m[1], m[4]); roll = Math.atan2(-m[6], m[8]); }
  else { pan = Math.atan2(m[3], m[0]); roll = 0; }   // straight up / down: roll folds into pan
  const z = (a: number): number => (Object.is(r4(a), -0) ? 0 : r4(a));
  return { pan: z(pan * D), tilt: z(tilt * D), roll: z(roll * D) };
}

/** An ArtLux point (Y up) in OpenTrackIO's frame (Z up). */
export function otioTranslation(p: readonly number[]): { x: number; y: number; z: number } {
  const z = (a: number): number => (Object.is(r6(a), -0) ? 0 : r6(a));
  return { x: z(p[0] ?? 0), y: z(-(p[2] ?? 0)), z: z(p[1] ?? 0) };
}

/** A rate as OpenTrackIO's rational: whole rates over 1, the NTSC family over 1001, anything else over 1000. */
export function rational(hz: number): { num: number; denom: number } {
  if (!(hz > 0) || !Number.isFinite(hz)) return { num: 1, denom: 1 };
  if (Math.abs(hz - Math.round(hz)) < 0.01) return { num: Math.round(hz), denom: 1 };
  const ntsc = Math.round(hz * 1.001);
  if (Math.abs(ntsc / 1.001 - hz) < 0.005) return { num: ntsc * 1000, denom: 1001 };
  return { num: Math.round(hz * 1000), denom: 1000 };
}

/** "hh:mm:ss:ff" / "hh:mm:ss;ff" → its fields (null when it is not one). */
function parseTc(s: unknown): { hours: number; minutes: number; seconds: number; frames: number; df: boolean } | null {
  const m = typeof s === 'string' ? /^(\d{2}):(\d{2}):(\d{2})([:;])(\d{2})$/.exec(s) : null;
  return m ? { hours: +m[1], minutes: +m[2], seconds: +m[3], frames: +m[5], df: m[4] === ';' } : null;
}

interface Sample { cam: string; t: number; tc: unknown; tcf: unknown; raw: Record<string, unknown>; pos: number[]; quat: Q4 }
interface CamMeta { id?: string; name?: string; fovDeg?: number; sensor?: { widthMm?: number; heightMm?: number; resolution?: number[] } }

/** The OpenTrackIO file of a take file's text (a partial take — no end line — is exported as far as it goes). */
export function takeOpenTrackIO(jsonl: string, opt: OtioOptions): OtioResult {
  let started = 0, name = '', ltcFps: number | null = null, ltcDf = false;
  const metaCams = new Map<string, CamMeta>();
  const all: Sample[] = [];
  for (const line of jsonl.split(/\r?\n/)) {
    if (!line.trim()) continue;
    let o: Record<string, unknown>;
    try { o = JSON.parse(line) as Record<string, unknown>; } catch { continue; }   // a torn last line of a crashed take
    if (o.type === 'artluxVpTake') {
      started = typeof o.started === 'number' ? o.started : 0;
      const meta = (o.meta ?? {}) as { name?: unknown; cameras?: CamMeta[] };
      name = typeof meta.name === 'string' ? meta.name : '';
      for (const c of Array.isArray(meta.cameras) ? meta.cameras : []) if (c && typeof c.id === 'string') metaCams.set(c.id, c);
      const ltc = (o.ltc ?? null) as { fps?: unknown; df?: unknown } | null;
      if (ltc && typeof ltc.fps === 'number') { ltcFps = ltc.fps; ltcDf = ltc.df === true; }
      continue;
    }
    if (typeof o.cam !== 'string' || typeof o.t !== 'number' || !Array.isArray(o.pos) || !Array.isArray(o.quat)) continue;
    all.push({ cam: o.cam, t: o.t, tc: o.tc, tcf: o.tcf, raw: (o.raw ?? {}) as Record<string, unknown>, pos: o.pos as number[], quat: o.quat as Q4 });
  }

  // Per camera: its order (sourceNumber), its id for this export, its measured rate (the median interval — one late
  // packet does not move it), and the timecode's own rate (the LTC input's; else the highest frame number seen + 1).
  const order = [...new Set(all.map((s) => s.cam))];
  const secs = all.reduce((a, s) => Math.max(a, s.t), 0);
  const per = new Map(order.map((cam, i) => {
    const ts = all.filter((s) => s.cam === cam).map((s) => s.t);
    const d = ts.slice(1).map((t, k) => t - ts[k]).filter((x) => x > 0).sort((a, b) => a - b);
    const hz = d.length ? 1 / d[d.length >> 1] : 0;
    return [cam, { n: i + 1, id: `urn:uuid:${opt.uuid().toLowerCase()}`, hz, seq: 0, lastStatic: -Infinity }];
  }));
  let tcRate: { num: number; denom: number } | null = null, tcFps = 0;
  if (ltcFps) { tcFps = ltcDf ? 30 : Math.round(ltcFps); tcRate = ltcDf ? { num: 30000, denom: 1001 } : { num: tcFps, denom: 1 }; }
  else {
    const maxF = all.reduce((a, s) => Math.max(a, parseTc(s.tc)?.frames ?? -1), -1);
    if (maxF >= 0) { tcFps = maxF < 24 ? 24 : maxF < 25 ? 25 : 30; tcRate = { num: tcFps, denom: 1 }; }
  }

  const lines: string[] = [];
  for (const s of all) {
    const c = per.get(s.cam)!;
    const meta = metaCams.get(s.cam);
    const at = started + s.t * 1000;   // the arrival wall clock (Unix ms)
    const sample: Record<string, unknown> = {
      protocol: { name: 'OpenTrackIO', version: [1, 0, 1] },
      sampleId: `urn:uuid:${opt.uuid().toLowerCase()}`,
      sourceId: c.id,
      sourceNumber: c.n,
    };
    const timing: Record<string, unknown> = {
      mode: 'external',
      ...(c.hz > 0 ? { sampleRate: rational(Math.round(c.hz * 1000) / 1000) } : {}),
      sequenceNumber: c.seq++,
      ...(started > 0 ? { recordedTimestamp: { seconds: Math.floor(at / 1000), nanoseconds: Math.round((at % 1000) * 1e6) % 1_000_000_000 } } : {}),
    };
    const tc = parseTc(s.tc);
    if (tc && tcRate) {
      // Sub-frame: when the tracker runs k× the timecode (50 Hz on 25 fps LTC), which of the frame's k samples this is.
      const k = c.hz > 0 ? Math.round(c.hz / (tcRate.num / tcRate.denom)) : 1;
      const f = typeof s.tcf === 'number' ? s.tcf : 0;
      timing.timecode = {
        hours: tc.hours, minutes: tc.minutes, seconds: tc.seconds, frames: tc.frames, frameRate: tcRate,
        ...(k > 1 ? { subFrame: Math.min(k - 1, Math.max(0, Math.floor(f * k))) } : {}),
        ...(tc.df ? { dropFrame: true } : {}),
      };
    }
    sample.timing = timing;
    sample.tracker = { recording: true, ...(name ? { slate: name.slice(0, 1023) } : {}) };
    sample.transforms = [{ id: 'Camera', translation: otioTranslation(s.pos), rotation: otioRotation(s.quat) }];
    // Lens: the raw encoders as the tracker sent them (integers ≥ 0 — FreeD's are 24-bit counts), and the focal length
    // ArtLux rendered with (the fixed-lens fallback: the FOV over the sensor width). No lens profile drives it yet (VP2).
    const enc = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.round(v) : undefined);
    const zoom = enc(s.raw.zoom), focus = enc(s.raw.focus);
    const w = meta?.sensor?.widthMm, fov = meta?.fovDeg;
    const focal = typeof w === 'number' && w > 0 && typeof fov === 'number' && fov > 0 && fov < 180 ? r4(w / 2 / Math.tan(fov / 2 / D)) : undefined;
    const lens: Record<string, unknown> = {
      ...(zoom !== undefined || focus !== undefined ? { rawEncoders: { ...(focus !== undefined ? { focus } : {}), ...(zoom !== undefined ? { zoom } : {}) } } : {}),
      ...(focal ? { pinholeFocalLength: focal } : {}),
    };
    if (Object.keys(lens).length) sample.lens = lens;
    // Static: on the camera's first sample and every ~2 s after (the spec's recommendation).
    if (s.t - c.lastStatic >= 2) {
      c.lastStatic = s.t;
      const sen = meta?.sensor;
      const cam: Record<string, unknown> = {
        ...(meta?.name ? { label: String(meta.name).slice(0, 1023) } : {}),
        ...(sen && sen.widthMm! > 0 && sen.heightMm! > 0 ? { activeSensorPhysicalDimensions: { width: sen.widthMm, height: sen.heightMm } } : {}),
        ...(sen && Array.isArray(sen.resolution) && sen.resolution[0]! > 0 && sen.resolution[1]! > 0
          ? { activeSensorResolution: { width: Math.round(sen.resolution[0]!), height: Math.round(sen.resolution[1]!) } } : {}),
      };
      sample.static = {
        ...(secs > 0 ? { duration: { num: Math.max(1, Math.round(secs * 1000)), denom: 1000 } } : {}),
        ...(Object.keys(cam).length ? { camera: cam } : {}),
        ...(focal ? { lens: { nominalFocalLength: focal } } : {}),
        tracker: { make: 'ArtLux', model: 'VP take (FreeD in)' },
      };
    }
    lines.push(JSON.stringify(sample));
  }
  return { text: lines.length ? lines.join('\n') + '\n' : '', samples: lines.length };
}
