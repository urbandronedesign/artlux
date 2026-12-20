// UX6 (plans/vp-ux.md §5.3) — SHOOT MODE'S ACTIONS: the one place a take-time control does its work. The Shoot panel
// (VpShoot.tsx) and the OSC routes (vpOsc.ts) both call these, so a button and a remote mean exactly the same thing.
//
// What each one writes:
//   • world switch, exposure → a STAGE EDIT (vpStore.saveStage → vpStage.editStage): saved with the show, like a look;
//   • freeze, hide inner     → LIVE STATE in vpStore (never saved; see there for how each reaches the engine).
// Every action answers with a result in words, so a refusal is never silent — the panel toasts it, OSC logs it.

import type { VpStage, VpTake } from '../../../shared/protocol';
import * as vpStore from './vpStore';
import { EXPOSURE_RANGE, isGreen } from './vpStage';

export type ShootResult = { ok: true } | { ok: false; why: string };
const no = (why: string): ShootResult => ({ ok: false, why });
const OK: ShootResult = { ok: true };

/** The Stage Shoot mode drives: the one picked in the Shoot panel, else the first. */
export function shootStage(): VpStage | undefined {
  const all = vpStore.stages();
  return all.find((s) => s.id === vpStore.shootStageId()) ?? all[0];
}

/** Switch the world to a preset — by id, by name (case-insensitive), or by 1-based position. */
export function switchWorld(ref: string | number): ShootResult {
  const st = shootStage();
  if (!st) return no('there is no Stage');
  const ws = st.worlds ?? [];
  if (!ws.length) return no(`${st.name} has no world presets — save some under its World`);
  const s = String(ref).trim();
  const n = typeof ref === 'number' ? ref : /^\d+$/.test(s) ? Number(s) : NaN;
  const w = ws.find((x) => x.id === s) ?? ws.find((x) => x.name.toLowerCase() === s.toLowerCase()) ?? (Number.isInteger(n) && n >= 1 ? ws[n - 1] : undefined);
  if (!w) return no(`${st.name} has no world "${s}"`);
  vpStore.saveStage({ ...st, world: { ...st.world, models: [...w.models] } });
  return OK;
}

/** Set the inner or outer picture's exposure, in stops (clamped to ±EXPOSURE_RANGE, 0.1-stop steps). */
export function setExposure(which: 'inner' | 'outer', stops: number): ShootResult {
  const st = shootStage();
  if (!st) return no('there is no Stage');
  if (!Number.isFinite(stops)) return no('the exposure is not a number');
  const v = Math.round(Math.max(-EXPOSURE_RANGE, Math.min(EXPOSURE_RANGE, stops)) * 10) / 10;
  if (which === 'outer') {
    if (isGreen(st)) return no(`${st.name} is a green screen — the world behind the key is the inside picture; there is no outside view`);
    if (st.outer.mode !== 'stageEye') return no(`${st.name}'s outside view is not a stage eye — only the world from a stage eye has an exposure here`);
    if ((st.outer.exposure ?? 0) === v) return OK;
    vpStore.saveStage({ ...st, outer: v ? { ...st.outer, exposure: v } : { mode: 'stageEye' } });
    return OK;
  }
  if ((st.inner.exposure ?? 0) === v) return OK;
  const { exposure: _e, ...rest } = st.inner;
  vpStore.saveStage({ ...st, inner: v ? { ...rest, exposure: v } : rest });
  return OK;
}

/** Freeze / unfreeze the Stage's camera at its current pose. */
export function freeze(on: boolean): ShootResult {
  const st = shootStage();
  if (!st?.camera) return no('the Stage has no tracked camera');
  if (!vpStore.setFrozen(st.camera, on)) return no('the camera is not receiving tracking — there is no current pose to hold');
  return OK;
}

/** Hide / show the inner picture (the screens show the outside view alone). */
export function hideInner(on: boolean): ShootResult {
  const st = shootStage();
  if (!st?.camera) return no('the Stage has no tracked camera');
  if (on && isGreen(st)) return no(`${st.name} is a green screen — nothing is projected, so there is no inner picture to hide`);
  if (on && st.outer.mode === 'none') return no(`${st.name} has no outside view — hiding the inner would leave the screens black`);
  vpStore.setInnerHidden(st.camera, on);
  return OK;
}

// ── VP-K K7: THE KEY, for a green-screen Stage ───────────────────────────────────────────────────
// Each writes the Stage's KEY surface (`content.key`, saved with the show like any key setting) — the same fields the
// Key editor writes, so the editor, Shoot mode, the tablet and OSC can never disagree.
export const KEY_VIEWS = ['comp', 'matte', 'plate'] as const;
export const OFF_SCREEN = ['keyed', 'plate', 'world'] as const;
function stageKey(): { st: VpStage; id: string } | ShootResult {
  const st = shootStage();
  if (!st) return no('there is no Stage');
  if (!isGreen(st)) return no(`${st.name} is not a green-screen Stage — it has no key`);
  const id = st.managed.keySurface;
  if (!id || !vpStore.keyOf(id)) return no(`${st.name}'s key surface is missing — open the Stage to recreate it`);
  return { st, id };
}
const writeKey = (patch: Record<string, unknown>): ShootResult => {
  const k = stageKey();
  if ('ok' in k) return k;
  return vpStore.patchKey(k.id, patch) ? OK : no('the key could not be changed in this window');
};
/** What the key surface shows: the composite, the matte (to judge), or the plate as shot. */
export function setKeyView(v: string): ShootResult {
  const view = String(v).toLowerCase();
  if (!(KEY_VIEWS as readonly string[]).includes(view)) return no(`no key view "${v}" — comp, matte or plate`);
  return writeKey({ view: view === 'comp' ? undefined : view });
}
/** The AI assist on / off. */
export const setKeyAssist = (on: boolean): ShootResult => writeKey({ assist: on ? true : undefined });
/** Off the screen: keyed (as the rest), the plate as shot, or the world. */
export function setOffScreen(v: string): ShootResult {
  const m = String(v).toLowerCase();
  if (!(OFF_SCREEN as readonly string[]).includes(m)) return no(`no "${v}" off the screen — keyed, plate or world`);
  return writeKey({ garbage: m === 'keyed' ? undefined : m === 'plate' ? 'keep' : 'world' });
}
/** The Stage's key as Shoot mode shows it (undefined: not a green-screen Stage, or no key). */
export function keyState(): { view: string; assist: boolean; off: string } | undefined {
  const k = stageKey();
  if ('ok' in k) return undefined;
  const key = vpStore.keyOf(k.id) ?? {};
  return { view: typeof key.view === 'string' && (KEY_VIEWS as readonly string[]).includes(key.view) ? key.view : 'comp', assist: key.assist === true,
    off: key.garbage === 'keep' ? 'plate' : key.garbage === 'world' ? 'world' : 'keyed' };
}
/** The key's settings for a take's header — not the meshes, file paths or the change counters. */
function keySnapshot(st: VpStage | undefined): Record<string, unknown> | undefined {
  if (!st || !isGreen(st)) return undefined;
  const k = vpStore.keyOf(st.managed.keySurface);
  if (!k) return undefined;
  const { screens: _s, learnFile: _f, clear: _c, uid: _u, learn: _l, ...rest } = k;
  return rest;
}

// ── RECORD TAKE ─────────────────────────────────────────────────────────────────────────────────
// Every TRACKED camera is recorded (a multi-camera shoot is one take); the engine writes every sample with its timecode
// (engine vptake.rs), main picks the file inside the project and writes the CSV at stop (plugin.main.ts). Asynchronous —
// the engine answers each step — so this one returns a promise; the panel, OSC and the tablet all await it.
// The finished take is added to the project (VpProjectData.takes) — saved with the show, listed in the Takes tab.
export async function recordTake(on: boolean): Promise<ShootResult> {
  const ipc = vpStore.pluginIpc();
  if (!ipc) return no('the recorder is not available in this window');
  if (vpStore.isTakeBusy()) return no('the recorder is busy — try again in a moment');
  const run = vpStore.takeRunning();
  if (on) {
    if (run) return OK;   // already recording: pressing Record again is not an error
    const doc = vpStore.doc();
    const tracked = doc.cameras.filter((c) => c.source.kind !== 'fixed');
    if (!tracked.length) return no('there is no tracked camera to record');
    if (!tracked.some((c) => !vpStore.isStale(vpStore.pose(c.id)))) return no('no camera is receiving tracking — there would be nothing in the take');
    const st = shootStage();
    const stage = st?.name ?? null;
    const n = (doc.takes ?? []).filter((t) => (t.stage ?? null) === stage).length + 1;
    const name = `${stage ?? 'Take'} T${n}`;
    // What makes the file readable without the project: each camera's settings at the start, and the timecode input.
    const key = keySnapshot(st);
    const meta = {
      name, stage, ltc: doc.ltc ?? null, ...(key ? { key } : {}),
      cameras: tracked.map((c) => ({ id: c.id, name: c.name, axes: c.axes, fovDeg: c.fovDeg, sensor: c.sensor, overscan: c.overscan ?? 0,
        stage: c.stage, nodal: c.nodal, delayMs: c.delayMs, predictMs: c.predictMs, port: c.source.kind === 'freed' ? c.source.port : null })),
    };
    vpStore.setTakeBusy(true);
    try {
      // K7-2: a green-screen Stage records its key's plate + matte with the take (unless the Stage says not to).
      const recKey = st && isGreen(st) && st.recordMedia !== false && st.managed.keySurface && vpStore.keyOf(st.managed.keySurface) ? st.managed.keySurface : undefined;
      const r = await ipc.invoke('vp:takeStart', { projectPath: vpStore.projectPath(), name, cams: tracked.map((c) => c.id), meta, ...(recKey ? { record: { surface: recKey } } : {}) }) as { ok?: boolean; why?: string; file?: string };
      if (!r?.ok || !r.file) return no(r?.why || 'the take did not start');
      vpStore.setTakeRun({ name, file: r.file, started: Date.now(), stage, cams: tracked.map((c) => c.id), ...(key ? { key } : {}) });
      return OK;
    } finally { vpStore.setTakeBusy(false); }
  }
  if (!run) return OK;   // not recording: Stop is not an error either
  vpStore.setTakeBusy(true);
  try {
    const r = await ipc.invoke('vp:takeStop') as { ok?: boolean; why?: string; file?: string; csv?: string | null; otio?: string | null; csvWhy?: string; samples?: number; secs?: number; cams?: Record<string, unknown>; tcIn?: string | null; tcOut?: string | null; media?: VpTake['media'] };
    vpStore.setTakeRun(null);
    if (!r?.ok) return no(r?.why || 'the take did not stop cleanly');
    const doc = vpStore.doc();
    const take = {
      id: `take-${Date.now().toString(36)}`, name: run.name, file: r.file ?? run.file, csv: r.csv ?? null, ...(r.otio ? { otio: r.otio } : {}),
      ...(run.stage ? { stage: run.stage } : {}), cams: Object.keys(r.cams ?? {}).length ? Object.keys(r.cams ?? {}) : run.cams,
      started: run.started, secs: Number(r.secs) || 0, samples: Number(r.samples) || 0, tcIn: r.tcIn ?? null, tcOut: r.tcOut ?? null,
      ...(run.key ? { key: run.key } : {}),
      ...(r.media ? { media: r.media } : {}),
    };
    vpStore.setDoc({ ...doc, takes: [...(doc.takes ?? []), take] });
    if (r.media?.why) return no(`${run.name} is saved, but its plate + matte were not recorded: ${r.media.why}`);
    return r.csvWhy ? no(`${run.name} is saved, but ${r.csvWhy}`) : OK;
  } finally { vpStore.setTakeBusy(false); }
}
