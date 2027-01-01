import type { ProjectData } from './protocol';

// WHERE THE FILES OF A PROJECT ARE NAMED — the one list, for main AND the renderer. Pure: no Node, no Electron, no React.
//
// It lived in main's projectFolder.ts, and three parts of the renderer each kept their own shorter copy: the "used N×"
// count that guards a delete (services/assetLibrary), Relink (App.tsx) and the import from another project
// (services/projectImport). They fell behind: a font, the .blend a model is edited from and an HDRI were known here and
// not there, so a font in use read as unused, a relinked font kept its old path, and an imported show came without them
// (2027-01-01). Anything that needs to know which files a document names goes through these visitors.

// A non-file-path content url (blob/http/data) is never a collectable asset.
export const isFilePath = (s: unknown): s is string =>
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
export type PathMap = (path: string) => string;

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
export const CONTENT_PATHS: Record<string, readonly string[]> = {
  VIDEO: ['url'],
  IMAGE: ['url'],
  TEXT: ['textFontAsset'],   // an imported typeface; a named system family carries no path
};

/** Map every path-bearing field of ONE content object. Returns the original when nothing changed. */
export function mapContent<T>(content: T, map: PathMap): T {
  const c = content as any;
  if (!c || typeof c !== 'object' || Array.isArray(c)) return content;
  const fields = CONTENT_PATHS[c.type as string];
  if (!fields) return content;
  let next = c;
  for (const f of fields) if (isFilePath(next[f])) next = { ...next, [f]: map(next[f]) };
  return next;
}

// Surfaces: whatever their content declares (skip blob:/http:/data: live urls — isFilePath).
export function mapSurfaces<T>(surfaces: T, map: PathMap): T {
  if (!Array.isArray(surfaces)) return surfaces;
  return surfaces.map((s: any) => {
    const c = mapContent(s?.content, map);
    return c === s?.content ? s : { ...s, content: c };
  }) as T;
}

/** One model of a 3D scene. Its own function so that the usage count can say WHICH model a file belongs to. */
export function mapModel<T>(model: T, map: PathMap): T {
  const m = model as any;
  let next = m;
  if (isFilePath(m?.path)) next = { ...next, path: map(m.path) };
  if (isFilePath(m?.source)) next = { ...next, source: map(m.source) };
  return next;
}

// 3D scene: mesh model paths (planes have path '' → skipped by isFilePath's empty check), and a model's
// native .blend `source` — relativised, resolved and collected exactly like the .glb it exports to, or
// a project moved to the venue would carry the export but lose the file it is edited from.
// P3: and its HDRI environment (environmentMap.path) — a panorama the look is lit by travels with the show.
export function mapScene3D<T>(scene3D: T, map: PathMap): T {
  const s3d = scene3D as any;
  if (!s3d || typeof s3d !== 'object' || Array.isArray(s3d)) return scene3D;
  const em = s3d.environmentMap;
  const env = em && typeof em === 'object' && !Array.isArray(em) && isFilePath(em.path) ? { environmentMap: { ...em, path: map(em.path) } } : {};
  if (!Array.isArray(s3d.models)) return Object.keys(env).length ? { ...s3d, ...env } : scene3D;
  return {
    ...s3d,
    ...env,
    models: s3d.models.map((m: any) => mapModel(m, map)),
  };
}

/** One clip of a timeline: its own file and its content's. */
export function mapClip<T>(clip: T, map: PathMap): T {
  const c = clip as any;
  let n = isFilePath(c?.path) ? { ...c, path: map(c.path) } : c;
  // A generalized content clip carries the SAME SurfaceContent a surface does, so it goes through
  // the same visitor — that shared call is what stops a new content type being mapped on a surface
  // and silently missed on a clip of it.
  const mc = mapContent(c?.content, map);
  if (mc !== c?.content) n = { ...n, content: mc };
  return n;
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
export function mapTimeline<T>(tl: T, map: PathMap): T {
  const t = tl as any;
  if (!t || typeof t !== 'object' || Array.isArray(t)) return tl;
  const next = { ...t };
  if (Array.isArray(t.clips)) next.clips = t.clips.map((c: any) => mapClip(c, map));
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
export function mapAudio<T>(audio: T, map: PathMap): T {
  const a = audio as any;
  if (!a || typeof a !== 'object' || Array.isArray(a) || !Array.isArray(a.clips)) return audio;
  return {
    ...a,
    clips: a.clips.map((c: any) => (isFilePath(c?.path) ? { ...c, path: map(c.path) } : c)),
  };
}

// A Scene: a full look snapshot with its own surfaces, scene3D and timeline. Missing this is why Collect
// Assets shipped a folder whose scenes pointed at the author's D: drive — and why a file referenced ONLY from
// a scene was never copied AND never named in CollectResult.missing, because `missing` is populated from this
// very visitor (see collectInto's discovery pass).
export function mapScene<T>(scene: T, map: PathMap): T {
  const sc = scene as any;
  if (!sc || typeof sc !== 'object' || Array.isArray(sc)) return scene;
  const next = { ...sc };
  if (sc.surfaces !== undefined) next.surfaces = mapSurfaces(sc.surfaces, map);
  if (sc.scene3D !== undefined) next.scene3D = mapScene3D(sc.scene3D, map);
  if (sc.timeline !== undefined) next.timeline = mapTimeline(sc.timeline, map);
  return next;
}

export function mapAssetPaths(data: ProjectData, map0: PathMap): ProjectData {
  // G9-1: a URL (a scan hosted for streaming) is never a file path — not relativised, not made absolute (joined onto
  // the project folder it became <project>\https:\host\…), not collected, never "missing". Every visitor below goes
  // through here, so one guard covers them all.
  const map: PathMap = (p) => (/^https?:\/\//i.test(String(p).trim()) ? p : map0(p));
  const out: ProjectData = { ...data };

  out.surfaces = mapSurfaces(out.surfaces, map);
  out.scene3D = mapScene3D(out.scene3D, map);
  out.timeline = mapTimeline(out.timeline, map);

  if (Array.isArray(out.scenes)) out.scenes = out.scenes.map((sc) => mapScene(sc, map));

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
