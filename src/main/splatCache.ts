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
import { SPLAT_EXTS, isTileset } from './splatFiles';
import { EDITOR_SPLAT_BUDGET, type SplatEditorCut } from '../../shared/protocol';
import * as net from './splatNet';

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
  if (basename(path).toLowerCase() === 'meta.json' || basename(path).toLowerCase() === 'lod-meta.json') return true;
  if (ext === 'json' && isTileset(path)) return true;   // G9-3: a 3D Tiles tileset of splat tiles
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
  // G9-2 / G9-3: a hosted PlayCanvas Streamed SOG, Spark .rad or 3D Tiles tileset — mirrored level by level, a coarse
  // first look first (splatNet.ts hosted).
  if (net.isUrl(path) && net.hostedKind(path)) return prepareHosted(path);
  // G9-1: a hosted cache IS the cache — nothing to build; its header from the network (or what was fetched before).
  if (net.isUrl(path)) {
    try { const h = await net.head(path); if (!h.meta?.lod?.nodes) return { ok: false, error: 'a hosted scan must be an ArtLux cache with its LOD tree' }; return info(path, h.meta, false); }
    catch (e) { return { ok: false, error: (e as Error).message }; }
  }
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

// ── G9-2 / G9-3: a hosted capture read level by level, coarse first ──────────────────────────────────────────────────
// A Streamed SOG (its chunks are WebP images — no byte range of one decodes, so the unit is a chunk folder), a Spark
// .rad (header + chunk 0 is a coarse cut of the whole scene — one range request) or a 3D Tiles tileset (the first
// content down each branch). The COARSE look comes first and is built into a cache at once (the venue shows in a
// moment); the FINEST follows in the background, is built into the scan's real cache, and SPLAT_READY tells every window
// to take it. Everything fetched stays under splat-net/<key>/files (a mirror of the hosted folder), so the scan opens
// offline and rebuilds without the network; the caches are ordinary ones, keyed by the URL and its index's text.
const lodJobs = new Map<string, Promise<void>>();
let onReady: ((path: string) => void) | null = null;
/** Who to tell when a scan's better cache is ready (ipc.ts: every window). */
export function setSplatReady(cb: (path: string) => void): void { onReady = cb; }

async function prepareHosted(url: string): Promise<SplatPrepared> {
  let h: net.Hosted;
  try { h = await net.hosted(url); } catch (e) { return { ok: false, error: (e as Error).message }; }
  const k = createHash('sha1').update(`${url}|${h.text}|${CACHE_VERSION}`).digest('hex').slice(0, 24);
  const full = join(dir(), `${k}.alsplat`), coarse = join(dir(), `${k}-coarse.alsplat`);
  const have = await header(full);
  if (have) return info(full, have, false);
  // The finest, in the background (one job a scan).
  if (!lodJobs.has(full)) {
    const job = (async () => {
      await h.fetch(0);
      const r = await build(h.local(0), full, ['--level', '0']);
      if (r.ok) onReady?.(url);
    })().catch((e) => console.warn(`[splats] ${url}: ${(e as Error).message}`)).finally(() => lodJobs.delete(full));
    lodJobs.set(full, job);
  }
  // Meanwhile the coarse look — unless there is none (one level: the finest IS the first look).
  if (!h.layered) { await lodJobs.get(full); const hf = await header(full); return hf ? info(full, hf, true) : { ok: false, error: 'the scan could not be read' }; }
  const hc = await header(coarse);
  if (hc) return info(coarse, hc, false);
  try { await h.fetch(-1); } catch (e) { return { ok: false, error: (e as Error).message }; }
  return build(h.local(-1), coarse, ['--level', 'coarse']);
}

async function build(path: string, file: string, extra: string[] = []): Promise<SplatPrepared> {
  await mkdir(dir(), { recursive: true });
  const t0 = performance.now();
  const res = await new Promise<{ code: number | null; out: string; err: string }>((resolve) => {
    let out = '', err = '';
    let child;
    try { child = spawn(enginePath(), ['--splat-build', path, file, ...extra], { windowsHide: true }); }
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
  // G9-1: a hosted cache's preview section, through the disk cache.
  if (net.isUrl(file)) {
    try { const b = await net.section(file, await net.head(file), 'preview'); return b ? new Uint8Array(b.buffer, b.byteOffset, b.byteLength) : null; }
    catch (e) { console.warn(`[splats] ${file}: ${(e as Error).message}`); return null; }
  }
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

/** G7: the editor's splats — a CUT through the cache's LOD tree of at most `budget` splats, in the engine's 48-byte GPU
 *  form (splat.rs `pack`): what the editor's own splat renderer draws (Simulator3D/splatDraw.ts). ONE cut, fixed — not
 *  the engine's per-view one (its window streams a cut per frame): the editor is for SEEING and PLACING a scan, and a
 *  fixed cut is a single upload. Made from the root down, the coarsest node first: a node is replaced by its children
 *  while they fit the budget, so the whole venue is always there and its detail is spread evenly (the biggest merged
 *  voxels refined first). A scan under the budget comes back as its leaves — the capture itself. */
// The cut's PLAN — which splats (ranges of the gpu section, and for a hosted cache which nodes) and their SH layout —
// shared by editorCut (the bytes, through IPC) and editorPlan (the ranges, read by the editor's splat worker itself).
async function planCut(file: string, budget: number) {
  // G9-1: or a hosted cache (a URL) — its nodes through the disk cache the engine shares (splatNet.ts).
  const url = net.isUrl(file);
  if (!url && (typeof file !== 'string' || !file.startsWith(dir()))) return null;   // only our own caches are read
  let nh: net.NetHead | null = null;
  if (url) { try { nh = await net.head(file); } catch (e) { console.warn(`[splats] ${file}: ${(e as Error).message}`); return null; } }
  const h = nh ? { ...nh.meta, bodyAt: nh.bodyAt } : await header(file);
  const sec = h?.sections?.gpu;
  if (!h || !Array.isArray(sec)) return null;
  const B = 48;
  const max = Math.max(1, Math.floor(Number(budget) || EDITOR_SPLAT_BUDGET));
  // The node ranges to read, in splats from the start of the gpu section (and, G9-1, which nodes they are).
  let ranges: Array<[number, number]>;
  let chosen: number[] = [];
  const nodes = h.lod?.nodes as Array<[number, number, number, number, number, number, number, number, number, number[]]> | undefined;
  if (Array.isArray(nodes) && nodes.length) {
    const leafSplat = Number(h.lod.leafSplat) || 0;
    const total = Math.floor(sec[1] / B);
    if (total - leafSplat <= max) { ranges = [[leafSplat, total - leafSplat]]; chosen = nodes.map((_, i) => i).filter((i) => !nodes[i][9].length); }
    else {
      // Greedy, biggest voxel first (a few hundred nodes at most for a budget of 1M: a sorted list is plenty).
      const open: number[] = [0];
      const done: number[] = [];
      let count = nodes[0][1];
      while (open.length) {
        let k = 0;
        for (let j = 1; j < open.length; j++) if (nodes[open[j]][2] > nodes[open[k]][2]) k = j;
        const i = open.splice(k, 1)[0];
        const kids = nodes[i][9];
        const more = kids.reduce((a, c) => a + nodes[c][1], 0) - nodes[i][1];
        if (!kids.length || count + more > max) { done.push(i); continue; }
        count += more;
        open.push(...kids);
      }
      done.sort((a, b) => nodes[a][0] - nodes[b][0]);
      ranges = done.map((i) => [nodes[i][0], nodes[i][1]]);
      chosen = done;
    }
  } else {
    ranges = [[0, Math.min(max, Math.floor(sec[1] / B))]];
  }
  const n = ranges.reduce((a, r) => a + r[1], 0);
  // G7-2: and their SH (bands 1..3, the cache's u8 — the same splat indices in the sh section), for the view-dependent
  // colour: shDim · 3 bytes a splat.
  const deg = Math.min(3, Number(h.shDegree) || 0);
  const shd = (Number(h.shDim) || 0) * 3;
  const ssec = h.sections?.sh;
  const withSh = deg > 0 && shd > 0 && Array.isArray(ssec) && ssec[1] >= (ranges.reduce((a, r) => Math.max(a, r[0] + r[1]), 0)) * shd;
  return { h, nh, sec, ssec, ranges, chosen, nodes, n, deg, shd, withSh, B };
}

/** 2026-12-21: the editor's cut as a PLAN — the byte ranges of a LOCAL cache file (absolute offsets) for the editor's
 *  splat worker to read itself through artlux-media (~100 MB at 1 M splats no longer crossing the page through IPC).
 *  null for a hosted cache (editorCut serves those) or when there is nothing to cut. */
export async function editorPlan(file: string, budget: number): Promise<{ file: string; gpuAt: number; shAt: number | null; shd: number; shDegree: number; ranges: Array<[number, number]>; n: number; albedoK: number } | null> {
  if (net.isUrl(file)) return null;
  const p = await planCut(file, budget);
  if (!p || p.nh) return null;
  const { h, sec, ssec, ranges, n, deg, shd, withSh } = p;
  return { file, gpuAt: h.bodyAt + sec[0], shAt: withSh ? h.bodyAt + ssec[0] : null, shd: withSh ? shd : 0, shDegree: withSh ? deg : 0, ranges, n, albedoK: Number(h.albedoK) || 1 };
}

export async function editorCut(file: string, budget: number): Promise<SplatEditorCut | null> {
  const p = await planCut(file, budget);
  if (!p) return null;
  const { h, nh, sec, ssec, ranges, chosen, nodes, n, deg, shd, withSh, B } = p;
  const result = (out: Buffer, sh: Buffer | null): SplatEditorCut => ({ gpu: new Uint8Array(out.buffer, out.byteOffset, out.byteLength), sh: sh ? new Uint8Array(sh.buffer, sh.byteOffset, sh.byteLength) : null, shDegree: sh ? deg : 0, shBytes: sh ? shd : 0, albedoK: Number(h.albedoK) || 1 });
  if (nh) {
    // A URL: node by node (the engine's own node files), six at a time.
    if (!Array.isArray(nodes) || !chosen.length) return null;
    try {
      const parts: Array<{ g: Buffer; sh: Buffer }> = new Array(chosen.length);
      let next = 0;
      const one = async () => { while (next < chosen.length) { const k = next++; const i = chosen[k]; parts[k] = await net.node(file, nh!, i, nodes[i][0], nodes[i][1], withSh ? shd : 0); } };
      await Promise.all(Array.from({ length: 6 }, one));
      return result(Buffer.concat(parts.map((x) => x.g)), withSh ? Buffer.concat(parts.map((x) => x.sh)) : null);
    } catch (e) { console.warn(`[splats] ${file}: ${(e as Error).message}`); return null; }
  }
  try {
    const fh = await open(file, 'r');
    try {
      const out = Buffer.alloc(n * B);
      const sh = withSh ? Buffer.alloc(n * shd) : null;
      let at = 0, as = 0;
      for (const [s, c] of ranges) {
        await fh.read(out, at, c * B, h.bodyAt + sec[0] + s * B); at += c * B;
        if (sh) { await fh.read(sh, as, c * shd, h.bodyAt + ssec[0] + s * shd); as += c * shd; }
      }
      return result(out, sh);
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
