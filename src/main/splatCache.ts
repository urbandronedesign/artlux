// G1-2 (plans/engine-g-gaussian-splats.md) — A GAUSSIAN-SPLAT CAPTURE'S CACHE, MADE BY THE ENGINE.
//
// A splat model names its CAPTURE as picked (a .ply, .spz, .sog, a KHR splat .glb, an XGRIDS meta.lcc / .lcc2 …) —
// that is what a project carries and collects. What the 3D view draws is its `.alsplat` cache: every format read once
// into ArtLux axes, packed in the GPU's form, with a point preview for the editor (engine splatio.rs). The engine makes
// it (`artlux-engine --splat-build <in> <out>`) — one reader for every format, the one the 3D view uses — and it lives
// HERE, under userData/splat-cache, keyed by the capture's path, size and date (and the cache's version): nothing is
// ever written into the operator's capture folders, a replaced capture makes a new cache, and a project opened on
// another machine builds its own (1M splats ≈ 0.3 s). The newest KEEP caches stay.
//
// Concurrent asks for one capture share one build (the editor's preview and the engine hand-off both ask on open).
import { app } from 'electron';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { open, mkdir, readdir, stat, unlink } from 'node:fs/promises';
import { basename, dirname, extname, join } from 'node:path';
import { enginePath } from './engineHost';
import { SPLAT_EXTS } from './splatFiles';

export { SPLAT_EXTS };

/** Bump when the engine's cache layout changes (splatio.rs CACHE_MAGIC / sections): old caches are then rebuilt. */
const CACHE_VERSION = 'alsplat3';   // G4-1: each splat's normal in the gpu form's last word, the albedo scale (G3-1: alsplat2, the LOD tree)
const KEEP = 12;
const dir = () => join(app.getPath('userData'), 'splat-cache');


export interface SplatInfo { ok: true; cache: string; count: number; shDegree: number; bbox: [number[], number[]]; preview: number; format: string; built: boolean }
export type SplatPrepared = SplatInfo | { ok: false; error: string };

/** Whether `path` is a splat capture: by extension, a SOG's meta.json, or a glTF whose JSON names the splat extension. */
export async function isSplatFile(path: string): Promise<boolean> {
  const ext = extname(path).slice(1).toLowerCase();
  if (SPLAT_EXTS.includes(ext)) return true;
  if (basename(path).toLowerCase() === 'meta.json') return true;
  if (ext !== 'glb' && ext !== 'gltf') return false;
  try {
    // The glTF JSON is at the start of a .glb (after a 20-byte header) or the whole .gltf: 256 KB covers any real one.
    const fh = await open(path, 'r');
    try {
      const buf = Buffer.alloc(256 * 1024);
      const { bytesRead } = await fh.read(buf, 0, buf.length, 0);
      return buf.subarray(0, bytesRead).includes('KHR_gaussian_splatting');
    } finally { await fh.close(); }
  } catch { return false; }
}

/** What identifies the capture's contents: its file, and for the multi-file XGRIDS format the data beside it too. */
async function stamp(path: string): Promise<string> {
  const st = await stat(path);
  let s = `${path}|${st.size}|${st.mtimeMs}`;
  if (extname(path).toLowerCase() === '.lcc') {
    for (const f of ['data.bin', 'index.bin', 'shcoef.bin']) { try { const d = await stat(join(dirname(path), f)); s += `|${f}:${d.size}:${d.mtimeMs}`; } catch { /* absent */ } }
  }
  return s;
}

/** A cache's JSON header (the engine's: count, bbox, sections …). */
async function header(file: string): Promise<any | null> {
  try {
    const fh = await open(file, 'r');
    try {
      const head = Buffer.alloc(12);
      await fh.read(head, 0, 12, 0);
      if (head.subarray(0, 8).toString('ascii') !== 'ALSPLAT1') return null;
      const jl = head.readUInt32LE(8);
      const js = Buffer.alloc(jl);
      await fh.read(js, 0, jl, 12);
      return { ...JSON.parse(js.toString('utf8')), bodyAt: 12 + jl };
    } finally { await fh.close(); }
  } catch { return null; }
}

const building = new Map<string, Promise<SplatPrepared>>();

/** The capture's cache — made now if it is missing or the capture changed. */
export async function prepare(path: string): Promise<SplatPrepared> {
  if (typeof path !== 'string' || !path) return { ok: false, error: 'no file' };
  let key: string;
  try { key = createHash('sha1').update(`${await stamp(path)}|${CACHE_VERSION}`).digest('hex').slice(0, 24); }
  catch { return { ok: false, error: `${basename(path)} cannot be read` }; }
  const file = join(dir(), `${key}.alsplat`);
  const have = await header(file);
  if (have) return info(file, have, false);
  const inflight = building.get(file);
  if (inflight) return inflight;
  const job = build(path, file).finally(() => building.delete(file));
  building.set(file, job);
  return job;
}

function info(file: string, h: any, built: boolean): SplatInfo {
  return { ok: true, cache: file, count: h.count ?? 0, shDegree: h.shDegree ?? 0, bbox: h.bbox ?? [[0, 0, 0], [0, 0, 0]], preview: h.preview ?? 0, format: h.format ?? '?', built };
}

async function build(path: string, file: string): Promise<SplatPrepared> {
  await mkdir(dir(), { recursive: true });
  const t0 = performance.now();
  const res = await new Promise<{ code: number | null; out: string; err: string }>((resolve) => {
    let out = '', err = '';
    let child;
    try { child = spawn(enginePath(), ['--splat-build', path, file], { windowsHide: true }); }
    catch (e) { resolve({ code: -1, out: '', err: String(e) }); return; }
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { err += d; });
    child.on('error', (e) => resolve({ code: -1, out, err: `${err}${e.message}` }));
    child.on('close', (code) => resolve({ code, out, err }));
  });
  const h = res.code === 0 ? await header(file) : null;
  if (!h) {
    const why = (res.err.trim().split(/\r?\n/).filter(Boolean).pop() ?? '') || `the engine could not read it (exit ${res.code})`;
    console.warn(`[splats] ${basename(path)}: ${why}`);
    return { ok: false, error: why };
  }
  console.log(`[splats] ${basename(path)}: ${h.count} splats (${h.format}, SH ${h.shDegree}) cached in ${Math.round(performance.now() - t0)} ms`);
  void prune();
  return info(file, h, true);
}

/** The editor's point preview: up to 300 000 points, each x y z (f32) + RGBA8 — the cache's own section. */
export async function preview(file: string): Promise<Uint8Array | null> {
  if (typeof file !== 'string' || !file.startsWith(dir())) return null;   // only our own caches are read
  const h = await header(file);
  const sec = h?.sections?.preview;
  if (!h || !Array.isArray(sec)) return null;
  try {
    const fh = await open(file, 'r');
    try {
      const out = Buffer.alloc(sec[1]);
      await fh.read(out, 0, sec[1], h.bodyAt + sec[0]);
      return new Uint8Array(out.buffer, out.byteOffset, out.byteLength);
    } finally { await fh.close(); }
  } catch { return null; }
}

/** The newest KEEP caches stay (by modification: a cache that is read is not touched, so by when it was made). */
async function prune(): Promise<void> {
  try {
    const names = (await readdir(dir())).filter((n) => n.endsWith('.alsplat'));
    if (names.length <= KEEP) return;
    const withTime = await Promise.all(names.map(async (n) => ({ n, t: (await stat(join(dir(), n))).mtimeMs })));
    withTime.sort((a, b) => b.t - a.t);
    for (const { n } of withTime.slice(KEEP)) { if (![...building.keys()].some((k) => k.endsWith(n))) await unlink(join(dir(), n)).catch(() => {}); }
  } catch { /* a cache folder we cannot list is not worth failing a build over */ }
}
