import { dialog, type BrowserWindow } from 'electron';
import { closeSync, copyFileSync, cpSync, existsSync, mkdirSync, openSync, readdirSync, readSync, statSync } from 'node:fs';
import { captureFolder, SPLAT_EXTS } from './splatFiles';
import * as fsp from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { basename, dirname, extname, isAbsolute, join, relative, sep } from 'node:path';
import type { ProjectData, CollectResult, NewProjectFolder, AssetEntry, AssetType, AssetImportResult } from '../../shared/protocol';

// Portable-project support: a project is a *folder* containing `project.artlux` plus
// an `assets/{video,models,images}/` tree. Asset paths are stored relative to the
// project folder (the file's directory) when they live inside it, and resolved back to
// absolute on load — so the renderer always works with absolute paths. "Collect Assets"
// copies external assets into the tree and rewrites references to point inside it.

export const PROJECT_FILENAME = 'project.artlux';

const ASSET_CATEGORIES: Record<string, string[]> = {
  video: ['mp4', 'webm', 'mov', 'mkv'],
  models: ['glb', 'gltf', 'blend'], // a .blend is the SOURCE of a model (SceneModel.source) — it travels too
  images: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp'],
  // wav/aiff/flac/ogg decode NATIVELY in the JUCE engine; mp3 is CONFORMED to a cached WAV on the way in
  // (plugins/audio/src/conformFormats.ts explains why the JUCE mp3 flag is deliberately off). AAC/m4a are
  // still absent: nothing conforms a bare .m4a today, so importing one would draw a clip that cannot sound.
  audio: ['wav', 'aiff', 'aif', 'flac', 'ogg', 'mp3'],
  tracking: ['lblob'], // recorded LiDAR-blob takes
  // Fonts a show CARRIES. A TEXT surface can name a family installed on the machine, which costs
  // nothing and is lost the moment the show moves; importing the file instead makes the typeface part
  // of the project folder, so the venue machine renders what was designed.
  fonts: ['ttf', 'otf', 'ttc', 'woff', 'woff2'],
  // G1-2 (plans/engine-g-gaussian-splats.md): Gaussian-splat captures — a scanned venue travels with the show. The
  // MULTI-FILE ones (XGRIDS LCC / LCC2, an unzipped SOG) are collected as their whole folder (collectInto): one file of
  // them is no capture. No library type: a capture is a scene model, as a venue GLB's export is.
  splats: [...SPLAT_EXTS],
};

// Library asset type → assets/ sub-folder (category).
const TYPE_CATEGORY: Record<AssetType, string> = {
  video: 'video', image: 'images', model: 'models', take: 'tracking', audio: 'audio', font: 'fonts',
};

// …and back: category → the library type an entry in ProjectData.assets gets. `tracking` is absent ON
// PURPOSE — a recorded take's library entry IS its Timeline.trackingTakes row (assetLibrary.takeToAsset
// aggregates them for display), so minting an assets[] entry for a `.lblob` would show the take twice
// and give the second copy no take to play. Anything this map has no answer for is left alone.
const CATEGORY_TYPE: Record<string, AssetType> = {
  video: 'video', images: 'image', models: 'model', audio: 'audio', fonts: 'font',
};

// Path identity for library de-duplication (Windows: separators + case). Mirrors the renderer's
// assetLibrary.normPath — both sides must agree or a scan re-adds what the library already has.
const normKey = (p: string): string => (p || '').replace(/\\/g, '/').toLowerCase();

function categoryFor(path: string): string | null {
  const ext = extname(path).slice(1).toLowerCase();
  for (const [cat, exts] of Object.entries(ASSET_CATEGORIES)) if (exts.includes(ext)) return cat;
  return null;
}

// A non-file-path content url (blob/http/data) is never a collectable asset.
const isFilePath = (s: unknown): s is string =>
  typeof s === 'string' && s.length > 0 && !/^(blob:|https?:|data:)/i.test(s);

// ---- The single source of truth for where asset paths live in a project ----------
// Visits every asset path string, replacing it with map(value) (return the same string to leave it
// unchanged). Mutates a shallow-cloned copy so the input isn't touched.
//
// EXPRESSED AS PER-CONTAINER VISITORS ON PURPOSE. A Scene is a full look snapshot with its OWN
// surfaces, scene3D and timeline — every one of them carrying collectable paths. Written inline (as
// this used to be), the moment scenes needed the timeline walker too there would be TWO lists of
// "where paths live", and the next field added to Timeline would be remembered in one and forgotten
// in the other. (Wave B adds Timeline.audio — see mapTimeline.)
//
// EVERY HELPER MUST BE TOTAL OVER GARBAGE. This runs on every load of a possibly hand-edited file:
// `scenes` may be `{}`, a scene may be `null`, a scene's `timeline` may be a string, `audio.clips` may
// be a number. It must NEVER throw. (The renderer's sibling, normalizeTimeline, had FOUR separate
// crash-on-load paths of exactly this shape.) The main process deliberately does not import renderer
// types — ProjectData.scenes is `unknown[]` and `audio` is `unknown` — hence the `any` casts, matching
// the file's existing style.
type PathMap = (path: string) => string;

// ⚠ WHICH SurfaceContent FIELDS HOLD A FILE PATH, BY CONTENT TYPE — the ONE list, read by the one
// visitor below, which BOTH surfaces and timeline clips go through.
//
// It is one table because it was two rules, spelled out separately in mapSurfaces and in mapTimeline's
// clip branch — and a type added to one of them would simply be missed by the other, mapped on a
// surface and not on a clip of the same content. The failure is the silent kind this file has already
// shipped twice (the audio bed, the audio-only scene): relativize, resolve AND collect all skip the
// path together, so the file is baked to the authoring machine, is not copied into the folder, and is
// NOT reported in CollectResult.missing. The show simply looks wrong at the venue.
//
// ADD A ROW HERE the day a content type gains a field naming a file on disk. verify:invariants checks
// that every such field is listed.
const CONTENT_PATHS: Record<string, readonly string[]> = {
  VIDEO: ['url'],
  IMAGE: ['url'],
  TEXT: ['textFontAsset'],   // an imported typeface; a named system family carries no path
};

/** Map every path-bearing field of ONE content object. Returns the original when nothing changed. */
function mapContent(content: unknown, map: PathMap): unknown {
  const c = content as any;
  if (!c || typeof c !== 'object' || Array.isArray(c)) return content;
  const fields = CONTENT_PATHS[c.type as string];
  if (!fields) return content;
  let next = c;
  for (const f of fields) if (isFilePath(next[f])) next = { ...next, [f]: map(next[f]) };
  return next;
}

// Surfaces: whatever their content declares (skip blob:/http:/data: live urls — isFilePath).
function mapSurfaces(surfaces: unknown, map: PathMap): unknown {
  if (!Array.isArray(surfaces)) return surfaces;
  return surfaces.map((s: any) => {
    const c = mapContent(s?.content, map);
    return c === s?.content ? s : { ...s, content: c };
  });
}

// 3D scene: mesh model paths (planes have path '' → skipped by isFilePath's empty check), and a model's
// native .blend `source` — relativised, resolved and collected exactly like the .glb it exports to, or
// a project moved to the venue would carry the export but lose the file it is edited from.
// P3: and its HDRI environment (environmentMap.path) — a panorama the look is lit by travels with the show.
function mapScene3D(scene3D: unknown, map: PathMap): unknown {
  const s3d = scene3D as any;
  if (!s3d || typeof s3d !== 'object' || Array.isArray(s3d)) return scene3D;
  const em = s3d.environmentMap;
  const env = em && typeof em === 'object' && !Array.isArray(em) && isFilePath(em.path) ? { environmentMap: { ...em, path: map(em.path) } } : {};
  if (!Array.isArray(s3d.models)) return Object.keys(env).length ? { ...s3d, ...env } : scene3D;
  return {
    ...s3d,
    ...env,
    models: s3d.models.map((m: any) => {
      let next = m;
      if (isFilePath(m?.path)) next = { ...next, path: map(m.path) };
      if (isFilePath(m?.source)) next = { ...next, source: map(m.source) };
      return next;
    }),
  };
}

// Timeline: video clip paths + generalized content-clip urls + the recorded tracking-take library
// (.lblob sidecars). Both placed clips and unplaced bin takes carry collectable paths, so map them
// together.
//
// ⚠ WAVE B adds `Timeline.audio` (per-timeline audio clips). Its clips' `path` is mapped HERE — this
// one function is what makes relativize/resolve/collect all see it, on the global timeline AND on
// every scene's, because mapAssetPaths calls it from both places. Adding it is ONE line next to the
// others below (`if (t.audio) next.audio = mapAudio(t.audio, map);`) and nothing else: there is
// deliberately NO "nothing path-bearing" early bail here. An earlier draft bailed out when a timeline
// had neither `clips` nor `trackingTakes` arrays — which is exactly the shape of a music-only scene
// (defaultTimeline() mints `clips: []`, and an audio-only timeline has no takes), so its audio paths
// would have been silently skipped by relativize, resolve AND collect: a silent bed in the venue with
// nothing in CollectResult.missing to warn anyone. Each field guards itself instead; the cost of the
// bail's absence is one shallow spread for an empty timeline, on load/save only.
function mapTimeline(tl: unknown, map: PathMap): unknown {
  const t = tl as any;
  if (!t || typeof t !== 'object' || Array.isArray(t)) return tl;
  const next = { ...t };
  if (Array.isArray(t.clips)) next.clips = t.clips.map((c: any) => {
    let n = isFilePath(c?.path) ? { ...c, path: map(c.path) } : c;
    // A generalized content clip carries the SAME SurfaceContent a surface does, so it goes through
    // the same visitor — that shared call is what stops a new content type being mapped on a surface
    // and silently missed on a clip of it.
    const mc = mapContent(c?.content, map);
    if (mc !== c?.content) n = { ...n, content: mc };
    return n;
  });
  if (Array.isArray(t.trackingTakes)) {
    next.trackingTakes = t.trackingTakes.map((r: any) => (isFilePath(r?.path) ? { ...r, path: map(r.path) } : r));
  }
  // This timeline's OWN audio (Wave B) — same clip shape as the bed, same visitor. The guard only
  // short-circuits mapAudio(undefined) for a pre-Wave-B file on the way IN; it is not a promise that the
  // key stays absent — normalizeTimeline() mints `audio: {tracks:[],clips:[]}` on load, so every project
  // this build SAVES carries the key on every timeline. mapAudio is itself total over garbage anyway (a
  // string, a number, `{clips: null}` come back untouched).
  if (t.audio !== undefined) next.audio = mapAudio(t.audio, map);
  return next;
}

// An AudioMix's clips (the global bed today; a timeline's own audio in Wave B — same shape, same
// visitor). AudioClip.path's own comment claims it is "relative on disk — like every asset path";
// until this landed nothing made it so: the bed's paths were written ABSOLUTE, baked to the authoring
// machine, never resolved on load, and never copied or reported missing by Collect Assets.
function mapAudio(audio: unknown, map: PathMap): unknown {
  const a = audio as any;
  if (!a || typeof a !== 'object' || Array.isArray(a) || !Array.isArray(a.clips)) return audio;
  return {
    ...a,
    clips: a.clips.map((c: any) => (isFilePath(c?.path) ? { ...c, path: map(c.path) } : c)),
  };
}

function mapAssetPaths(data: ProjectData, map0: PathMap): ProjectData {
  // G9-1: a URL (a scan hosted for streaming) is never a file path — not relativised, not made absolute (joined onto
  // the project folder it became <project>\https:\host\…), not collected, never "missing". Every visitor below goes
  // through here, so one guard covers them all.
  const map: PathMap = (p) => (/^https?:\/\//i.test(String(p).trim()) ? p : map0(p));
  const out: ProjectData = { ...data };

  out.surfaces = mapSurfaces(out.surfaces, map) as ProjectData['surfaces'];
  out.scene3D = mapScene3D(out.scene3D, map) as ProjectData['scene3D'];
  out.timeline = mapTimeline(out.timeline, map) as ProjectData['timeline'];

  // Scenes: each is a full look snapshot with its own surfaces, scene3D and timeline. Missing this is
  // why Collect Assets shipped a folder whose scenes pointed at the author's D: drive — and why a file
  // referenced ONLY from a scene was never copied AND never named in CollectResult.missing, because
  // `missing` is populated from this very visitor (see collectInto's discovery pass).
  if (Array.isArray(out.scenes)) {
    out.scenes = out.scenes.map((sc: any) => {
      if (!sc || typeof sc !== 'object' || Array.isArray(sc)) return sc;
      const next = { ...sc };
      if (sc.surfaces !== undefined) next.surfaces = mapSurfaces(sc.surfaces, map);
      if (sc.scene3D !== undefined) next.scene3D = mapScene3D(sc.scene3D, map);
      if (sc.timeline !== undefined) next.timeline = mapTimeline(sc.timeline, map);
      return next;
    });
  }

  // The global audio bed (Wave 3) — ProjectData.audio.
  if (out.audio !== undefined) out.audio = mapAudio(out.audio, map);

  // Managed asset library: every entry's path (incl. unused entries).
  if (Array.isArray(out.assets)) {
    out.assets = out.assets.map((a: any) => (isFilePath(a?.path) ? { ...a, path: map(a.path) } : a));
  }

  // Pre-rendered surfaces (ProjectData.bakes) — the same shape as the library above, and the same
  // consequence if it is skipped: relativize, resolve AND collect would all miss the file together,
  // so the render would stay on the authoring machine, would not be copied into the folder, and would
  // NOT appear in CollectResult.missing. A clean bill of health on a project whose baked surfaces are
  // all black. `.mp4` is already a known category, so nothing else here needs to change.
  if (Array.isArray(out.bakes)) {
    out.bakes = out.bakes.map((b: any) => {
      let n = isFilePath(b?.path) ? { ...b, path: map(b.path) } : b;
      // A transparent bake is TWO files, and missing the second one loses the alpha while leaving a
      // perfectly playable colour video behind — the failure would look like "the transparency broke"
      // rather than like a missing asset.
      if (isFilePath(n?.mattePath)) n = { ...n, mattePath: map(n.mattePath) };
      return n;
    });
  }

  return out;
}

const toPosix = (p: string) => p.split(sep).join('/');

/**
 * EVERY asset path the document references — for the media scheme's allowlist (src/main/mediaAccess).
 *
 * Deliberately built on `mapAssetPaths`, the same visitor `resolveAssets` uses, rather than as its own
 * walk: the allowlist must admit exactly what the loader resolves, and a second traversal would drift
 * the first time an asset-bearing field was added. Failure by drift here means "the operator's video
 * is silently black", which is the kind of bug that costs a show. Sharing the visitor makes a new
 * field reach both places in one edit, or neither.
 *
 * The map function is the identity — we are here for the side effect of being shown every path.
 */
export function collectAssetPaths(data: ProjectData): string[] {
  const seen = new Set<string>();
  mapAssetPaths(data, (p) => { if (p) seen.add(p); return p; });
  return [...seen];
}

// Within `root`? (and not escaping via ..)
export function isInside(root: string, abs: string): boolean {
  const rel = relative(root, abs);
  return !!rel && !rel.startsWith('..') && !isAbsolute(rel);
}

// On save: paths under the project folder → folder-relative (POSIX); others kept as-is.
export function relativizeAssets(data: ProjectData, root: string): ProjectData {
  return mapAssetPaths(data, (p) => (isAbsolute(p) && isInside(root, p) ? toPosix(relative(root, p)) : p));
}

// On load: relative paths → absolute against the project folder; absolute kept as-is.
export function resolveAssets(data: ProjectData, root: string): ProjectData {
  return mapAssetPaths(data, (p) => (isAbsolute(p) ? p : join(root, p)));
}

function scaffold(root: string): void {
  for (const cat of Object.keys(ASSET_CATEGORIES)) mkdirSync(join(root, 'assets', cat), { recursive: true });
}

// Make `root` into a project folder: the assets/ tree, and where its project file will go. It does
// NOT write project.artlux — the renderer saves a clean document there, because what "clean" means
// lives in resetToNewProject() and must not be defined twice (see App.tsx: that list drifted three
// times when it was).
//
// Split out from the dialog so a folder chosen by something OTHER than the dialog — the launcher,
// via `--new-project=` — is prepared identically. Two ways to start a project, one way to lay one out.
export function prepareNewProjectFolder(root: string): NewProjectFolder {
  mkdirSync(root, { recursive: true });
  scaffold(root);
  return { root, projectFile: join(root, PROJECT_FILENAME) };
}

export async function newProjectFolder(win: BrowserWindow | null): Promise<NewProjectFolder | null> {
  const opts = {
    title: 'New Project Folder',
    buttonLabel: 'Create Project',
    properties: ['openDirectory' as const, 'createDirectory' as const],
  };
  const res = win ? await dialog.showOpenDialog(win, opts) : await dialog.showOpenDialog(opts);
  if (res.canceled || !res.filePaths[0]) return null;
  return prepareNewProjectFolder(res.filePaths[0]);
}

// Pick a project folder and return the path to its project file (the caller loads it via
// persistence, which resolves relative asset paths and records the recent file).
export async function pickProjectFolder(win: BrowserWindow | null): Promise<string | null> {
  const opts = { title: 'Open Project Folder', properties: ['openDirectory' as const] };
  const res = win ? await dialog.showOpenDialog(win, opts) : await dialog.showOpenDialog(opts);
  if (res.canceled || !res.filePaths[0]) return null;
  const projectFile = join(res.filePaths[0], PROJECT_FILENAME);
  if (!existsSync(projectFile)) {
    const msg = {
      type: 'error' as const,
      message: 'No project found in this folder',
      detail: `Expected ${PROJECT_FILENAME} inside the selected folder.`,
    };
    if (win) await dialog.showMessageBox(win, msg); else await dialog.showMessageBox(msg);
    return null;
  }
  return projectFile;
}

// Are these two files byte-for-byte the same? Read in bounded chunks, comparing as we go.
//
// THIS IS THE IDENTITY TEST FOR ASSET DE-DUPLICATION AND IT MUST BE EXACT. It used to be
// "same basename, same byte size", which is a lottery for compressed media and a CERTAINTY for
// uncompressed audio: a WAV's size is a pure function of duration x rate x channels x depth, so
// two different 16.000 s 48k/24-bit stereo stems both called `loop.wav` are byte-size-identical
// EVERY time. uniqueDest declared them the same file, skipped the copy, and remapped the second
// clip onto the first stem's bytes — Scene B playing Room A's loop, with Collect Assets reporting
// `copied: 1, missing: []`. A clean bill of health, forever. Never weaken this back to a heuristic:
// a false positive here is a silent, self-certifying wrong-asset-on-stage.
//
// Cost: nothing at all unless a candidate ALREADY collides on name AND size (the only case that
// ever reached the old test). Then it is one sequential read of each, short-circuited at the first
// differing byte — a mismatched pair of large videos costs one chunk, not one file. A true match
// reads both in full, which is still strictly cheaper than the copyFileSync it saves. Chunked, not
// readFileSync: a 3 GB capture is not hypothetical, and readFileSync would allocate it (and throws
// outright past Node's max buffer length).
const CMP_CHUNK = 1 << 20; // 1 MiB

// Fill buf from fd, looping until it is full or EOF; returns the byte count (< buf.length only at
// EOF). readSync is allowed to come back short of what was asked for, so the two files must be
// filled to a common length before their chunks can be compared — a raw single readSync each would
// let a short read on one side alone report two identical files as different.
function readFull(fd: number, buf: Buffer): number {
  let off = 0;
  while (off < buf.length) {
    const n = readSync(fd, buf, off, buf.length - off, null);
    if (n <= 0) break;
    off += n;
  }
  return off;
}

function sameContent(a: string, b: string): boolean {
  let fa = -1;
  let fb = -1;
  try {
    fa = openSync(a, 'r');
    fb = openSync(b, 'r');
    const ba = Buffer.allocUnsafe(CMP_CHUNK);
    const bb = Buffer.allocUnsafe(CMP_CHUNK);
    for (;;) {
      const na = readFull(fa, ba);
      const nb = readFull(fb, bb);
      if (na !== nb) return false;              // one ended early — different files
      if (na === 0) return true;                // both hit EOF with everything matched
      if (ba.compare(bb, 0, nb, 0, na) !== 0) return false;
    }
  } catch (e) {
    // Unreadable / vanished / locked. Fail towards a fresh copy: a duplicated file on disk is a
    // wasted megabyte, a wrongly-reused one is the wrong stem in the room.
    console.error('[projectFolder] content compare failed', a, b, e);
    return false;
  } finally {
    if (fa >= 0) closeSync(fa);
    if (fb >= 0) closeSync(fb);
  }
}

// Pick a unique destination filename inside destDir, reusing an existing file only when it is
// byte-for-byte the SAME FILE (the ten-scenes-one-asset case must not copy ten times). Size is kept
// as the cheap pre-filter — different sizes can never be the same file, so no bytes are read — but it
// is a filter, not the verdict. See sameContent.
function uniqueDest(destDir: string, srcPath: string): { dest: string; reused: boolean } {
  const ext = extname(srcPath);
  const stem = basename(srcPath, ext);
  const srcSize = statSync(srcPath).size;
  let candidate = join(destDir, stem + ext);
  let n = 0;
  while (existsSync(candidate)) {
    if (statSync(candidate).size === srcSize && sameContent(candidate, srcPath)) {
      return { dest: candidate, reused: true };
    }
    n += 1;
    candidate = join(destDir, `${stem}-${n}${ext}`);
  }
  return { dest: candidate, reused: false };
}

// G1-2: where a capture FOLDER goes under assets/splats/ — its own name, or -1, -2 … when that name holds another
// capture. The same capture (its index file byte-identical at the same place inside) is reused, not copied twice.
function uniqueFolderDest(destDir: string, folder: string, index: string): { dest: string; reused: boolean } {
  const stem = basename(folder);
  let candidate = join(destDir, stem);
  let n = 0;
  while (existsSync(candidate)) {
    const a = join(candidate, index), b = join(folder, index);
    if (existsSync(a) && statSync(a).size === statSync(b).size && sameContent(a, b)) return { dest: candidate, reused: true };
    n += 1;
    candidate = join(destDir, `${stem}-${n}`);
  }
  return { dest: candidate, reused: false };
}

// Copy one file into <root>/assets/<cat>/ and build an AssetEntry. Files already inside assets/
// are referenced in place (no copy). Returns null on failure.
// ⚠ THE COPY IS ASYNC BUT STILL SERIAL, and both halves are deliberate. Serial because these are
// I/O-bound bulk copies: firing them in parallel at a spinning disk or a network share makes the whole
// import slower, not faster, and the byte-compare in uniqueDest only runs on a name collision. Async
// because `copyFileSync` blocked main's event loop for the duration — importing a folder of 1080p
// clips froze Art-Net pacing, the window, and everything else, for as long as the copy took.
async function copyIntoAssets(root: string, src: string, type: AssetType, name?: string): Promise<AssetEntry | null> {
  const cat = TYPE_CATEGORY[type];
  const destDir = join(root, 'assets', cat);
  mkdirSync(destDir, { recursive: true });
  try {
    let dest: string;
    if (isInside(destDir, src)) { dest = src; }
    else { const u = uniqueDest(destDir, src); dest = u.dest; if (!u.reused) await fsp.copyFile(src, dest); }
    const size = statSync(dest).size;
    return { id: randomUUID(), name: name ?? basename(dest, extname(dest)), type, path: dest, size, addedAt: new Date().toISOString() };
  } catch (e) {
    console.error('[projectFolder] import copy failed', src, e);
    return null;
  }
}

// Pick media files of a category and copy them into the project's assets/ tree → AssetEntry[].
export async function importAssets(win: BrowserWindow | null, projectFile: string, type: AssetType): Promise<AssetEntry[]> {
  const cat = TYPE_CATEGORY[type];
  if (!cat) return [];
  const opts = {
    title: `Import ${type}`,
    properties: ['openFile' as const, 'multiSelections' as const],
    filters: [{ name: type, extensions: ASSET_CATEGORIES[cat] }],
  };
  const res = win ? await dialog.showOpenDialog(win, opts) : await dialog.showOpenDialog(opts);
  if (res.canceled || !res.filePaths.length) return [];
  const root = dirname(projectFile);
  scaffold(root);
  const out: AssetEntry[] = [];
  // Serial on purpose — see copyIntoAssets. Async only so main keeps breathing between files.
  for (const src of res.filePaths) { const e = await copyIntoAssets(root, src, type); if (e) out.push(e); }
  return out;
}

// Copy a known file (e.g. a freshly-recorded take from userData) into the project's assets/ tree.
export function importAssetFile(projectFile: string, srcPath: string, type: AssetType, name?: string): Promise<AssetEntry | null> {
  const root = dirname(projectFile);
  scaffold(root);
  return copyIntoAssets(root, srcPath, type, name);
}

// ---- Bulk copy for cross-project import ---------------------------------------------------------
//
// Copy a LIST of source files into this project's assets/ tree and report where each one landed, so
// the importer can rewrite the paths it carried (docs/PROJECT-IMPORT.md).
//
// Why a bulk call rather than N × IMPORT_ASSET_FILE: a show's closure routinely reaches dozens of
// files, and each round trip is a separate IPC hop plus a separate scaffold() — but more importantly
// the de-duplication has to be decided across the WHOLE set, not per call, or the same clip reached
// from five scenes is compared and copied five times.
//
// It inherits uniqueDest's byte-exact identity test, which is not negotiable: the comment there
// records a real "silent, self-certifying wrong-asset-on-stage" where a name+size heuristic remapped
// one WAV onto another and reported success.

export async function importAssetPaths(projectFile: string, paths: string[]): Promise<AssetImportResult> {
  const root = dirname(projectFile);
  scaffold(root);
  const out: AssetImportResult = { remap: {}, entries: [], missing: [], external: [], copied: 0, bytes: 0 };
  // Keyed on the SAME normalized identity the library de-dupes on, so one file reached from five
  // scenes is copied once and every one of those five references is rewritten to the same place.
  const seen = new Map<string, string>();

  for (const src of paths) {
    if (!src) continue;
    const key = normKey(src);
    const already = seen.get(key);
    if (already) { out.remap[src] = already; continue; }

    if (!existsSync(src)) { out.missing.push(src); continue; }

    const cat = categoryFor(src);
    if (!cat) {
      // Unknown extension: leave it exactly where it is rather than dragging an unmanaged file into
      // assets/. The reference still resolves — it just is not portable, and the caller says so.
      out.external.push(src);
      out.remap[src] = src;
      seen.set(key, src);
      continue;
    }

    // 'tracking' has no CATEGORY_TYPE on purpose (a take's library row IS its trackingTakes entry),
    // but it still needs a TYPE to pick assets/tracking/ as the destination folder.
    const type: AssetType = cat === 'tracking' ? 'take' : CATEGORY_TYPE[cat];
    const entry = await copyIntoAssets(root, src, type);
    if (!entry) { out.missing.push(src); continue; }

    out.remap[src] = entry.path;
    seen.set(key, entry.path);
    if (entry.path !== src) { out.copied++; out.bytes += entry.size ?? 0; }
    // Mint a library row only for the categories the library shows. A take would otherwise appear
    // twice — once as its trackingTakes row, once as a dead assets[] entry with nothing to play.
    if (cat !== 'tracking') out.entries.push(entry);
  }

  return out;
}


// ---- Scan: adopt files dropped into assets/ by hand -------------------------------------------
// Import is the supported path, but an operator loading a show from a USB drive copies media into
// `assets/video/` in Explorer and expects the library to know about it — before this, those files were
// invisible in the Media panel forever (they only appeared if something happened to reference them and
// Collect Assets ran). Scan walks the project's own assets/ tree and returns an AssetEntry for every
// media file the library does not already have.
//
// NOTHING IS COPIED OR MOVED and no existing entry is touched: a scan only ever ADDS rows pointing at
// files that are already inside the project folder, so it is safe to run at any time and running it
// twice is a no-op. Categorisation is by EXTENSION, not by which folder the file sits in — an operator
// dropping a .mp4 into `assets/images/` still gets a video.
const SCAN_MAX_DEPTH = 8;   // assets/<cat>/<their own tree> — deep enough for any real layout
const SCAN_MAX_FILES = 5000; // a backstop against someone pointing this at a media server mount

function scanDir(dir: string, depth: number, out: string[]): void {
  if (depth > SCAN_MAX_DEPTH || out.length >= SCAN_MAX_FILES) return;
  let entries;
  try { entries = readdirSync(dir, { withFileTypes: true }); }
  catch (e) { console.error('[projectFolder] scan: unreadable dir', dir, e); return; }
  for (const d of entries) {
    if (out.length >= SCAN_MAX_FILES) return;
    if (d.name.startsWith('.')) continue;                 // .DS_Store, .git, dot-dirs
    const full = join(dir, d.name);
    // Symlinks/junctions report neither isFile nor isDirectory here, so they are skipped — which also
    // means a link loop can't send this walk spinning.
    if (d.isDirectory()) scanDir(full, depth + 1, out);
    else if (d.isFile()) out.push(full);
  }
}

// Walk <root>/assets/ and return library entries for media files not already in `knownPaths`
// (the caller passes every path the library holds today — imported assets AND recorded takes).
export function scanAssets(projectFile: string, knownPaths: string[]): AssetEntry[] {
  const root = dirname(projectFile);
  const assetsDir = join(root, 'assets');
  if (!existsSync(assetsDir)) return [];

  const files: string[] = [];
  scanDir(assetsDir, 0, files);
  if (files.length >= SCAN_MAX_FILES) console.warn(`[projectFolder] scan: stopped at ${SCAN_MAX_FILES} files under ${assetsDir}`);

  const have = new Set((knownPaths ?? []).map(normKey));
  const found: AssetEntry[] = [];
  for (const f of files) {
    const cat = categoryFor(f);
    const type = cat ? CATEGORY_TYPE[cat] : undefined;
    if (!type) continue;                                  // unknown extension, or a .lblob take
    const key = normKey(f);
    if (have.has(key)) continue;
    have.add(key);
    try {
      found.push({ id: randomUUID(), name: basename(f, extname(f)), type, path: f, size: statSync(f).size, addedAt: new Date().toISOString() });
    } catch { /* vanished between the walk and the stat — skip */ }
  }
  found.sort((a, b) => a.name.localeCompare(b.name));
  return found;
}

// Orphaned `.lblob` takes under <root>/assets/tracking/ — files present on disk that the library does
// not list. Returns PATHS ONLY, deliberately: this runs on every project open, and a take is a JSON
// blob of per-frame snapshots (the venue recordings measured here run to 4 MB and ~180 ms each), so
// reading them to learn a name and a duration would put seconds onto a startup that has a boot gate
// and a splash deadline. The renderer parses only the ones an operator chooses to adopt.
//
// ⚠ AND THIS IS WHY ADOPTION IS NOT AUTOMATIC. Deleting a take removes its row from
// Timeline.trackingTakes and LEAVES THE FILE (takeRecorder.removeTrackingTake — deliberately, so a
// delete is recoverable). An orphan is therefore indistinguishable from something thrown away, and
// takes are "the most-deleted list in the app, you record five and keep one" — so adopting silently
// would resurrect four takes in five on every launch, for ever. Surfacing them is safe; adopting them
// is the operator's call.
export function scanTakes(projectFile: string, knownPaths: string[]): string[] {
  const dir = join(dirname(projectFile), 'assets', 'tracking');
  if (!existsSync(dir)) return [];
  const have = new Set((knownPaths ?? []).map(normKey));
  const out: string[] = [];
  try {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      if (!e.isFile() || extname(e.name).toLowerCase() !== '.lblob') continue;
      const full = join(dir, e.name);
      if (!have.has(normKey(full))) out.push(full);
    }
  } catch { /* unreadable folder — report nothing rather than failing the open */ }
  return out.sort();
}

// Copy every external asset into <root>/assets/<category>/ and remap references to point there.
// Returns remapped data with *absolute* paths (the renderer applies it, then a save relativizes).
function collectInto(root: string, data: ProjectData): CollectResult {
  scaffold(root);
  const assetsDir = join(root, 'assets');

  const remap = new Map<string, string>(); // source path -> collected absolute path
  const missing = new Set<string>();       // deduped: one line per FILE in the operator's report
  let copied = 0;
  let skipped = 0;

  // First pass: discover unique source paths and copy them in.
  //
  // Every branch MUST record the source in `remap` (mapping it to itself when it stays external), or
  // the `remap.has(p)` guard below never fires for it and the SAME file is re-counted once per
  // reference. Scenes snapshot the surfaces/clips that reference a path, so one file is reached N+1
  // times in an N-scene show: without this, three genuinely missing files in a 20-scene show became a
  // 60-line window.alert (App.tsx pours `missing.join('\n')` into it) and `skipped` reported a number
  // that was a multiple of the truth. Mapping a source to itself is a no-op in the rewrite pass, and
  // the library-entry loop below already ignores anything outside assets/.
  mapAssetPaths(data, (p) => {
    if (remap.has(p)) return p; // already handled this source
    const abs = isAbsolute(p) ? p : join(root, p);
    // Already inside assets/ → nothing to do.
    if (isInside(assetsDir, abs)) { remap.set(p, abs); skipped += 1; return p; }
    // G1-2: a multi-file splat capture — its whole folder, and the reference into the copy (its index or meta file).
    const folder = existsSync(abs) ? captureFolder(abs) : null;
    if (folder) {
      try {
        const { dest, reused } = uniqueFolderDest(join(assetsDir, 'splats'), folder, relative(folder, abs));
        if (!reused) { mkdirSync(dirname(dest), { recursive: true }); cpSync(folder, dest, { recursive: true }); copied += 1; }
        remap.set(p, join(dest, relative(folder, abs)));
      } catch (e) {
        console.error('[projectFolder] capture folder copy failed', folder, e);
        remap.set(p, p);
        skipped += 1;
      }
      return p;
    }
    const cat = categoryFor(abs);
    if (!cat) { remap.set(p, p); skipped += 1; return p; }            // unknown type — leave external
    if (!existsSync(abs)) { remap.set(p, p); missing.add(abs); skipped += 1; return p; }
    try {
      const { dest, reused } = uniqueDest(join(assetsDir, cat), abs);
      // STILL SYNCHRONOUS HERE, unlike the import path. Collect runs inside mapAssetPaths's
      // synchronous visitor (returning the new path as it walks), so making it await would mean
      // rebuilding the visitor — and Collect is an explicit, one-off batch the operator asked for and
      // waits on, not something that happens under their hands while authoring.
      if (!reused) { copyFileSync(abs, dest); copied += 1; }
      remap.set(p, dest);
    } catch (e) {
      console.error('[projectFolder] copy failed', abs, e);
      remap.set(p, p);
      skipped += 1;
    }
    return p;
  });

  // Second pass: rewrite references to the collected copies.
  const out = mapAssetPaths(data, (p) => remap.get(p) ?? p);

  // Ensure every collected media file has a library entry, so it shows in the Media tab. Clips and
  // surfaces can reference files that were never imported (e.g. dragged straight onto the timeline);
  // without this they play but stay invisible in the library. Takes live in trackingTakes, not here.
  const have = new Set<string>((out.assets ?? []).map((a) => normKey(a?.path)));
  const added: AssetEntry[] = [];
  for (const dest of new Set(remap.values())) {
    if (!isInside(assetsDir, dest)) continue;          // only in-project files belong in the library
    const cat = categoryFor(dest);
    const type = cat ? CATEGORY_TYPE[cat] : undefined;
    if (!type) continue;                               // unknown type, or a tracking take → skip
    const key = normKey(dest);
    if (have.has(key)) continue;
    have.add(key);
    try {
      added.push({ id: randomUUID(), name: basename(dest, extname(dest)), type, path: dest, size: statSync(dest).size, addedAt: new Date().toISOString() });
    } catch { /* file vanished between passes — skip */ }
  }
  if (added.length) out.assets = [...(out.assets ?? []), ...added];

  return { data: out, copied, skipped, missing: [...missing] };
}

// In-place: collect into the project's own folder (the destructive path — the renderer confirms first).
export function collectAssets(projectFile: string, data: ProjectData): CollectResult {
  return collectInto(dirname(projectFile), data);
}

// Non-destructive: pick a fresh folder and collect a self-contained copy there, leaving the current
// project + working directory untouched. Returns the CollectResult plus the copy's project-file path;
// null if the user cancels (or declines to overwrite an existing project in the chosen folder).
export async function collectAssetsToFolder(win: BrowserWindow | null, data: ProjectData): Promise<(CollectResult & { projectFile: string }) | null> {
  const opts = { title: 'Collect a Copy to Folder', buttonLabel: 'Collect Here', properties: ['openDirectory' as const, 'createDirectory' as const] };
  const res = win ? await dialog.showOpenDialog(win, opts) : await dialog.showOpenDialog(opts);
  if (res.canceled || !res.filePaths[0]) return null;
  const root = res.filePaths[0];
  const projectFile = join(root, PROJECT_FILENAME);
  if (existsSync(projectFile)) {
    const warn = { type: 'warning' as const, buttons: ['Cancel', 'Overwrite'], defaultId: 0, cancelId: 0, message: 'This folder already contains a project.', detail: `${projectFile} will be overwritten.` };
    const c = win ? await dialog.showMessageBox(win, warn) : await dialog.showMessageBox(warn);
    if (c.response !== 1) return null;
  }
  return { ...collectInto(root, data), projectFile };
}
