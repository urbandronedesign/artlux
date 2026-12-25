// A calibration file (.mpcdi), made once by a camera in ArtLux Show, Calibrator or another program → what the engine reads. For the main process.
// The project keeps the .mpcdi itself; what is made of it here is only for this PC, and is made again on another one.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { parseMpcdi, zipRead } from './show-file.js';

/** One projector of the file. `world`: it says where in the ROOM each pixel lands, and only an app that has the 3D model can play that. */
export interface Region { id: string; width: number; height: number; world: boolean }
/** What `calibrations` of the room engine takes. */
export interface Ready { key: string; w: number; h: number; uv: string; alpha?: { w: number; h: number; file: string } }
export type Read = { ok: true; regions: Region[]; ready(id: string, folder: string): Ready | string } | { ok: false; reason: string };

/** The largest texture of a graphics card that every engine can hold. */
const MOST = 8192;
/** Show's reader trusts what it reads: a map without its line ends, or with a size that is nonsense, would hold it for ever, and the app with it (src/main/mpcdi.ts, pfmRead and pngReadGray).
 * So all that it will read is looked at first. Empty: it can be read. */
export function damageOf(bytes: Buffer): string {
  const zip = zipRead(bytes), xml = zip.get('mpcdi.xml');
  if (!xml) return 'it does not say which projectors it is for';
  // Its searches go back and forth in the text: a very long one takes for ever. A real one has some thousand letters.
  if (xml.length > 200_000) return 'its description is far too long';
  const text = xml.toString('utf8'), named = (tag: string) => [...text.matchAll(new RegExp(`<${tag}>[\\s\\S]*?<path>([^<]+)</path>`, 'g'))].flatMap(m => zip.get(m[1]!) ?? []);
  for (const b of named('geometryWarpFile')) {
    const head = /^P([Ff])\s*\n(\d{1,6})\s+(\d{1,6})\s*\n[-+.\deE]+\s*\n/.exec(b.toString('latin1', 0, 100)), w = Number(head?.[2]), h = Number(head?.[3]);
    if (!head || !w || !h) return 'a map in it is damaged';
    if (Math.max(w, h) > MOST) return `a map in it has ${w} × ${h} points, and ${MOST} is the most`;
    if (b.length < head[0].length + w * h * (head[1] === 'F' ? 12 : 4)) return 'a map in it is not complete';
  }
  for (const b of named('alphaMap')) {
    if (b.length < 33 || b.toString('latin1', 1, 4) !== 'PNG') return 'a blend picture in it is damaged';
    for (let p = 8; p + 8 <= b.length;) {
      const type = b.toString('latin1', p + 4, p + 8), long = b.readUInt32BE(p);
      if (type === 'IHDR') { if (p + 18 > b.length) return 'a blend picture in it is damaged'; const w = b.readUInt32BE(p + 8), h = b.readUInt32BE(p + 12); if (!w || !h || Math.max(w, h) > MOST) return `a blend picture in it has ${w} × ${h} points, and ${MOST} is the most`; }
      if (type === 'IEND') break;
      p += 12 + long; if (p > b.length) return 'a blend picture in it is not complete';
    }
  }
  return '';
}
export function readCalibration(path: string): Read {
  let bytes: Buffer, all: ReturnType<typeof parseMpcdi>;
  try { bytes = readFileSync(path); } catch (e) { const code = (e as NodeJS.ErrnoException).code; return { ok: false, reason: code === 'ENOENT' ? `The calibration file ${basename(path)} is not there any more` : `The calibration file ${basename(path)} cannot be opened (${code ?? (e as Error).message})` }; }
  try { const bad = damageOf(bytes); if (bad) return { ok: false, reason: `${basename(path)} cannot be used: ${bad}` }; all = parseMpcdi(bytes); } catch (e) { return { ok: false, reason: `This is not a calibration file that can be read (${(e as Error).message})` }; }
  const good = all.filter(r => r.geo.w > 0 && r.geo.h > 0 && Math.max(r.geo.w, r.geo.h) <= MOST && r.geo.xyz.length === r.geo.w * r.geo.h * 3);
  if (!good.length) return { ok: false, reason: 'There is no projector in this calibration file' };
  const regions = good.map(r => ({ id: r.id, width: r.projW, height: r.projH, world: r.geo.kind !== 'uv' }));
  return { ok: true, regions, ready(id, folder) {
    const r = good.find(x => x.id === id);
    if (!r) return `There is no projector "${id}" in this calibration file`;
    if (r.geo.kind !== 'uv') return 'This calibration needs the 3D model of the room: only ArtLux Show can play it';
    // The name says the content, so a file is written once, and another one is never taken for it.
    const key = createHash('sha256').update(bytes).update(id).digest('hex').slice(0, 20), at = (end: string) => join(folder, `${key}.${end}`);
    // One that is there is read once more: half a file, or a changed one, is written again.
    const put = (file: string, b: Uint8Array) => { try { if (existsSync(file) && readFileSync(file).equals(b)) return; } catch { /* written again */ } writeFileSync(`${file}.tmp`, b); renameSync(`${file}.tmp`, file); };
    const raw = (a: Float32Array | Uint8Array) => new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
    try {
      mkdirSync(folder, { recursive: true }); put(at('uv'), raw(r.geo.xyz));
      const a = r.alpha && r.alpha.data.length >= r.alpha.w * r.alpha.h ? r.alpha : undefined;
      if (a) put(at('alpha'), raw(a.data.subarray(0, a.w * a.h)));
      return { key, w: r.geo.w, h: r.geo.h, uv: at('uv'), ...a && { alpha: { w: a.w, h: a.h, file: at('alpha') } } };
    } catch (e) { return `The calibration could not be prepared (${(e as Error).message})`; }
  } };
}
