# Asset library & media management (architecture & usage)

A managed **media library** for all project assets — **video, image, 3D model, audio, font and recorded
[tracking take](TRACKING_TAKES.md)** — with import, previews, search, usage tracking, missing-file
detection, relink, reveal, consolidate, and drag-to-place onto the Stage and the
[timeline](TIMELINE.md). Shipped in **v0.14.0**. It builds on the existing portable-project-folder
machinery (`assets/{video,images,models,tracking}/`, relativize-on-save / resolve-on-load, Collect
Assets) rather than replacing it.

> **Design:** assets are a **persisted registry** (`ProjectData.assets`) so media lives in the library
> whether or not it's placed. **Import copies the file into the project folder** (copy-in), so a
> project is self-contained by construction. Recorded takes stay owned by the timeline
> (`Timeline.trackingTakes`); the library **aggregates** them for display. Usage is computed by
> path-equality against every place an asset path can be referenced.

<!-- audience:contributor -->

## Data model

```ts
type AssetType = 'video' | 'image' | 'model' | 'take' | 'audio';   // 'audio' added in Wave 3
interface AssetEntry {            // shared/protocol.ts (re-exported from renderer types)
  id: string; name: string; type: AssetType;
  path: string;                   // assets/<cat>/<file> (absolute in memory, relative on disk)
  size?: number; durationSec?: number; fps?: number; width?: number; height?: number; addedAt?: string;
}
// ProjectData.assets?: AssetEntry[]   — video/image/model entries (takes live in Timeline.trackingTakes)
```

**Where a file is named is decided in one place: `shared/assetPaths.ts`.** Saving, loading, Collect Assets, the
allowlist, the **used N×** count, Relink and the import from another project all go through its visitors: a surface's or
clip's content (`CONTENT_PATHS`: the film or picture, and a text's font), a model's `.glb` and the `.blend` it is edited
from, a scene's HDRI, clips, takes, sounds and bakes, in the live project and in every scene. Never write a second list:
three did, and a font in use read as unused. `npm run test:asset-paths` holds them together on real files.
`assetLibrary.usageForPath()` matches a path (normalized for Windows separators/case) to produce the **used N× / unused**
badges and the manager's clickable usage list. Takes are not a use of themselves, and an HDRI is not counted: it is no
library item.

**Collect Assets and the imports copy asynchronously, in main.** Every copy goes to a dot-prefixed temporary name and is
renamed when whole, and jobs on one project queue, so two can never pick the same free name. Collect returns the remap
(old path → new) and the new library rows; the editor applies those to its current document, never the returned snapshot.

## Where it lives

```
src/renderer/services/assetLibrary.ts   usageForPath, libraryItems (assets + takes), normPath, helpers
src/renderer/components/
  MediaPanel.tsx     THE asset UI — Mapping's `Media Library` dock tab (and Audio's browser column):
                     full-width search, import
                     buttons + Scan, type filters, the view-density switch, the grid/list, and the
                     selected-asset INSPECTOR (metadata, missing-on-disk, relink/reveal/remove, Usage)
  AssetChip.tsx      one draggable asset: a TILE (large/medium) or a ROW (list) — thumbnail
                     (thumbnailCache / BlobSparkline / icon) + badges; same drag payload either way
src/main/projectFolder.ts   importAssets (pick+copy), importAssetFile (copy a known file),
                            scanAssets (adopt hand-copied media), assets[] in mapAssetPaths
src/main/ipc.ts             IMPORT_ASSETS, IMPORT_ASSET_FILE, SCAN_ASSETS, SHOW_ITEM_IN_FOLDER, ASSET_EXISTS
src/renderer/App.tsx        assets state, import/remove/relink/use handlers, drag-to-surface
   (A separate full-screen `AssetManager.tsx` existed until 2026-07-23; it duplicated the same grid, so
    it was deleted and its detail pane folded into MediaPanel. See docs/WORKSPACE.md.)
src/renderer/components/Stage.tsx   onDropAsset: hit-tests the drop against surface rects
src/main/mediaAccess.ts     the allowlist deciding which paths artlux-media:// will serve
```

### `.artlux-cache/` — and yes, it is safe to delete

A project folder grows a `.artlux-cache/thumbs/` directory holding the little pictures behind the media
tiles and timeline filmstrips. They are **derived**, never source: each is keyed to its file's
modification time and size, so re-encoding or replacing a clip invalidates its thumbnail
automatically, and deleting the whole directory costs nothing but a re-decode the next time you look at
those clips.

It lives inside the project rather than in the app's own settings folder on purpose: **copy a project
folder to a venue machine and its thumbnails travel with it**, so the first open on show day is not
spent decoding. The dot prefix keeps **⟳ Scan** from adopting the thumbnails as library media.

### What the app is allowed to read

Media reaches the UI over the `artlux-media://` scheme rather than being read whole into memory (see
[ARCHITECTURE.md → Media transport](ARCHITECTURE.md#media-transport-srcmainmediaprotocolts--sharedmediaurlts)),
and that scheme serves **only** what the open project needs:

- everything inside the **project folder** and the app's own `userData`;
- the **exact files this project references**, wherever they live — which is why a show that points at
  a media library on another drive keeps working. Assets outside the project folder are stored as
  absolute paths on purpose (that is what `relativizeAssets` preserves), and they are admitted
  individually rather than by opening up their whole directory;
- **anything you add during the session** — an import, a **⟳ Scan**, a relink, a file picked in a dialog,
  a file dropped onto a lane in a project that has no folder to copy it into, and the folder a first
  **Save** has just created. Each is admitted the moment it arrives, one file at a time.

The list is rebuilt from scratch each time a project opens, so **closing a show revokes access to its
media**, and a playlist stepping through shows never accumulates the union of everything it has played —
the session's own additions go with it. A refused path is logged once as
`[media] refused (not in the open project)` — if a clip is unexpectedly black, that line in the log is the
thing to look for.

> **A refusal does not announce itself as one.** Downstream a `403` is indistinguishable from a file that
> will not decode: an image does not appear, a video is black, and an audio clip lands at a default length
> with a **right-trim handle that will not move** (the trim cap refuses to invent source it cannot prove
> exists). The tell is that the **Audio Bed** places the same file perfectly — it asks the native engine,
> which reads the file directly and never goes through this scheme at all. If the two disagree about one
> file, look for that log line before you suspect the file.

### IPC
| Channel | Direction | Purpose |
|---------|-----------|---------|
| `IMPORT_ASSETS(projectFile, type)` | invoke | Multi-file picker filtered by category; copies into `assets/<cat>/`; returns `AssetEntry[]`. |
| `IMPORT_ASSET_FILE(projectFile, src, type, name?)` | invoke | Copy a known file (e.g. a recorded take) into `assets/`; returns one `AssetEntry`. |
| `SCAN_ASSETS(projectFile, knownPaths[])` | invoke | Walk `assets/**` and return `AssetEntry[]` for media not already in `knownPaths`. **Copies/moves nothing** — see Scan below. |
| `SHOW_ITEM_IN_FOLDER(path)` | send | Reveal the file in the OS file manager. |
| `ASSET_EXISTS(paths[])` | invoke | `boolean[]` — drives the **missing** badge. |

Copy uses the existing `uniqueDest` (de-dupes by name/size). `categoryFor`/`ASSET_CATEGORIES` map
extensions → `assets/{video,images,models,audio,tracking,fonts,splats,environments}/`. `splats` (scans) and `environments`
(the `.hdr` / `.exr` a 3D scene is lit by) have a folder and no library type: they are chosen in the scene.

**Fonts** (`assets/fonts/`, `.ttf .otf .ttc .woff .woff2`) are the category with the sharpest reason to
exist. A [text surface](TEXT.md) can simply *name* a font family, which costs nothing and is lost the
moment the show moves: the venue machine substitutes silently and the wall reads in the wrong face.
Importing the file makes the typeface part of the project, so Collect Assets consolidates it and the
missing badge reports it like any other asset. Unlike video and images, a font is **not** droppable
onto a surface (`surfaceTypeFor` returns null for it) — a typeface is not content, it is how some
*other* content is drawn, so it is chosen from inside a text surface's own editor.

### Scan (media added by hand)

Import is the supported route in, but on a venue machine most media arrives the other way: an operator
copies files into `assets/video/` in Explorer, off a USB drive or a sync tool. Those files used to be
**invisible in the library forever** — they only ever appeared if something happened to reference them
*and* Collect Assets ran. **Scan** (the ⟳ button in the Media panel's import row) walks the project's
own `assets/` tree and adds a library entry for every media file the library doesn't have.

- **Nothing is copied, moved or rewritten** — a scan only ADDS rows pointing at files already inside the
  project folder, so it is safe to run at any time and running it twice is a no-op.
- **Recursive** (depth ≤ 8, ≤ 5000 files) — an operator's own `assets/video/act2/` sub-folder is found.
- **Typed by extension, not by folder** — an `.mp4` dropped into `assets/images/` is still a video.
- **Skipped:** dot-files, unknown extensions, and `.lblob` **takes** — a take's library entry *is* its
  `Timeline.trackingTakes` row (`takeToAsset`), so minting an `assets[]` entry would show it twice.
  Takes have **their own route in**; see below.

### Takes copied in by hand

A `.lblob` cannot be an `assets[]` row (above), so for a long time it was adopted by *nothing*: copy a
recording into `assets/tracking/` and it sat there invisible, with nothing to say so. Opening a project
now also **looks for takes the library does not list**, and the **Tracking Takes** panel offers to add
them.

- **The check is a directory listing, not a read.** A take is a JSON blob of per-frame snapshots — a
  30-second venue recording runs to about 4 MB and a fifth of a second to parse — and this happens on
  every open, behind the boot gate. Only the takes you actually add are read, and that is where their
  name and duration come from.
- **Nothing is adopted automatically, and that is deliberate.** Deleting a take removes it from the
  library but **leaves the file** (so the delete is recoverable), which makes a stray `.lblob`
  indistinguishable from one you threw away. Takes are the most-deleted list in the app — you record
  five and keep one — so adopting them silently would resurrect four of them every time you opened the
  project.
- **Adding them is a document edit**, like an import: the takes are in the library immediately, and a
  **Save** is what keeps them. Without it the banner is back next time.
- **De-duped by the take's own id**, which lives inside the file — so adding one that is already
  listed does nothing, rather than making a second row that plays the same recording.
- **De-dupe** is by normalized path (`normPath`, matching the renderer) against everything the library
  holds — imported assets *and* recorded takes.
- The result is reported in the panel ("added 3 files" / "no new media"): a scan that found nothing must
  not look like a click that did nothing.

### Drag & drop
Tiles set `dataTransfer 'application/artlux-asset' = {id,type,path}` (takes also set
`'application/artlux-take'` so the tracking-lane drop keeps working). Drop targets:
- **Stage surface** — `Stage.onDropAsset` maps the drop point to normalized stage coords against the
  container rect and picks the top-most surface under it, then sets its content to VIDEO/IMAGE.
- **Timeline lane** — `Timeline.onDropFile` reads the asset payload (video → new clip; take → tracking
  clip) in addition to OS-file drops.

### New Project is folder-based
Because import copies into the project folder, **New Project** now always prompts for a folder,
scaffolds `assets/`, and saves immediately (`handleNewProject`). The old separate "New Project
Folder…" menu item is merged away.

<!-- audience:operator -->

## Usage

- **Open the library:** left sidebar → **Media** tab (toggle **Scene ⇄ Media**).
- **Import:** the **Video / Image / Model / Audio** buttons copy files into the project. (Takes are not
  imported — they are recorded, from the **Tracking Takes** dock or with **Ctrl+Alt+R**, and appear here
  by themselves. See [TRACKING_TAKES.md](TRACKING_TAKES.md).)
- **Scan:** copied media into `assets/` outside the app? Click **⟳ Scan** to adopt it into the library
  (see [Scan](#scan-media-added-by-hand) — it reads the folder, it never writes it).
- **Browse:** the **search box spans the top of the column**; filter by type below it; badges show
  **used N× / unused / ⚠ missing**.
- **View density:** the three buttons at the right of the filter row are Explorer's **large icons /
  medium icons / list**. Tiles auto-fill the column's width (so widening the browser column gives you
  more per row, not bigger tiles), and **list** trades thumbnails for names — the mode for finding one
  file among two hundred. The choice is saved in prefs (`WorkspaceLayout.mediaView`), not the project.
- **Place:** drag a tile onto a Stage surface or a timeline lane; or select a video/image and click
  **Use** to assign it to the selected surface.
- **Manage (⤢ → Asset Manager):** inspect metadata + **Usage** (click a surface usage to select it),
  **Relink** a moved/missing file (rewrites every reference at the old path), **Reveal in folder**,
  **Remove** (confirms if used), and **Consolidate** (re-runs Collect Assets to copy any external/
  missing media into the folder and relativize paths).

### While Collect Assets is copying

Large films take a while to copy. The app keeps running: output continues and you can go on editing. A notice,
*Collecting assets…*, stays on screen until it is done, and a second Collect is refused meanwhile.

- **Collecting into the project** then points the project, as it is at that moment, at the copies and saves it, so what
  you changed meanwhile is kept and saved too. The undo history is cleared. If you opened another project (or made a new
  one) in the meantime, nothing is changed: the copies stay in the `assets/` folder and you are told.
- **Collecting a copy to another folder** copies the project as it was when you started. If you changed it meanwhile,
  the question *Open the collected copy?* says so: save first.
- A copy that fails or is cut off leaves no half file under the file's name. If the app was closed in the middle, a
  hidden `.….part` file can remain in `assets/`; it is ignored and you can delete it.

<!-- audience:contributor -->

## Verify

`npx tsc --noEmit` → `npm run build` → launch `env -u ELECTRON_RUN_AS_NODE npm run dev`.
**New Project** → confirm folder prompt + `assets/` scaffold + save. **Media** tab → import a video,
image and GLB → files appear under `assets/<type>/` with thumbnails and an *unused* badge. Drag the
video onto a surface and onto a timeline lane → it plays / a clip is created and the badge flips to
*used*. Open the **Asset Manager**, relink a deliberately-moved file, view usage (click → selects the
surface), Consolidate. Save → reopen and confirm assets (including unused ones) restore with relative
paths.
