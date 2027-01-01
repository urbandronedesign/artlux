import { dialog, type BrowserWindow } from 'electron';
import { existsSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { captureFolder, SPLAT_EXTS } from './splatFiles';
import * as fsp from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { basename, dirname, extname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { mapAssetPaths } from '../../shared/assetPaths';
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
  // The HDRI a 3D scene is lit by (Scene3D.environmentMap). Without this row Collect Assets counted it as an unknown
  // type and left it on the authoring machine, with nothing in the report. No library type either: it is chosen in the
  // scene, not placed from the library.
  environments: ['hdr', 'exr'],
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

// Fill buf from the file, looping until it is full or EOF; returns the byte count (< buf.length only at
// EOF). A read is allowed to come back short of what was asked for, so the two files must be
// filled to a common length before their chunks can be compared — a raw single read each would
// let a short read on one side alone report two identical files as different.
async function readFull(file: fsp.FileHandle, buf: Buffer): Promise<number> {
  let off = 0;
  while (off < buf.length) {
    const { bytesRead } = await file.read(buf, off, buf.length - off, null);
    if (bytesRead <= 0) break;
    off += bytesRead;
  }
  return off;
}

// ASYNC for the same reason the copies are: a true match of two large films reads both completely, and a
// synchronous loop over them held main's event loop (Art-Net, the windows) for all of it.
async function sameContent(a: string, b: string): Promise<boolean> {
  let fa: fsp.FileHandle | null = null;
  let fb: fsp.FileHandle | null = null;
  try {
    fa = await fsp.open(a, 'r');
    fb = await fsp.open(b, 'r');
    const ba = Buffer.allocUnsafe(CMP_CHUNK);
    const bb = Buffer.allocUnsafe(CMP_CHUNK);
    for (;;) {
      const na = await readFull(fa, ba);
      const nb = await readFull(fb, bb);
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
    await fa?.close().catch(() => {});
    await fb?.close().catch(() => {});
  }
}

// Pick a unique destination filename inside destDir, reusing an existing file only when it is
// byte-for-byte the SAME FILE (the ten-scenes-one-asset case must not copy ten times). Size is kept
// as the cheap pre-filter — different sizes can never be the same file, so no bytes are read — but it
// is a filter, not the verdict. See sameContent.
async function uniqueDest(destDir: string, srcPath: string): Promise<{ dest: string; reused: boolean }> {
  const ext = extname(srcPath);
  const stem = basename(srcPath, ext);
  const srcSize = (await fsp.stat(srcPath)).size;
  let candidate = join(destDir, stem + ext);
  let n = 0;
  while (existsSync(candidate)) {
    if ((await fsp.stat(candidate)).size === srcSize && await sameContent(candidate, srcPath)) {
      return { dest: candidate, reused: true };
    }
    n += 1;
    candidate = join(destDir, `${stem}-${n}${ext}`);
  }
  return { dest: candidate, reused: false };
}

// G1-2: where a capture FOLDER goes under assets/splats/ — its own name, or -1, -2 … when that name holds another
// capture. The same capture (its index file byte-identical at the same place inside) is reused, not copied twice.
async function uniqueFolderDest(destDir: string, folder: string, index: string): Promise<{ dest: string; reused: boolean }> {
  const stem = basename(folder);
  let candidate = join(destDir, stem);
  let n = 0;
  while (existsSync(candidate)) {
    const a = join(candidate, index), b = join(folder, index);
    if (existsSync(a) && (await fsp.stat(a)).size === (await fsp.stat(b)).size && await sameContent(a, b)) return { dest: candidate, reused: true };
    n += 1;
    candidate = join(destDir, `${stem}-${n}`);
  }
  return { dest: candidate, reused: false };
}

// ⚠ NOTHING HALF-COPIED MAY EVER STAND UNDER ITS FINAL NAME. The next run would compare it with the source, find it
// different, and write `film-1.mp4` beside it — leaving the cut-off file in the project for the scan to adopt. So every
// copy goes to a temporary name in the SAME folder (a rename there is one step, never a second copy) and takes its
// real name only when it is whole. The dot in front is what keeps scanAssets off a temporary that a killed app leaves.
async function copyWhole(src: string, dest: string, folder = false): Promise<void> {
  const tmp = join(dirname(dest), `.${randomUUID()}.part`);
  try {
    if (folder) await fsp.cp(src, tmp, { recursive: true });
    else await fsp.copyFile(src, tmp);
    await renameWhenFree(tmp, dest);
  } catch (e) {
    await fsp.rm(tmp, { recursive: true, force: true }).catch((err) => console.error('[projectFolder] temporary copy not removed', tmp, err));
    throw e;
  }
}

// On Windows a virus scanner or the indexer may hold a file just written for a moment, and the rename is refused
// (a folder especially). Waiting briefly is the difference between a finished copy and a large one thrown away.
async function renameWhenFree(from: string, to: string): Promise<void> {
  for (let n = 1; ; n++) {
    try { return await fsp.rename(from, to); }
    catch (e) {
      const code = (e as NodeJS.ErrnoException).code;
      if (n >= 8 || (code !== 'EPERM' && code !== 'EACCES' && code !== 'EBUSY')) throw e;
      await new Promise((r) => setTimeout(r, n * 100));
    }
  }
}

// ONE COPY JOB AT A TIME PER PROJECT. Now that a job gives up the event loop, a second Collect or import could pick
// the same free name before the first has written it. They queue per project folder; other projects do not wait.
const queues = new Map<string, Promise<unknown>>();
function inProject<T>(root: string, job: () => Promise<T>): Promise<T> {
  const key = normKey(resolve(root));
  const run = (queues.get(key) ?? Promise.resolve()).then(job);
  const done = run.then(() => {}, () => {}); // a failed job must not poison the ones behind it
  queues.set(key, done);
  void done.then(() => { if (queues.get(key) === done) queues.delete(key); });
  return run;
}

// Copy one file into <root>/assets/<cat>/ and build an AssetEntry. Files already inside assets/
// are referenced in place (no copy). Returns null on failure.
// ⚠ THE COPY IS ASYNC BUT STILL SERIAL, and both halves are deliberate. Serial because these are
// I/O-bound bulk copies: firing them in parallel at a spinning disk or a network share makes the whole
// import slower, not faster, and the byte-compare in uniqueDest only runs on a name collision. Async
// because `copyFileSync` blocked main's event loop for the duration — importing a folder of 1080p
// clips froze Art-Net pacing, the window, and everything else, for as long as the copy took.
// Collect Assets follows the same rule (collectInto).
async function copyIntoCategory(root: string, src: string, cat: string): Promise<string | null> {
  const destDir = join(root, 'assets', cat);
  mkdirSync(destDir, { recursive: true });
  try {
    if (isInside(destDir, src)) return src;
    const { dest, reused } = await uniqueDest(destDir, src);
    if (!reused) await copyWhole(src, dest);
    return dest;
  } catch (e) {
    console.error('[projectFolder] import copy failed', src, e);
    return null;
  }
}

function toEntry(dest: string, type: AssetType, name?: string): AssetEntry {
  return { id: randomUUID(), name: name ?? basename(dest, extname(dest)), type, path: dest, size: statSync(dest).size, addedAt: new Date().toISOString() };
}

async function copyIntoAssets(root: string, src: string, type: AssetType, name?: string): Promise<AssetEntry | null> {
  const dest = await copyIntoCategory(root, src, TYPE_CATEGORY[type]);
  try { return dest && toEntry(dest, type, name); }
  catch (e) { console.error('[projectFolder] the copy is gone', dest, e); return null; }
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
  // Serial on purpose — see copyIntoCategory. Queued AFTER the dialog, so a picker left open holds nobody up.
  await inProject(root, async () => {
    for (const src of res.filePaths) { const e = await copyIntoAssets(root, src, type); if (e) out.push(e); }
  });
  return out;
}

// Copy a known file (e.g. a freshly-recorded take from userData) into the project's assets/ tree.
export function importAssetFile(projectFile: string, srcPath: string, type: AssetType, name?: string): Promise<AssetEntry | null> {
  const root = dirname(projectFile);
  scaffold(root);
  return inProject(root, () => copyIntoAssets(root, srcPath, type, name));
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

async function folderBytes(dir: string): Promise<number> {
  let n = 0;
  for (const d of await fsp.readdir(dir, { withFileTypes: true, recursive: true })) if (d.isFile()) n += (await fsp.stat(join(d.parentPath, d.name))).size;
  return n;
}

export function importAssetPaths(projectFile: string, paths: string[]): Promise<AssetImportResult> {
  const root = dirname(projectFile);
  return inProject(root, () => importInto(root, paths));
}

async function importInto(root: string, paths: string[]): Promise<AssetImportResult> {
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

    // A multi-file splat capture is its whole folder, as in collectInto: its index alone is no capture.
    const folder = captureFolder(src);
    if (folder && !isInside(join(root, 'assets'), src)) {
      try {
        const { dest, reused } = await uniqueFolderDest(join(root, 'assets', 'splats'), folder, relative(folder, src));
        if (!reused) { mkdirSync(dirname(dest), { recursive: true }); await copyWhole(folder, dest, true); out.copied++; out.bytes += await folderBytes(dest); }
        const at = join(dest, relative(folder, src));
        out.remap[src] = at;
        seen.set(key, at);
      } catch (e) {
        console.error('[projectFolder] import: capture folder copy failed', folder, e);
        out.missing.push(src);
      }
      continue;
    }

    const cat = categoryFor(src);
    if (!cat) {
      // Unknown extension: leave it exactly where it is rather than dragging an unmanaged file into
      // assets/. The reference still resolves — it just is not portable, and the caller says so.
      out.external.push(src);
      out.remap[src] = src;
      seen.set(key, src);
      continue;
    }

    // BY CATEGORY, not by library type: a take, a scan and an HDRI have a folder and no type. (Asked for the folder of
    // no type, this threw on a scan, and the whole import with it.)
    const dest = await copyIntoCategory(root, src, cat);
    if (!dest) { out.missing.push(src); continue; }

    out.remap[src] = dest;
    seen.set(key, dest);
    if (dest !== src) { out.copied++; out.bytes += statSync(dest).size; }
    // Mint a library row only for the categories the library shows. A take would otherwise appear
    // twice — once as its trackingTakes row, once as a dead assets[] entry with nothing to play.
    const type = CATEGORY_TYPE[cat];
    if (type) out.entries.push(toEntry(dest, type));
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
// Returns remapped data with *absolute* paths, and the remap itself: the editor keeps working while this runs, so it
// applies the remap to the document it has NOW and never loads `data`, which is the document as it was at the start.
//
// ⚠ ASYNC, so the three steps are apart: the visitor cannot await (it returns the new path as it walks), so it first
// only NAMES the files, then they are copied, then it walks again to rewrite. It was one synchronous pass, and
// copyFileSync in it froze the whole app — the output relay included — for as long as the copy took.
async function collectInto(root: string, data: ProjectData): Promise<CollectResult> {
  scaffold(root);
  const assetsDir = join(root, 'assets');

  const remap = new Map<string, string>(); // source path -> collected absolute path
  const missing = new Set<string>();       // deduped: one line per FILE in the operator's report
  let copied = 0;
  let skipped = 0;

  // First: the unique source paths (collectAssetPaths gives each once, in document order), copied in SERIALLY — see
  // copyIntoCategory.
  //
  // Every branch MUST record the source in `remap` (mapping it to itself when it stays external), and each FILE is
  // counted once however many references it has. Scenes snapshot the surfaces/clips that reference a path, so one
  // file is reached N+1 times in an N-scene show: counted per reference, three genuinely missing files in a 20-scene
  // show became a 60-line report and `skipped` a number that was a multiple of the truth. Mapping a source to itself
  // is a no-op in the rewrite pass, and the library-entry loop below already ignores anything outside assets/.
  for (const p of collectAssetPaths(data)) {
    const abs = isAbsolute(p) ? p : join(root, p);
    // Already inside assets/ → nothing to do.
    if (isInside(assetsDir, abs)) { remap.set(p, abs); skipped += 1; continue; }
    // G1-2: a multi-file splat capture — its whole folder, and the reference into the copy (its index or meta file).
    const folder = existsSync(abs) ? captureFolder(abs) : null;
    if (folder) {
      try {
        const { dest, reused } = await uniqueFolderDest(join(assetsDir, 'splats'), folder, relative(folder, abs));
        if (!reused) { mkdirSync(dirname(dest), { recursive: true }); await copyWhole(folder, dest, true); copied += 1; }
        remap.set(p, join(dest, relative(folder, abs)));
      } catch (e) {
        console.error('[projectFolder] capture folder copy failed', folder, e);
        remap.set(p, p);
        skipped += 1;
      }
      continue;
    }
    const cat = categoryFor(abs);
    if (!cat) { remap.set(p, p); skipped += 1; continue; }            // unknown type — leave external
    if (!existsSync(abs)) { remap.set(p, p); missing.add(abs); skipped += 1; continue; }
    try {
      const { dest, reused } = await uniqueDest(join(assetsDir, cat), abs);
      if (!reused) { await copyWhole(abs, dest); copied += 1; }
      remap.set(p, dest);
    } catch (e) {
      console.error('[projectFolder] copy failed', abs, e);
      remap.set(p, p);
      skipped += 1;
    }
  }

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

  return { data: out, copied, skipped, missing: [...missing], remap: Object.fromEntries(remap), added };
}

// In-place: collect into the project's own folder (the destructive path — the renderer confirms first).
export function collectAssets(projectFile: string, data: ProjectData): Promise<CollectResult> {
  const root = dirname(projectFile);
  return inProject(root, () => collectInto(root, data));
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
  return { ...await inProject(root, () => collectInto(root, data)), projectFile };
}
