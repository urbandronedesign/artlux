// G1-2 (plans/engine-g-gaussian-splats.md) — WHAT A GAUSSIAN-SPLAT CAPTURE IS ON DISK. No Electron, no engine: the
// asset collector (projectFolder.ts) and the cache (splatCache.ts) both ask it.
import { readFileSync } from 'node:fs';
import { basename, dirname, extname, join, relative } from 'node:path';

/** The extensions a splat capture can have (a .glb / .gltf is one only when it carries KHR_gaussian_splatting, and an
 *  unzipped SOG is picked by its meta.json). */
export const SPLAT_EXTS = ['ply', 'splat', 'spz', 'sog', 'lcc', 'lcc2'];

/** The folder a MULTI-FILE capture lives in — what Collect copies whole — or null for a single-file one. XGRIDS LCC
 *  (meta.lcc + index.bin + data.bin + shcoef.bin …) and an unzipped SOG (meta.json + its images): the file's folder.
 *  An LCC2 names its chunk files relative to itself, and they may sit beside it (../data/3dgs/…): the common folder of
 *  the index and every chunk it names. */
export function captureFolder(path: string): string | null {
  const ext = extname(path).toLowerCase();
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
