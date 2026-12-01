// P3 (plans/engine-p-pbr-hdri.md) — AN HDRI ENVIRONMENT'S PREFILTERED ATLAS, CACHED FOR THE ENGINE.
//
// The light an HDRI throws on a glossy or rough surface is the panorama BLURRED by the surface's roughness. three
// precomputes that once — PMREMGenerator: the panorama on a cube, then a GGX importance-sampled blur per level, all
// packed into one "cube-UV" atlas — and both renderers read that one atlas: the editor's Rendered look through three,
// the engine through its port of three's lookup (view3d.rs env_sample). The engine does NOT re-implement the
// generator: the renderer runs three's own (services/envAtlas.ts), reads the atlas back and stores it here, as
// scripts/gen-room-env.cjs did for the built-in studio room. One prefilter, two readers — they cannot drift.
//
// The cache key is the panorama's path, size and date, and three's revision (a three upgrade may prefilter
// differently): a replaced file, or a new three, makes a new atlas. The file: "ALXENV01", width and height (u32 LE),
// then width × height RGBA half floats (LE) — what the engine uploads as Rgba16Float. The cache keeps the newest
// few (an atlas of a 2K panorama is 1536 × 2048 × 8 B = 25 MB).
import { app } from 'electron';
import { createHash } from 'node:crypto';
import { mkdir, readdir, stat, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const MAGIC = Buffer.from('ALXENV01', 'ascii');
/** Atlases kept (the newest by use); older ones are deleted when a new one is stored. */
const KEEP = 6;
const dir = () => join(app.getPath('userData'), 'env-atlas');
const fileOf = (key: string) => join(dir(), `${key}.alxenv`);

/** The atlas of `path` (an HDRI), or its key to store one under. null when the panorama cannot be read. */
export async function get(path: string, rev: string): Promise<{ key: string; file: string | null } | null> {
  if (typeof path !== 'string' || !path) return null;
  try {
    const st = await stat(path);
    const key = createHash('sha1').update(`${path}|${st.size}|${st.mtimeMs}|${rev}|atlas1`).digest('hex').slice(0, 24);
    const file = fileOf(key);
    try {
      await stat(file);
      return { key, file };
    } catch { return { key, file: null }; }
  } catch (e) {
    console.error('[envAtlas] the panorama cannot be read', path, e);
    return null;
  }
}

/** Store an atlas (RGBA half floats, w × h) — the file the engine reads, or null. */
export async function put(key: string, w: number, h: number, data: Uint8Array): Promise<string | null> {
  if (!/^[0-9a-f]{24}$/.test(key) || !(w > 0 && h > 0) || !(data instanceof Uint8Array) || data.byteLength !== w * h * 8) {
    console.error('[envAtlas] refused an atlas', key, w, h, data?.byteLength);
    return null;
  }
  try {
    await mkdir(dir(), { recursive: true });
    const head = Buffer.alloc(16);
    MAGIC.copy(head, 0);
    head.writeUInt32LE(w, 8);
    head.writeUInt32LE(h, 12);
    const file = fileOf(key);
    await writeFile(file, Buffer.concat([head, Buffer.from(data.buffer, data.byteOffset, data.byteLength)]));
    void prune();
    return file;
  } catch (e) {
    console.error('[envAtlas] could not store the atlas', e);
    return null;
  }
}

async function prune(): Promise<void> {
  try {
    const names = (await readdir(dir())).filter((n) => n.endsWith('.alxenv'));
    if (names.length <= KEEP) return;
    const dated = await Promise.all(names.map(async (n) => ({ n, t: (await stat(join(dir(), n))).mtimeMs })));
    dated.sort((a, b) => b.t - a.t);
    for (const { n } of dated.slice(KEEP)) await unlink(join(dir(), n)).catch(() => {});
  } catch { /* the cache is a convenience */ }
}
