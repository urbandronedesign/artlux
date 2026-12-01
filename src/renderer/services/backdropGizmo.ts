// P4 — whether the 3D view shows the HDRI backdrop's projection-centre gizmo (Rendering ▸ Environment ▸ Move centre).
//
// A per-session tool state, not a project setting: like picking a transform mode, it is how the operator is working
// right now, so it is neither saved with the show nor an undo step. The panel toggles it; Simulator3D reads it. One
// tiny external store so the two need no props between them (the inspector and the viewport are separate panels).
import { useSyncExternalStore } from 'react';

let on = false;
const subs = new Set<() => void>();

export function setBackdropGizmo(v: boolean): void {
  if (on === v) return;
  on = v;
  for (const f of subs) f();
}

export function useBackdropGizmo(): boolean {
  return useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => on);
}
