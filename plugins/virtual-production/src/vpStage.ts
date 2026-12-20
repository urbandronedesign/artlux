// UX3 (plans/vp-ux.md §3) — THE VP STAGE COMPILER. Pure: no React, no host, no IPC — so it is unit-tested on its own
// (scripts/test-vp-stage.ts) and the plugin is only the thing that applies what it returns.
//
// A Stage is the operator's INTENT — "Camera A looks at Wall 1 and Wall 2, which show World X; outside the lens, the
// world from a stage eye". The engine never reads it. This file turns it into the PRIMITIVES the engine already reads
// (VP1–VP3, unchanged), the same doctrine as a context manifest compiled into the dock tree:
//   • the INNER surface — a Virtual camera (VP_CAMERA) surface showing the world from the camera, in the Stage's Look;
//   • each SCREEN model — bound to that surface, projected from the camera (`uvProjFrom 'vp:<cam>'`), its edge feather
//     (`uvProjSoft`) and its outside view (`uvProjUnder`);
//   • the WORLD models — `vpWorld: true`;
//   • the camera's OVERSCAN;
//   • for an outer frustum from a stage eye: a FIXED camera (the eye) and a second Virtual camera surface from it.
//
// THREE RULES, each guarded by the unit test:
//   1. IDEMPOTENT. Compiling what a compile produced changes nothing — so the plugin can run it whenever it likes.
//   2. IT TOUCHES ONLY WHAT IT NAMES. It creates and deletes only `stage.managed` things, writes only the fields above on
//      the screens/world/camera the Stage lists, and leaves every other surface, model and camera byte-identical.
//   3. A HAND EDIT IS NEVER SILENTLY REVERTED. The plan separates CREATES (a managed thing is missing — a scene recall
//      or a delete took it; recreating loses nothing) from CHANGES (something exists and disagrees with the Stage —
//      maybe the operator's work). The plugin applies creates on its own and shows changes as "Modified outside the
//      Stage — Re-apply / Keep". `adopt` is Keep: the Stage takes the document's side.

import type { VpProjectData, VpStage, TrackedCamera, SceneModel } from '../../../shared/protocol';

/** The `uvProjFrom` tag of a tracked camera — core's (src/renderer/services/vpSource.ts), repeated as a literal because
 *  a plugin does not import core services (vpStore does the same). */
const VP_PREFIX = 'vp:';
const fromOf = (cameraId: string): string => VP_PREFIX + cameraId;
export const VP_CAMERA_TYPE = 'VP_CAMERA';
/** VP-K K7: a green-screen Stage's managed pieces — the camera's picture and its key (the plugin's own content types). */
export const VP_SDI_TYPE = 'VP_SDI';
export const VP_KEY_TYPE = 'VP_KEY';
/** VP-K K7-3: the SDI program outs the Stages ask for, as the engine reads them (the VP message's `sdiOuts`): a green
 *  screen plays its KEY surface (composite, or key & fill), a wall its camera view. A Stage whose surface is not made
 *  yet asks for nothing. */
export function sdiOuts(stages: readonly VpStage[]): { id: string; surface: string; device: string; mode: string; keyFill: boolean }[] {
  return stages.filter((s) => s.programOut).flatMap((s) => {
    const surface = isGreen(s) ? s.managed.keySurface : s.managed.innerSurface;
    return surface ? [{ id: `sdi-${s.id}`, surface, device: s.programOut!.device ?? '', mode: s.programOut!.mode ?? 'auto', keyFill: isGreen(s) && s.programOut!.keyFill === true }] : [];
  });
}
/** The display modes an SDI program out offers (sdiout.rs MODES — the same names). */
export const SDI_MODES = ['1080p23.98', '1080p24', '1080p25', '1080p29.97', '1080p30', '1080p50', '1080p59.94', '1080p60', '1080i50', '1080i59.94', '720p50', '720p59.94', '720p60', '2160p25', '2160p50'] as const;

/** A green-screen Stage? (absent kind = a wall: every Stage made before K7.) */
export const isGreen = (s: VpStage): boolean => s.kind === 'greenscreen';
/** The key fields a green-screen Stage OWNS on its Key (everything else there — strength, AI, finishing… — is the
 *  operator's, never compared or written). */
const KEY_OWNED = ['plate', 'background', 'camera', 'screenIds'] as const;

/** The surface fields the compiler reads and writes (a structural subset of the renderer's Surface). */
export interface StageSurface {
  id: string; name: string;
  x: number; y: number; width: number; height: number; rotation: number; zIndex: number;
  content: { type: string; vpCameraId?: string; look?: 'simple' | 'full'; opacity?: number; vpExposure?: number; [k: string]: unknown };
  aspect?: string;
  [k: string]: unknown;
}

/** What the compiler reads. */
export interface StageDoc {
  vp: VpProjectData;
  surfaces: readonly StageSurface[];
  models: readonly SceneModel[];
}

/** One difference between the Stage and the document, in the operator's words. */
export interface StageIssue {
  kind: 'create' | 'change' | 'missing';
  /** What it is about: a surface, a model or a camera id. */
  target: { type: 'surface' | 'model' | 'camera'; id: string };
  /** One line, verbs and names ("Wall L is no longer projected from Camera 1"). */
  what: string;
}

/** What applying a Stage means. Every field is a full replacement of what it names, never a merge the host must do. */
export interface StagePlan {
  /** The new VP record (cameras + this Stage), or null when unchanged. */
  vp: VpProjectData | null;
  /** Surfaces to create or replace (full objects). */
  upsertSurfaces: StageSurface[];
  /** Surfaces to delete (only ever ids the Stage created). */
  removeSurfaces: string[];
  /** Per-model field patches — a key set to `undefined` CLEARS that field. */
  models: Record<string, Partial<SceneModel>>;
  issues: StageIssue[];
}

export interface CompileOptions {
  /** 'all' = make the document match the Stage (an edit, Re-apply). 'creates' = only recreate missing managed pieces —
   *  what the plugin does on its own (rule 3). */
  apply: 'all' | 'creates';
  /** A fresh id for a managed piece, given the readable one it would like (`<stage id>-inner` / `-outer` / `-eye`):
   *  the plugin returns it as is when free, so a project file can name the pieces before they exist. Injected so the
   *  test is deterministic. */
  newId: (wanted: string) => string;
}

// ── Defaults ────────────────────────────────────────────────────────────────────────────────────
/** Overscan and feather presets (plans/vp-ux.md §7.1 step 6) — the "Handheld" one is the new Stage's default. */
export const STAGE_PRESETS = {
  handheld: { overscan: 0.2, feather: 0.05 },
  tripod: { overscan: 0.1, feather: 0.03 },
} as const;

/** UX6: Shoot mode's exposure range, in stops either way. */
export const EXPOSURE_RANGE = 4;

/** UX6: every model a Stage's world presets name, the active world's included. */
export const presetModels = (stage: VpStage): Set<string> => new Set([...(stage.worlds ?? []).flatMap((w) => w.models), ...stage.world.models]);
/** UX6: the preset whose models ARE the active world (same set), if any. */
export function activeWorld(stage: VpStage): { id: string; name: string; models: string[] } | undefined {
  const cur = [...stage.world.models].sort().join('|');
  return (stage.worlds ?? []).find((w) => [...w.models].sort().join('|') === cur);
}

/** A new Stage: the first tracked (non-fixed) camera that no other Stage uses, Handheld inner, outer from a stage eye. */
export function newStage(vp: VpProjectData, id: string, name: string): VpStage {
  const used = new Set((vp.stages ?? []).map((s) => s.camera));
  const tracked = vp.cameras.filter((c) => c.source.kind !== 'fixed' && !isEye(vp, c.id));
  const cam = tracked.find((c) => !used.has(c.id)) ?? tracked[0];
  return {
    id, name, camera: cam?.id ?? '', screens: [],
    world: { models: [], look: 'simple' },
    inner: { ...STAGE_PRESETS.handheld },
    outer: { mode: 'stageEye' },
    managed: {},
  };
}

/** Read a stored Stage defensively (an older or hand-edited file may hold anything). */
export function normalizeStage(s: Partial<VpStage>, i: number): VpStage {
  const num = (x: unknown, d: number, lo: number, hi: number): number => (typeof x === 'number' && Number.isFinite(x) ? Math.max(lo, Math.min(hi, x)) : d);
  const ids = (x: unknown): string[] => (Array.isArray(x) ? x.filter((v): v is string => typeof v === 'string' && v !== '') : []);
  const str = (x: unknown): string | undefined => (typeof x === 'string' && x ? x : undefined);
  const stops = (x: unknown): number => (typeof x === 'number' && Number.isFinite(x) ? Math.round(Math.max(-EXPOSURE_RANGE, Math.min(EXPOSURE_RANGE, x)) * 100) / 100 : 0);
  const mode = s.outer?.mode === 'surface' || s.outer?.mode === 'none' ? s.outer.mode : 'stageEye';
  return {
    id: String(s.id ?? `stage-${i + 1}`),
    name: String(s.name ?? `Stage ${i + 1}`),
    ...(s.kind === 'greenscreen' ? { kind: 'greenscreen' as const } : {}),
    ...(s.recordMedia === false ? { recordMedia: false } : {}),
    ...(s.programOut && typeof s.programOut === 'object' ? { programOut: {
      ...(str(s.programOut.device) ? { device: str(s.programOut.device) } : {}), ...(str(s.programOut.mode) ? { mode: str(s.programOut.mode) } : {}),
      ...(s.programOut.keyFill === true ? { keyFill: true } : {}) } } : {}),
    camera: typeof s.camera === 'string' ? s.camera : '',
    screens: ids(s.screens),
    world: { models: ids(s.world?.models), look: s.world?.look === 'full' ? 'full' : 'simple' },
    // UX6: world presets, kept only when there are some (an untouched Stage saves as before).
    ...(Array.isArray(s.worlds) && s.worlds.length ? { worlds: s.worlds.filter((w) => w && typeof w === 'object').map((w, k) => ({ id: String(w.id ?? `w${k + 1}`), name: String(w.name ?? `World ${k + 1}`), models: ids(w.models) })) } : {}),
    inner: { overscan: num(s.inner?.overscan, STAGE_PRESETS.handheld.overscan, 0, 1), feather: num(s.inner?.feather, STAGE_PRESETS.handheld.feather, 0, 0.5), ...(stops(s.inner?.exposure) ? { exposure: stops(s.inner?.exposure) } : {}) },
    outer: { mode, ...(mode === 'surface' && str(s.outer?.surfaceId) ? { surfaceId: str(s.outer?.surfaceId) } : {}), ...(mode === 'stageEye' && stops(s.outer?.exposure) ? { exposure: stops(s.outer?.exposure) } : {}) },
    managed: {
      ...(str(s.managed?.innerSurface) ? { innerSurface: str(s.managed?.innerSurface) } : {}),
      ...(str(s.managed?.outerSurface) ? { outerSurface: str(s.managed?.outerSurface) } : {}),
      ...(str(s.managed?.eye) ? { eye: str(s.managed?.eye) } : {}),
      ...(str(s.managed?.feedSurface) ? { feedSurface: str(s.managed?.feedSurface) } : {}),
      ...(str(s.managed?.keySurface) ? { keySurface: str(s.managed?.keySurface) } : {}),
    },
  };
}

/** Is this camera a stage eye some Stage created (listed apart from the tracked cameras)? */
export const isEye = (vp: VpProjectData, cameraId: string): boolean => (vp.stages ?? []).some((s) => s.managed.eye === cameraId);

/** Which Stage made this surface or camera, if any — the "Managed by Stage A" badge. */
export function managedBy(vp: VpProjectData | undefined, id: string): VpStage | undefined {
  return (vp?.stages ?? []).find((s) => s.managed.innerSurface === id || s.managed.outerSurface === id || s.managed.eye === id || s.managed.feedSurface === id || s.managed.keySurface === id);
}

// ── The compiler ────────────────────────────────────────────────────────────────────────────────
const fmtStops = (x: number): string => `${x > 0 ? '+' : ''}${x.toFixed(1)} stops`;
const nameOf = (doc: StageDoc, type: 'model' | 'camera' | 'surface', id: string): string =>
  (type === 'model' ? doc.models.find((m) => m.id === id)?.name
    : type === 'camera' ? doc.vp.cameras.find((c) => c.id === id)?.name
      : doc.surfaces.find((s) => s.id === id)?.name) || id;

/** The fields a Stage sets on a screen, given the inner surface, the camera and the outside view. */
function screenFields(stage: VpStage, inner: string, under: SceneModel['uvProjUnder']): Partial<SceneModel> {
  return {
    surfaceId: inner, layerId: undefined,
    uvMode: 'projected', uvProjFrom: fromOf(stage.camera),
    uvProjSoft: stage.inner.feather,
    uvProjUnder: under,
  };
}
/** Compare a screen's field with what the Stage wants. `uvProjUnder` compares only its persisted half (surfaceId,
 *  from) — `view`/`eye` are derived on the way out and never written. Absent and 0 are the same feather. */
function sameField(key: keyof SceneModel, have: unknown, want: unknown): boolean {
  if (key === 'uvProjSoft') return (Number(have) || 0) === (Number(want) || 0);
  if (key === 'uvProjUnder') {
    const h = have as SceneModel['uvProjUnder'], w = want as SceneModel['uvProjUnder'];
    return (h?.surfaceId ?? '') === (w?.surfaceId ?? '') && (h?.from ?? '') === (w?.from ?? '');
  }
  return (have ?? undefined) === (want ?? undefined);
}

/** A new managed surface's rect: a 16:9-ish tile in a corner of the stage canvas, stacked, on top. The rect does not
 *  change what the screens show (they bind the surface itself) — it is where the surface sits in the 2D stage. */
function managedRect(doc: StageDoc, cam: TrackedCamera | undefined, slot: number): Pick<StageSurface, 'x' | 'y' | 'width' | 'height' | 'rotation' | 'zIndex'> & { aspect?: string } {
  const [rw, rh] = cam?.sensor.resolution ?? [1920, 1080];
  const ratio = rw > 0 && rh > 0 ? rh / rw : 9 / 16;
  const width = 0.3;
  const z = doc.surfaces.reduce((m, s) => Math.max(m, s.zIndex), -1) + 1 + slot;
  return { x: 0.02 + slot * 0.32, y: 0.02, width, height: Math.min(0.9, width * ratio), rotation: 0, zIndex: z, ...(Math.abs(ratio - 9 / 16) < 0.01 ? { aspect: '16:9' } : {}) };
}

/**
 * Compile one Stage against the document. Returns the plan — never mutates `doc`. With `apply: 'creates'` only the
 * missing managed pieces are in the plan's writes; every difference is still reported in `issues`.
 */
export function compileStage(stageIn: VpStage, doc: StageDoc, opt: CompileOptions): StagePlan {
  const all = opt.apply === 'all';
  const issues: StageIssue[] = [];
  const upserts: StageSurface[] = [];
  const models: Record<string, Partial<SceneModel>> = {};
  let stage: VpStage = { ...stageIn, managed: { ...stageIn.managed } };
  let cameras = doc.vp.cameras;
  let vpChanged = false;
  const cam = cameras.find((c) => c.id === stage.camera);

  // ── The camera's overscan ──
  if (cam && (cam.overscan ?? 0) !== stage.inner.overscan) {
    issues.push({ kind: 'change', target: { type: 'camera', id: cam.id }, what: `${cam.name}'s overscan is ${Math.round((cam.overscan ?? 0) * 100)} %, the Stage says ${Math.round(stage.inner.overscan * 100)} %` });
    if (all) { cameras = cameras.map((c) => (c.id === cam.id ? { ...c, overscan: stage.inner.overscan } : c)); vpChanged = true; }
  }

  // ── A managed Virtual camera surface: create when missing, report a disagreement ──
  const surfaceById = new Map(doc.surfaces.map((s) => [s.id, s]));
  const ensureVpSurface = (key: 'innerSurface' | 'outerSurface', cameraId: string, label: string, slot: number, exposure: number): string => {
    const ev = exposure ? { vpExposure: exposure } : {};
    let id = stage.managed[key];
    const have = id ? surfaceById.get(id) : undefined;
    const look = stage.world.look === 'full' ? 'full' as const : undefined;
    if (!have) {
      if (!id) { id = opt.newId(`${stage.id}-${key === 'innerSurface' ? 'inner' : 'outer'}`); stage = { ...stage, managed: { ...stage.managed, [key]: id } }; vpChanged = true; }
      issues.push({ kind: 'create', target: { type: 'surface', id }, what: `create the ${label} surface` });
      upserts.push({
        id, name: `${stage.name} — ${label}`,
        ...managedRect(doc, cameras.find((c) => c.id === cameraId), slot),
        content: { type: VP_CAMERA_TYPE, vpCameraId: cameraId, opacity: 1, ...(look ? { look } : {}), ...ev },
      });
      return id;
    }
    const c = have.content;
    if (c.type === VP_CAMERA_TYPE && c.vpCameraId === cameraId && (c.look === 'full' ? 'full' : undefined) === look && (Number(c.vpExposure) || 0) !== exposure) {
      // UX6: only the exposure differs — the Shoot panel's control, said in its own words.
      issues.push({ kind: 'change', target: { type: 'surface', id: have.id }, what: `${have.name}'s exposure is ${fmtStops(Number(c.vpExposure) || 0)}, the Stage says ${fmtStops(exposure)}` });
      if (all) { const { vpExposure: _e, ...rest } = c; upserts.push({ ...have, content: { ...rest, ...ev } }); }
    } else if (c.type !== VP_CAMERA_TYPE || c.vpCameraId !== cameraId || (c.look === 'full' ? 'full' : undefined) !== look) {
      issues.push({ kind: 'change', target: { type: 'surface', id: have.id }, what: `${have.name} no longer shows the world from ${nameOf(doc, 'camera', cameraId)}${c.type === VP_CAMERA_TYPE && c.vpCameraId === cameraId ? ` in the ${stage.world.look === 'full' ? 'Full' : 'Simple'} look` : ''}` });
      if (all) {
        const { look: _drop, vpExposure: _e, ...rest } = c;
        upserts.push({ ...have, content: { ...rest, type: VP_CAMERA_TYPE, vpCameraId: cameraId, ...(look ? { look } : {}), ...ev } });
      }
    }
    return have.id;
  };

  // ── K7: a green-screen Stage's Camera feed + Key (created when missing; on the Key only the fields the Stage owns) ──
  const ensureGreen = (c: TrackedCamera): void => {
    let feed = stage.managed.feedSurface;
    if (!feed || !surfaceById.has(feed)) {
      if (!feed) { feed = opt.newId(`${stage.id}-feed`); stage = { ...stage, managed: { ...stage.managed, feedSurface: feed } }; vpChanged = true; }
      issues.push({ kind: 'create', target: { type: 'surface', id: feed }, what: 'create the camera feed surface' });
      upserts.push({ id: feed, name: `${stage.name} — camera feed`, ...managedRect(doc, c, 1), content: { type: VP_SDI_TYPE, sdi: { input: 'decklink' } } });
    }
    const want = { plate: feed, background: stage.managed.innerSurface, camera: c.id, screenIds: [...stage.screens] };
    let key = stage.managed.keySurface;
    const have = key ? surfaceById.get(key) : undefined;
    if (!have) {
      if (!key) { key = opt.newId(`${stage.id}-key`); stage = { ...stage, managed: { ...stage.managed, keySurface: key } }; vpChanged = true; }
      issues.push({ kind: 'create', target: { type: 'surface', id: key }, what: 'create the key surface' });
      upserts.push({ id: key, name: `${stage.name} — key`, ...managedRect(doc, c, 2), content: { type: VP_KEY_TYPE, key: { ...want, uid: `key-${key}` } } });
      return;
    }
    const k = (have.content.key ?? {}) as Record<string, unknown>;
    const same = have.content.type === VP_KEY_TYPE && KEY_OWNED.every((f) => JSON.stringify(k[f] ?? null) === JSON.stringify((want as Record<string, unknown>)[f] ?? null));
    if (same) return;
    issues.push({ kind: 'change', target: { type: 'surface', id: have.id }, what: have.content.type !== VP_KEY_TYPE ? `${have.name} is no longer a key` : `${have.name} no longer keys the Stage's camera feed over its world with its screens` });
    if (all) upserts.push({ ...have, content: { ...have.content, type: VP_KEY_TYPE, key: { ...(have.content.type === VP_KEY_TYPE ? k : {}), ...want } } });
  };

  // ── Inner + outer ──
  let inner: string | undefined;
  let under: SceneModel['uvProjUnder'];
  if (cam) {
    inner = ensureVpSurface('innerSurface', cam.id, 'camera view', 0, stage.inner.exposure ?? 0);
    if (isGreen(stage)) {
      // K7: a green screen has no outside view (nothing is projected) — the world behind the key is the inner surface.
      ensureGreen(cam);
    } else if (stage.outer.mode === 'stageEye') {
      let eyeId = stage.managed.eye;
      let eye = eyeId ? cameras.find((c) => c.id === eyeId) : undefined;
      if (!eye) {
        if (!eyeId) { eyeId = opt.newId(`${stage.id}-eye`); stage = { ...stage, managed: { ...stage.managed, eye: eyeId } }; }
        issues.push({ kind: 'create', target: { type: 'camera', id: eyeId }, what: 'create the stage eye (a fixed camera)' });
        // Placed where the tracked camera's stage origin is, looking the same way, wider — a starting point the
        // operator then moves to the middle of the acting area (docs: Outside the camera's view).
        eye = {
          ...cam, id: eyeId, name: `${stage.name} eye`, source: { kind: 'fixed' },
          delayMs: 0, predictMs: 0, delayMeasured: undefined, overscan: 0, filter: { kind: 'none', minCutoff: 1, beta: 0.007 },
          nodal: { t: [0, 0, 0], r: [0, 0, 0, 1] }, fovDeg: Math.max(90, cam.fovDeg), colour: undefined,
        };
        cameras = [...cameras, eye];
        vpChanged = true;
      }
      const outer = ensureVpSurface('outerSurface', eye.id, 'outside view', 1, stage.outer.exposure ?? 0);
      under = { surfaceId: outer, from: fromOf(eye.id) };
    } else if (stage.outer.mode === 'surface' && stage.outer.surfaceId) {
      if (!surfaceById.has(stage.outer.surfaceId)) issues.push({ kind: 'missing', target: { type: 'surface', id: stage.outer.surfaceId }, what: `the outside-view surface is gone` });
      else under = { surfaceId: stage.outer.surfaceId };
    }
  } else {
    issues.push({ kind: 'missing', target: { type: 'camera', id: stage.camera }, what: stage.camera ? 'the Stage\'s tracked camera is gone' : 'no tracked camera chosen' });
  }

  // ── Screens ──
  const modelById = new Map(doc.models.map((m) => [m.id, m]));
  const worldSet = new Set(stage.world.models);
  for (const sid of stage.screens) {
    const m = modelById.get(sid);
    if (!m) { issues.push({ kind: 'missing', target: { type: 'model', id: sid }, what: `a screen of the Stage is not in the 3D scene any more` }); continue; }
    if (!inner) continue;
    // K7: a green screen is the PHYSICAL green — never projected onto, never the world (the Key reads it as its screen).
    if (isGreen(stage)) {
      if (m.vpWorld && !worldSet.has(sid)) {
        issues.push({ kind: 'change', target: { type: 'model', id: sid }, what: `${m.name || sid} is a green screen and is marked as the virtual world` });
        if (all) models[sid] = { vpWorld: undefined };
      }
      continue;
    }
    const want: Partial<SceneModel> = { ...screenFields(stage, inner, under), ...(m.vpWorld && !worldSet.has(sid) ? { vpWorld: undefined } : {}) };
    const diff: Partial<SceneModel> = {};
    for (const k of Object.keys(want) as (keyof SceneModel)[]) {
      if (!sameField(k, m[k], want[k])) (diff as Record<string, unknown>)[k] = want[k];
    }
    if (Object.keys(diff).length === 0) continue;
    issues.push({ kind: 'change', target: { type: 'model', id: sid }, what: describeScreenDiff(m, diff, doc, stage) });
    if (all) models[sid] = diff;
  }

  // ── World ──
  // UX6: with WORLD PRESETS, every preset model stays marked as the world, and visibility says which world is on —
  // the active world's models shown, the others' hidden (a parked world must never appear in the physical venue, which
  // is every unmarked model). Without presets, visibility is not the Stage's (as before UX6).
  const presets = (stage.worlds ?? []).length > 0;
  const parked = presets ? [...presetModels(stage)].filter((id) => !worldSet.has(id)) : [];
  for (const wid of [...stage.world.models, ...parked]) {
    const m = modelById.get(wid);
    if (!m) { if (worldSet.has(wid)) issues.push({ kind: 'missing', target: { type: 'model', id: wid }, what: `a world model of the Stage is not in the 3D scene any more` }); continue; }
    const want: Partial<SceneModel> = { ...(m.vpWorld === true ? {} : { vpWorld: true }) };
    if (presets) { const vis = worldSet.has(wid); if ((m.visible !== false) !== vis) want.visible = vis; }
    if (!Object.keys(want).length) continue;
    issues.push({ kind: 'change', target: { type: 'model', id: wid }, what: 'vpWorld' in want ? `${m.name || wid} is not marked as the virtual world` : want.visible ? `${m.name || wid} is hidden, but its world is the one on` : `${m.name || wid} is shown, but its world is not the one on` });
    if (all) models[wid] = { ...(models[wid] ?? {}), ...want };
  }

  const nextStage = stage;
  const stages = (doc.vp.stages ?? []).map((s) => (s.id === nextStage.id ? nextStage : s));
  if (!stages.some((s) => s.id === nextStage.id)) stages.push(nextStage);
  // A plan that writes only creates still has to persist the ids it minted for them, or the next pass mints new ones.
  const stageChanged = JSON.stringify(nextStage) !== JSON.stringify((doc.vp.stages ?? []).find((s) => s.id === nextStage.id));
  // With apply 'creates' `cameras` can only have GAINED the eye: the overscan write above is gated on `all`.
  return {
    vp: vpChanged || stageChanged ? { ...doc.vp, cameras, stages } : null,
    upsertSurfaces: all ? upserts : upserts.filter((s) => !surfaceById.has(s.id)),
    removeSurfaces: [],
    models: all ? models : {},
    issues,
  };
}

function describeScreenDiff(m: SceneModel, diff: Partial<SceneModel>, doc: StageDoc, stage: VpStage): string {
  const n = m.name || m.id;
  if ('surfaceId' in diff || 'layerId' in diff) return `${n} shows ${m.surfaceId ? nameOf(doc, 'surface', m.surfaceId) : m.layerId ? 'a timeline layer' : 'nothing'}, not the Stage's camera view`;
  if ('uvProjFrom' in diff || 'uvMode' in diff) return `${n} is not projected from ${nameOf(doc, 'camera', stage.camera)}`;
  if ('uvProjUnder' in diff) return `${n}'s outside view is not the Stage's`;
  if ('uvProjSoft' in diff) return `${n}'s edge feather is ${(m.uvProjSoft ?? 0).toFixed(2)}, the Stage says ${stage.inner.feather.toFixed(2)}`;
  if ('vpWorld' in diff) return `${n} is a screen and is marked as the virtual world`;
  return `${n} differs from the Stage`;
}

/** Changes and missing things only — what the "Modified outside the Stage" banner lists. */
export const driftOf = (plan: StagePlan): StageIssue[] => plan.issues.filter((i) => i.kind !== 'create');

// ── Edits that RELEASE what a Stage set ────────────────────────────────────────────────────────
/** The fields to clear on a screen the Stage no longer lists — only those still holding the Stage's values (rule 3:
 *  a field the operator changed since is theirs now). */
export function releaseScreen(stage: VpStage, m: SceneModel): Partial<SceneModel> {
  const out: Partial<SceneModel> = {};
  if (m.uvProjFrom === fromOf(stage.camera)) { out.uvProjFrom = undefined; out.uvMode = undefined; out.uvProjSoft = undefined; }
  if (stage.managed.innerSurface && m.surfaceId === stage.managed.innerSurface) out.surfaceId = undefined;
  const u = m.uvProjUnder;
  if (u && ((stage.managed.outerSurface && u.surfaceId === stage.managed.outerSurface) || (stage.outer.mode === 'surface' && u.surfaceId === stage.outer.surfaceId))) out.uvProjUnder = undefined;
  return out;
}

/**
 * Edit a Stage: the plan that takes the document from `prev` to `next` — the full compile of `next`, plus the releases
 * of what `prev` set and `next` no longer asks for (an unticked screen or world model, an outer frustum switched away
 * from the stage eye). `prev` null = a new Stage.
 */
export function editStage(prev: VpStage | null, next: VpStage, doc: StageDoc, newId: (p: string) => string): StagePlan {
  let stage = next;
  const extraModels: Record<string, Partial<SceneModel>> = {};
  const removeSurfaces: string[] = [];
  let cameras = doc.vp.cameras;
  if (prev) {
    for (const sid of prev.screens) {
      if (next.screens.includes(sid)) continue;
      const m = doc.models.find((x) => x.id === sid);
      if (m) extraModels[sid] = releaseScreen(prev, m);
    }
    // A world model the Stage no longer names (neither the active world nor a preset): unmarked — and shown again if a
    // preset had parked it.
    const keep = (next.worlds ?? []).length ? presetModels(next) : new Set(next.world.models);
    for (const wid of (prev.worlds ?? []).length ? presetModels(prev) : new Set(prev.world.models)) {
      if (keep.has(wid)) continue;
      const m = doc.models.find((x) => x.id === wid);
      if (!m) continue;
      const out: Partial<SceneModel> = {};
      if (m.vpWorld) out.vpWorld = undefined;
      if (m.visible === false && (prev.worlds ?? []).length && !prev.world.models.includes(wid)) out.visible = true;
      if (Object.keys(out).length) extraModels[wid] = out;
    }
    // K7 — a kind switch. To a green screen: the screens stop being projected (released like unticked ones). Back to a
    // wall: the Stage's feed and key go with it (they were its), and the screens are compiled as walls again below.
    if (!isGreen(prev) && isGreen(next)) {
      for (const sid of prev.screens) { const m = doc.models.find((x) => x.id === sid); if (m) extraModels[sid] = { ...(extraModels[sid] ?? {}), ...releaseScreen(prev, m) }; }
    }
    if (isGreen(prev) && !isGreen(next)) {
      for (const id of [prev.managed.feedSurface, prev.managed.keySurface]) if (id && doc.surfaces.some((s) => s.id === id)) removeSurfaces.push(id);
      const { feedSurface: _f, keySurface: _k, ...rest } = stage.managed;
      stage = { ...stage, managed: rest };
    }
    // Leaving the stage eye: the eye and its surface were the Stage's — remove them with it.
    if (!isGreen(next) && prev.outer.mode === 'stageEye' && next.outer.mode !== 'stageEye') {
      if (prev.managed.outerSurface) removeSurfaces.push(prev.managed.outerSurface);
      if (prev.managed.eye) cameras = cameras.filter((c) => c.id !== prev.managed.eye);
      const { outerSurface: _o, eye: _e, ...keep } = stage.managed;
      stage = { ...stage, managed: keep };
    }
    // To a green screen with a stage eye: the eye and its outside view are not used — removed with the switch.
    if (!isGreen(prev) && isGreen(next) && prev.outer.mode === 'stageEye') {
      if (prev.managed.outerSurface) removeSurfaces.push(prev.managed.outerSurface);
      if (prev.managed.eye) cameras = cameras.filter((c) => c.id !== prev.managed.eye);
      const { outerSurface: _o, eye: _e, ...keep } = stage.managed;
      stage = { ...stage, managed: keep };
    }
    // A new camera: the screens' old projection source is replaced by the compile below; the inner surface follows too.
  }
  const docForCompile: StageDoc = {
    ...doc,
    vp: { ...doc.vp, cameras, stages: (doc.vp.stages ?? []).map((s) => (s.id === stage.id ? stage : s)) },
    surfaces: doc.surfaces.filter((s) => !removeSurfaces.includes(s.id)),
  };
  if (!(doc.vp.stages ?? []).some((s) => s.id === stage.id)) docForCompile.vp = { ...docForCompile.vp, stages: [...(docForCompile.vp.stages ?? []), stage] };
  const plan = compileStage(stage, docForCompile, { apply: 'all', newId });
  const models = { ...extraModels };
  for (const [id, p] of Object.entries(plan.models)) models[id] = { ...(models[id] ?? {}), ...p };
  return {
    ...plan,
    vp: plan.vp ?? docForCompile.vp,
    removeSurfaces: [...plan.removeSurfaces, ...removeSurfaces],
    models,
  };
}

/** Delete a Stage. `removeManaged` (the operator's answer to "Remove the N things it created?") deletes the surfaces
 *  and the eye it made and releases its screens; false leaves them as ordinary surfaces/cameras the operator owns. */
export function deleteStage(stage: VpStage, doc: StageDoc, removeManaged: boolean): StagePlan {
  const models: Record<string, Partial<SceneModel>> = {};
  const removeSurfaces: string[] = [];
  let cameras = doc.vp.cameras;
  if (removeManaged) {
    for (const sid of stage.screens) {
      const m = doc.models.find((x) => x.id === sid);
      if (m) models[sid] = releaseScreen(stage, m);
    }
    for (const id of [stage.managed.innerSurface, stage.managed.outerSurface, stage.managed.feedSurface, stage.managed.keySurface]) if (id && doc.surfaces.some((s) => s.id === id)) removeSurfaces.push(id);
    if (stage.managed.eye) cameras = cameras.filter((c) => c.id !== stage.managed.eye);
  }
  return {
    vp: { ...doc.vp, cameras, stages: (doc.vp.stages ?? []).filter((s) => s.id !== stage.id) },
    upsertSurfaces: [], removeSurfaces, models, issues: [],
  };
}

/** How many things a Stage created that still exist — the number in "Remove the N things it created?". */
export function managedCount(stage: VpStage, doc: StageDoc): number {
  return [stage.managed.innerSurface, stage.managed.outerSurface, stage.managed.feedSurface, stage.managed.keySurface].filter((id) => id && doc.surfaces.some((s) => s.id === id)).length
    + (stage.managed.eye && doc.vp.cameras.some((c) => c.id === stage.managed.eye) ? 1 : 0);
}

/**
 * KEEP — the Stage takes the document's side of every difference (rule 3's other answer). Representable differences
 * become the Stage's values (an overscan, a feather, a Look, the inner surface's camera); a screen or world model the
 * operator re-purposed, or deleted, leaves the Stage; a managed surface re-pointed at another camera stops being managed.
 */
export function adoptStage(stage: VpStage, doc: StageDoc): VpStage {
  let s: VpStage = { ...stage, screens: [...stage.screens], world: { ...stage.world, models: [...stage.world.models] }, inner: { ...stage.inner }, outer: { ...stage.outer }, managed: { ...stage.managed } };
  const cam = doc.vp.cameras.find((c) => c.id === s.camera);
  if (cam) s.inner.overscan = cam.overscan ?? 0;
  const inner = s.managed.innerSurface ? doc.surfaces.find((x) => x.id === s.managed.innerSurface) : undefined;
  if (inner?.content.type === VP_CAMERA_TYPE) {
    s.world.look = inner.content.look === 'full' ? 'full' : 'simple';
    const ie = Number(inner.content.vpExposure) || 0;   // UX6
    s.inner = { ...s.inner, exposure: ie || undefined };
    if (!ie) delete s.inner.exposure;
    if (inner.content.vpCameraId && inner.content.vpCameraId !== s.camera && doc.vp.cameras.some((c) => c.id === inner.content.vpCameraId)) s.camera = inner.content.vpCameraId;
  } else if (inner) {
    s.managed = { ...s.managed, innerSurface: undefined };
  }
  const outer = s.managed.outerSurface ? doc.surfaces.find((x) => x.id === s.managed.outerSurface) : undefined;
  if (outer && (outer.content.type !== VP_CAMERA_TYPE || outer.content.vpCameraId !== s.managed.eye)) {
    s.outer = { mode: 'surface', surfaceId: outer.id };
    s.managed = { innerSurface: s.managed.innerSurface };
  } else if (outer && s.outer.mode === 'stageEye') {
    const oe = Number(outer.content.vpExposure) || 0;   // UX6
    s.outer = oe ? { ...s.outer, exposure: oe } : { mode: 'stageEye' };
  }
  // K7: a green screen is never projected — Keep keeps the screens that still exist, and the Key's camera / screens the
  // operator re-pointed become the Stage's (its plate / background stay the Stage's own pieces).
  if (isGreen(s)) {
    s.screens = s.screens.filter((sid) => doc.models.some((x) => x.id === sid));
    const key = s.managed.keySurface ? doc.surfaces.find((x) => x.id === s.managed.keySurface) : undefined;
    const k = key?.content.type === VP_KEY_TYPE ? (key.content.key ?? {}) as { camera?: string; screenIds?: string[] } : undefined;
    if (key && !k) s.managed = { ...s.managed, keySurface: undefined };
    if (k?.camera && doc.vp.cameras.some((c) => c.id === k.camera)) s.camera = k.camera;
    if (Array.isArray(k?.screenIds)) s.screens = k.screenIds.filter((sid) => doc.models.some((x) => x.id === sid));
    if (!s.managed.keySurface) { const { keySurface: _k, ...rest } = s.managed; s.managed = rest; }
    s.world.models = s.world.models.filter((wid) => doc.models.find((x) => x.id === wid)?.vpWorld === true);
    return s;
  }
  const feathers: number[] = [];
  s.screens = s.screens.filter((sid) => {
    const m = doc.models.find((x) => x.id === sid);
    if (!m) return false;
    const projected = m.uvMode === 'projected' && m.uvProjFrom === fromOf(s.camera) && (!s.managed.innerSurface || m.surfaceId === s.managed.innerSurface) && !m.layerId;
    if (projected) feathers.push(m.uvProjSoft ?? 0);
    return projected;
  });
  // One feather per Stage: Keep takes the screen that was CHANGED (the first that differs). Screens still on the old
  // value then show as drift, and Re-apply brings them to the kept one.
  const changed = feathers.find((f) => f !== s.inner.feather);
  if (changed !== undefined) s.inner.feather = changed;
  s.world.models = s.world.models.filter((wid) => doc.models.find((x) => x.id === wid)?.vpWorld === true);
  // A Stage whose outside view no longer matches what its screens show takes the first screen's outside view.
  const first = doc.models.find((x) => x.id === s.screens[0]);
  if (first && s.outer.mode !== 'stageEye') {
    const u = first.uvProjUnder;
    s.outer = u?.surfaceId && !u.from ? { mode: 'surface', surfaceId: u.surfaceId } : u?.surfaceId ? s.outer : { mode: 'none' };
  }
  return s;
}

/** Every Stage's managed pieces created when missing — the plugin's own pass (rule 3). Returns null when nothing to do. */
export function ensureStages(doc: StageDoc, newId: (p: string) => string): StagePlan | null {
  let cur: StageDoc = doc;
  const merged: StagePlan = { vp: null, upsertSurfaces: [], removeSurfaces: [], models: {}, issues: [] };
  for (const st of doc.vp.stages ?? []) {
    // A Stage that has NEVER been applied (nothing recorded in `managed` — one written into a project file by hand or by
    // a tool) gets its full first compile: there is no hand edit of its pieces to lose yet. Every later pass is creates.
    const first = !st.managed.innerSurface && !st.managed.outerSurface && !st.managed.eye && !!st.camera;
    const plan = compileStage(st, cur, { apply: first ? 'all' : 'creates', newId });
    merged.issues.push(...plan.issues);
    if (plan.vp) { merged.vp = plan.vp; cur = { ...cur, vp: plan.vp }; }
    for (const u of plan.upsertSurfaces) {
      merged.upsertSurfaces = [...merged.upsertSurfaces.filter((x) => x.id !== u.id), u];
      cur = { ...cur, surfaces: cur.surfaces.some((x) => x.id === u.id) ? cur.surfaces.map((x) => (x.id === u.id ? u : x)) : [...cur.surfaces, u] };
    }
    for (const [id, p] of Object.entries(plan.models)) merged.models[id] = { ...(merged.models[id] ?? {}), ...p };
    if (Object.keys(plan.models).length) cur = { ...cur, models: cur.models.map((m) => (plan.models[m.id] ? { ...m, ...plan.models[m.id] } : m)) };
  }
  return merged.vp || merged.upsertSurfaces.length || Object.keys(merged.models).length ? merged : null;
}
