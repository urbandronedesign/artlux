// UX6 (plans/vp-ux.md §5.3) — SHOOT MODE'S ACTIONS: the one place a take-time control does its work. The Shoot panel
// (VpShoot.tsx) and the OSC routes (vpOsc.ts) both call these, so a button and a remote mean exactly the same thing.
//
// What each one writes:
//   • world switch, exposure → a STAGE EDIT (vpStore.saveStage → vpStage.editStage): saved with the show, like a look;
//   • freeze, hide inner     → LIVE STATE in vpStore (never saved; see there for how each reaches the engine).
// Every action answers with a result in words, so a refusal is never silent — the panel toasts it, OSC logs it.

import type { VpStage } from '../../../shared/protocol';
import * as vpStore from './vpStore';
import { EXPOSURE_RANGE } from './vpStage';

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
  if (on && st.outer.mode === 'none') return no(`${st.name} has no outside view — hiding the inner would leave the screens black`);
  vpStore.setInnerHidden(st.camera, on);
  return OK;
}
