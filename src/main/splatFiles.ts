// G1-2 (plans/engine-g-gaussian-splats.md) — WHAT A GAUSSIAN-SPLAT CAPTURE IS ON DISK. No Electron, no engine: the
// asset collector (projectFolder.ts) and the cache (splatCache.ts) both ask it.
import { closeSync, openSync, readFileSync, readSync } from 'node:fs';
import { basename, dirname, extname, join, relative } from 'node:path';

/** The extensions a splat capture can have (a .glb / .gltf is one only when it carries KHR_gaussian_splatting, and an
 *  unzipped SOG is picked by its meta.json). */
export const SPLAT_EXTS = ['ply', 'splat', 'spz', 'sog', 'lcc', 'lcc2', 'rad'];

/** The folder a MULTI-FILE capture lives in — what Collect copies whole — or null for a single-file one. XGRIDS LCC
 *  (meta.lcc + index.bin + data.bin + shcoef.bin …) and an unzipped SOG (meta.json + its images): the file's folder.
 *  An LCC2 names its chunk files relative to itself, and they may sit beside it (../data/3dgs/…): the common folder of
 *  the index and every chunk it names. */
export function captureFolder(path: string): string | null {
  const ext = extname(path).toLowerCase();
  // G9-3: a 3D Tiles tileset (its tiles and external tilesets around it), and a Spark .rad written CHUNKED (its .radc
  // files beside it — its header names them) are their folders.
  if (ext === '.json' && isTileset(path)) return dirname(path);
  if (ext === '.rad' && radIsChunked(path)) return dirname(path);
  // (G9-2: a PlayCanvas Streamed SOG — lod-meta.json over its chunk folders — is its folder too.)
  if (ext === '.lcc' || basename(path).toLowerCase() === 'meta.json' || basename(path).toLowerCase() === 'lod-meta.json') return dirname(path);
  if (ext !== '.lcc2') return null;
  let root = dirname(path);
  try {
    const meta = JSON.parse(readFileSync(path, 'utf8').replace(/,(\s*[}\]])/g, '$1'));
    const files: unknown[] = meta?.root?.splatFiles ?? meta?.root?.files ?? [];
    for (const f of files) {
      const abs = join(dirname(path), String(f).replace(/^\/+/, ''));
      // Up until the chunk is inside root (relative() starts with '..' while it is not).
      while (relative(root, abs).startsWith('..') && dirname(root) !== root) root = dirname(root);
    }
  } catch { /* an index we cannot parse: its own folder, the best guess */ }
  return root;
}

/** The first `n` bytes of a file (fewer at its end; empty when it cannot be read). */
function headBytes(path: string, n: number): Buffer {
  try { const fd = openSync(path, 'r'); try { const b = Buffer.alloc(n); const got = readSync(fd, b, 0, n, 0); return b.subarray(0, got); } finally { closeSync(fd); } }
  catch { return Buffer.alloc(0); }
}

/** G9-3: whether a .json is a 3D Tiles tileset (asset + root + geometricError — the engine's splattiles.rs is_tileset). */
export function isTileset(path: string): boolean {
  if (basename(path).toLowerCase().endsWith('tileset.json')) return true;
  const h = headBytes(path, 64 * 1024).toString('utf8');
  return h.includes('"geometricError"') && h.includes('"root"') && h.includes('"asset"');
}

/** G9-3: whether a Spark .rad keeps its chunks in files beside it (Spark's --rad-chunked: `chunks[].filename`). */
export function radIsChunked(path: string): boolean {
  const b = headBytes(path, 8);
  if (b.length < 8 || b.readUInt32LE(0) !== 0x30444152) return false;
  try { const meta = JSON.parse(headBytes(path, 8 + b.readUInt32LE(4)).subarray(8).toString('utf8')); return (meta?.chunks ?? []).some((c: any) => typeof c?.filename === 'string'); }
  catch { return false; }
}
