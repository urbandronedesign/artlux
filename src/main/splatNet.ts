// G9-1 (plans/engine-g-gaussian-splats.md, G9) — A SCAN OPENED FROM A URL, MAIN'S SIDE.
//
// A splat model's path may be `https://…/venue.alsplat`: our own cache, hosted (the Scan card's "Save for streaming"
// writes one). The engine streams it node by node over HTTP ranges (engine splatnet.rs); main reads the same URL for
// the editor — its header (the Scan card's numbers), its point preview and the editor's 1M cut — through the SAME disk
// cache, so a node is downloaded once whoever asked first:
//
//   userData/splat-net/<fnv1a64("url|size")>/head.bin      magic + JSON length + JSON
//                                            /preview.bin  the preview section
//                                            /<node>.bin   a node's splats (GPU form) then its SH bytes
//   userData/splat-net/<fnv1a64("url")>.size               the size last seen (an offline open finds its folder by it)
//
// The engine is told the folder (ARTLUX_SPLAT_NET_CACHE, engineHost). Offline, what was fetched before still opens.
import { app } from 'electron';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

export const isUrl = (p: unknown): boolean => typeof p === 'string' && /^https?:\/\//i.test(p.trim());

/** The disk cache's root (also the engine's ARTLUX_SPLAT_NET_CACHE). */
export const netRoot = () => join(app.getPath('userData'), 'splat-net');

/** FNV-1a 64, hex — the engine's splatnet.rs `fnv1a` (its test pins "http://127.0.0.1:1/a.alsplat|1234" → 4f16989d3a2e0330). */
export function key(s: string): string {
  let h = 0xcbf29ce484222325n;
  for (const b of Buffer.from(s, 'utf8')) { h ^= BigInt(b); h = (h * 0x100000001b3n) & 0xffffffffffffffffn; }
  return h.toString(16).padStart(16, '0');
}
const folder = (url: string, size: number) => join(netRoot(), key(`${url}|${size}`));

async function put(file: string, b: Uint8Array): Promise<void> {
  try { await mkdir(dirname(file), { recursive: true }); await writeFile(`${file}.part`, b); await rename(`${file}.part`, file); } catch { /* a cache we cannot write is only slower */ }
}
async function get(file: string): Promise<Buffer | null> { try { return await readFile(file); } catch { return null; } }

/** Bytes `at .. at + len` by a range request, and the file's size (from Content-Range). A server that ignores ranges is refused. */
async function range(url: string, at: number, len: number): Promise<{ b: Buffer; size: number | null }> {
  if (len <= 0) return { b: Buffer.alloc(0), size: null };
  const r = await fetch(url, { headers: { Range: `bytes=${at}-${at + len - 1}` } });
  if (r.status !== 206) throw new Error(`the server does not answer byte ranges (HTTP ${r.status}) — host the scan where it does`);
  const total = Number((r.headers.get('content-range') ?? '').split('/').pop());
  const b = Buffer.from(await r.arrayBuffer());
  if (b.length !== len) throw new Error(`${b.length} of ${len} bytes`);
  return { b, size: Number.isFinite(total) && total > 0 ? total : null };
}

export interface NetHead { size: number; meta: any; bodyAt: number }

/** The hosted cache's header — from the network, or offline from what this machine fetched before. */
export async function head(url: string): Promise<NetHead> {
  const parse = (size: number, h: Buffer): NetHead => {
    if (h.subarray(0, 8).toString('ascii') !== 'ALSPLAT1') throw new Error('not an ArtLux splat cache (Save for streaming makes one)');
    const jl = h.readUInt32LE(8);
    return { size, meta: JSON.parse(h.subarray(12, 12 + jl).toString('utf8')), bodyAt: 12 + jl };
  };
  try {
    const a = await range(url, 0, 12);
    if (a.size == null) throw new Error('no file size in the server\'s answer');
    if (a.b.subarray(0, 8).toString('ascii') !== 'ALSPLAT1') throw new Error('not an ArtLux splat cache (Save for streaming makes one)');
    const js = await range(url, 12, a.b.readUInt32LE(8));
    const h = Buffer.concat([a.b, js.b]);
    await put(join(folder(url, a.size), 'head.bin'), h);
    await put(join(netRoot(), `${key(url)}.size`), Buffer.from(String(a.size)));
    return parse(a.size, h);
  } catch (e) {
    const size = Number((await get(join(netRoot(), `${key(url)}.size`)))?.toString().trim());
    const h = Number.isFinite(size) && size > 0 ? await get(join(folder(url, size), 'head.bin')) : null;
    if (h) { console.warn(`[splats] ${url}: ${(e as Error).message} — opened from what this machine fetched before`); return parse(size, h); }
    throw e;
  }
}

/** A section of the hosted cache (`name` in its sections), kept on disk as `<name>.bin`. */
export async function section(url: string, h: NetHead, name: string): Promise<Buffer | null> {
  const sec = h.meta?.sections?.[name];
  if (!Array.isArray(sec)) return null;
  const file = join(folder(url, h.size), `${name}.bin`);
  const have = await get(file);
  if (have && have.length === sec[1]) return have;
  const { b } = await range(url, h.bodyAt + sec[0], sec[1]);
  await put(file, b);
  return b;
}

/** Node `i`'s splats and SH — the engine's own file for it (`<i>.bin`, splats then SH), fetched and kept if missing. */
export async function node(url: string, h: NetHead, i: number, start: number, count: number, shd: number): Promise<{ g: Buffer; sh: Buffer }> {
  const B = 48;
  const gLen = count * B, hLen = count * shd;
  const file = join(folder(url, h.size), `${i}.bin`);
  const have = await get(file);
  if (have && have.length === gLen + hLen) return { g: have.subarray(0, gLen), sh: have.subarray(gLen) };
  const g = (await range(url, h.bodyAt + h.meta.sections.gpu[0] + start * B, gLen)).b;
  const sh = hLen ? (await range(url, h.bodyAt + h.meta.sections.sh[0] + start * shd, hLen)).b : Buffer.alloc(0);
  await put(file, Buffer.concat([g, sh]));
  return { g, sh };
}

// ── G9-2: a hosted PlayCanvas Streamed SOG ──────────────────────────────────────────────────────────────────────────
// `…/lod-meta.json` over chunk folders of unbundled SOG (meta.json + WebP). Mirrored file for file under
// splat-net/<key(url)>/files, so the engine builds from the mirror exactly as from a folder on disk (--splat-build
// lod-meta.json --level …) and the scan opens offline with what was fetched.

/** The URL's lod-meta.json, mirrored (offline: the mirror's) — its folder, parsed JSON and text (the cache key). */
export async function lodSogMeta(url: string): Promise<{ dir: string; meta: any; text: string }> {
  const dir = join(netRoot(), key(url), 'files');
  let text: string;
  try {
    const r = await fetch(url);
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    text = await r.text();
    await put(join(dir, 'lod-meta.json'), Buffer.from(text, 'utf8'));
  } catch (e) {
    const have = await get(join(dir, 'lod-meta.json'));
    if (!have) throw new Error(`${url}: ${(e as Error).message}`);
    console.warn(`[splats] ${url}: ${(e as Error).message} — opened from what this machine fetched before`);
    text = have.toString('utf8');
  }
  const meta = JSON.parse(text);
  if ((Number(meta?.version) || 1) > 1) throw new Error('a Streamed SOG of a newer version than this ArtLux reads');
  if (!Array.isArray(meta?.filenames) || !meta?.tree) throw new Error('not a Streamed SOG lod-meta.json');
  return { dir, meta, text };
}

/** The chunk meta.json paths one level needs (the engine's splatio.rs lodsog_files: `level` < 0 the coarsest), and the environment's. */
export function lodSogFiles(meta: any, level: number): string[] {
  const levels = Math.max(1, Number(meta?.lodLevels) || 1);
  const lv = level < 0 ? levels - 1 : Math.min(level, levels - 1);
  const used = new Set<number>();
  const stack = [meta.tree];
  while (stack.length) {
    const n = stack.pop();
    if (Array.isArray(n?.children)) stack.push(...n.children);
    const f = n?.lods?.[String(lv)]?.file;
    if (Number.isInteger(f)) used.add(f);
  }
  const out = [...used].sort((a, b) => a - b).map((i) => String(meta.filenames[i]));
  if (typeof meta.environment === 'string' && meta.environment) out.push(meta.environment);
  return out;
}

/** Every file of one level's chunk folders into the mirror (a folder already whole is not fetched again). */
export async function lodSogFetch(url: string, dir: string, meta: any, level: number): Promise<void> {
  const base = url.replace(/[?#].*$/, '').replace(/[^/]*$/, '');
  const at = (rel: string) => new URL(rel, base).toString();
  const want: string[] = [];
  for (const m of lodSogFiles(meta, level)) {
    const local = join(dir, m);
    let cm = await get(local);
    if (!cm) { const r = await fetch(at(m)); if (!r.ok) throw new Error(`${m}: HTTP ${r.status}`); cm = Buffer.from(await r.arrayBuffer()); }
    const chunk = JSON.parse(cm.toString('utf8'));
    // Its images: every `files` array in it (means, scales, quats, sh0, shN), relative to its own folder.
    const files: string[] = [];
    const walk = (o: any) => { if (!o || typeof o !== 'object') return; if (Array.isArray(o.files)) files.push(...o.files.map(String)); for (const v of Object.values(o)) if (v && typeof v === 'object') walk(v); };
    walk(chunk);
    const folder = m.replace(/[^/]*$/, '');
    for (const f of files) if (!(await get(join(dir, folder + f)))) want.push(folder + f);
    // The chunk's meta.json last of its folder (its presence says the folder is whole).
    want.push(`\u0000${m}`);
    if (!(await get(local))) await put(`${local}.pending`, cm);
  }
  let next = 0;
  const one = async () => {
    while (next < want.length) {
      const w = want[next++];
      if (w.startsWith('\u0000')) continue;
      const r = await fetch(at(w));
      if (!r.ok) throw new Error(`${w}: HTTP ${r.status}`);
      await put(join(dir, w), Buffer.from(await r.arrayBuffer()));
    }
  };
  await Promise.all(Array.from({ length: 6 }, one));
  for (const w of want) if (w.startsWith('\u0000')) { const m = w.slice(1); const p = await get(join(dir, `${m}.pending`)); if (p) await put(join(dir, m), p); }
}

// ── G9-3: one shape for a hosted capture read level by level ─────────────────────────────────────────────────────────
// A Streamed SOG, a Spark `.rad` and a 3D Tiles tileset are all MIRRORED under splat-net/<key(url)>/files, file for file
// as the server lays them out, so the engine builds from the mirror exactly as from a folder on disk (`--splat-build
// <entry> --level 0|coarse`) and the scan opens offline with what was fetched. `local(level)` is the entry the engine
// reads for that level; `fetch(level)` brings what it needs; `layered` says whether a coarse first look exists.

export interface Hosted { kind: 'lodsog' | 'rad' | 'tiles'; text: string; layered: boolean; local(level: number): string; fetch(level: number): Promise<void> }

const pathOf = (url: string) => url.replace(/[?#].*$/, '');
/** Which hosted reader a URL takes (by its path's name), or null. */
export function hostedKind(url: string): Hosted['kind'] | null {
  const p = pathOf(url).toLowerCase();
  if (p.endsWith('/lod-meta.json')) return 'lodsog';
  if (p.endsWith('.rad')) return 'rad';
  if (p.endsWith('.json')) return 'tiles';
  return null;
}

/** A whole file to `file` (streamed to disk — a .rad is hundreds of MB), atomically. */
async function download(url: string, file: string): Promise<void> {
  const r = await fetch(url);
  if (!r.ok || !r.body) throw new Error(`${url}: HTTP ${r.status}`);
  await mkdir(dirname(file), { recursive: true });
  const { createWriteStream } = await import('node:fs');
  const { Readable } = await import('node:stream');
  const { pipeline } = await import('node:stream/promises');
  await pipeline(Readable.fromWeb(r.body as any), createWriteStream(`${file}.part`));
  await rename(`${file}.part`, file);
}

export async function hosted(url: string): Promise<Hosted> {
  const kind = hostedKind(url);
  if (kind === 'lodsog') {
    const m = await lodSogMeta(url);
    return { kind, text: m.text, layered: (Number(m.meta?.lodLevels) || 1) > 1, local: () => join(m.dir, 'lod-meta.json'), fetch: (lv) => lodSogFetch(url, m.dir, m.meta, lv) };
  }
  if (kind === 'rad') return hostedRad(url);
  if (kind === 'tiles') return hostedTiles(url);
  throw new Error('not a scan this version opens from a web address (an ArtLux cache, lod-meta.json, .rad or a 3D Tiles tileset.json)');
}

// A Spark .rad (engine splatrad.rs): 'RAD0' + JSON (padded to 8), then 64K-splat chunks — inside the file at `offset`, or
// each its own `.radc` beside it (`filename`). Its tree is stored root first, so CHUNK 0 alone is a coarse cut of the
// whole scene: the first look is the header + chunk 0 (one range request, a few MB), the finest the whole file.
async function hostedRad(url: string): Promise<Hosted> {
  const dir = join(netRoot(), key(url), 'files');
  const name = decodeURIComponent(pathOf(url).split('/').pop() || 'scan.rad');
  const headFile = join(dir, `${name}.head`);
  let head: Buffer;
  try {
    const a = await range(url, 0, 8);
    if (a.b.readUInt32LE(0) !== 0x30444152) throw new Error('not a Spark .rad (no RAD0)');
    const l = a.b.readUInt32LE(4);
    const js = await range(url, 8, ((l + 7) & ~7));
    head = Buffer.concat([a.b, js.b]);
    await put(headFile, head);
  } catch (e) {
    const have = await get(headFile);
    if (!have) throw e;
    console.warn(`[splats] ${url}: ${(e as Error).message} — opened from what this machine fetched before`);
    head = have;
  }
  const l = head.readUInt32LE(4);
  const text = head.subarray(8, 8 + l).toString('utf8');
  const meta = JSON.parse(text);
  const chunks: Array<{ offset: number; bytes: number; filename?: string }> = Array.isArray(meta?.chunks) ? meta.chunks : [];
  if (!chunks.length) throw new Error('a .rad without chunks');
  const chunked = chunks.some((c) => typeof c.filename === 'string');
  const at = head.length;   // where the chunks start (8 + the padded JSON)
  const base = pathOf(url).replace(/[^/]*$/, '');
  return {
    kind: 'rad', text, layered: !!meta.lodTree && chunks.length > 1,
    // Chunked: the header file + its .radc files (all of them, or chunk 0's). One file: the whole of it, or for the
    // coarse look a copy cut after chunk 0 (in its own folder, so the finest's download never meets it).
    local: (lv) => (chunked || lv >= 0 ? join(dir, name) : join(dir, 'coarse', name)),
    fetch: async (lv) => {
      if (chunked) {
        if (!(await get(join(dir, name)))) await put(join(dir, name), head);
        const want = lv < 0 ? chunks.slice(0, 1) : chunks;
        let next = 0;
        const one = async () => { while (next < want.length) { const c = want[next++]; const f = join(dir, c.filename!); const have = await get(f);
          if (have && have.length === c.bytes) continue; const r = await fetch(new URL(c.filename!, base).toString()); if (!r.ok) throw new Error(`${c.filename}: HTTP ${r.status}`); await put(f, Buffer.from(await r.arrayBuffer())); } };
        await Promise.all(Array.from({ length: 6 }, one));
        return;
      }
      if (lv >= 0) { const have = await get(join(dir, name)); if (!have || have.length < at + Number(meta.allChunkBytes || 0)) await download(url, join(dir, name)); return; }
      const f = join(dir, 'coarse', name);
      const c0 = chunks[0];
      const have = await get(f);
      if (have && have.length === at + c0.offset + c0.bytes) return;
      const { b } = await range(url, at + c0.offset, c0.bytes);
      await put(f, Buffer.concat([head, Buffer.alloc(c0.offset), b]));
    },
  };
}

// A 3D Tiles tileset of splat tiles (engine splattiles.rs — the SAME walk: a tile's content counts at the finest when it
// has no children or its children ADD; the coarse look is the first content down each branch; a `.json` content is an
// external tileset). Tiles must sit in or below the tileset's folder on the server (the mirror keeps that layout).
async function hostedTiles(url: string): Promise<Hosted> {
  const dir = join(netRoot(), key(url), 'files');
  const base = pathOf(url).replace(/[^/]*$/, '');
  const name = decodeURIComponent(pathOf(url).split('/').pop() || 'tileset.json');
  /** A URI of a JSON at `from` (a URL), as a URL and as its mirror path. */
  const where = (uri: string, from: string) => {
    const u = new URL(uri, from).toString();
    if (!pathOf(u).startsWith(base)) throw new Error(`${uri}: a tile outside the tileset's folder (this version mirrors tilesets whose tiles sit beside or below tileset.json)`);
    return { u, f: join(dir, ...decodeURIComponent(pathOf(u).slice(base.length)).split('/')) };
  };
  /** A JSON (the tileset, an external one): from the network, or offline from the mirror. */
  const json = async (u: string, f: string): Promise<{ text: string; v: any }> => {
    let text: string;
    try { const r = await fetch(u); if (!r.ok) throw new Error(`HTTP ${r.status}`); text = await r.text(); await put(f, Buffer.from(text, 'utf8')); }
    catch (e) { const have = await get(f); if (!have) throw new Error(`${u}: ${(e as Error).message}`); text = have.toString('utf8'); }
    return { text, v: JSON.parse(text) };
  };
  const root = await json(url, join(dir, name));
  if (!root.v?.root) throw new Error('not a 3D Tiles tileset (no root)');
  /** The content URLs (+ mirror paths) of one level. */
  const contents = async (lv: number) => {
    const out: Array<{ u: string; f: string }> = [];
    let budget = 200_000;
    const walk = async (t: any, from: string, refine: string): Promise<void> => {
      if (--budget < 0) throw new Error('3D Tiles: more than 200 000 tiles');
      if (t?.implicitTiling) throw new Error('3D Tiles implicit tiling (subtree files) is not read yet');
      const rf = typeof t?.refine === 'string' ? t.refine.toUpperCase() : refine;
      const uris: string[] = [];
      const one = (c: any) => { const s = c?.uri ?? c?.url; if (typeof s === 'string') uris.push(s); };
      if (t?.content) one(t.content);
      for (const c of t?.contents ?? []) one(c);
      const isJson = (s: string) => pathOf(s).toLowerCase().endsWith('.json');
      const draw = uris.filter((s) => !isJson(s)).map((s) => where(s, from));
      const kids: Array<{ t: any; from: string }> = (t?.children ?? []).map((c: any) => ({ t: c, from }));
      for (const s of uris.filter(isJson)) { const w = where(s, from); const e = await json(w.u, w.f); kids.push({ t: e.v?.root, from: w.u }); }
      if (lv < 0 && draw.length) { out.push(...draw); return; }
      if (lv >= 0 && draw.length && (!kids.length || rf === 'ADD')) out.push(...draw);
      for (const k of kids) await walk(k.t, k.from, rf);
    };
    await walk(root.v.root, url, 'REPLACE');
    return out;
  };
  const coarse = await contents(-1), finest = await contents(0);
  const same = coarse.length === finest.length && coarse.every((c, i) => c.u === finest[i].u);
  return {
    kind: 'tiles', text: root.text, layered: !same, local: () => join(dir, name),
    fetch: async (lv) => {
      const want = lv < 0 ? coarse : finest;
      let next = 0;
      const one = async () => { while (next < want.length) { const w = want[next++]; if (await get(w.f)) continue;
        const r = await fetch(w.u); if (!r.ok) throw new Error(`${w.u}: HTTP ${r.status}`); const b = Buffer.from(await r.arrayBuffer());
        // A .gltf's external buffers come with it.
        if (pathOf(w.u).toLowerCase().endsWith('.gltf')) { for (const bf of JSON.parse(b.toString('utf8'))?.buffers ?? []) { if (typeof bf?.uri === 'string' && !bf.uri.startsWith('data:')) { const x = where(bf.uri, w.u); if (!(await get(x.f))) { const rb = await fetch(x.u); if (!rb.ok) throw new Error(`${x.u}: HTTP ${rb.status}`); await put(x.f, Buffer.from(await rb.arrayBuffer())); } } } }
        await put(w.f, b); } };
      await Promise.all(Array.from({ length: 6 }, one));
    },
  };
}
