// Does a sign-off still describe the rig? Pure: the panels and the assistant's tool ask it.

import type { CalibSignOff, ProjectorOutput } from '../../../shared/protocol';

/** A sign-off no longer describes the rig: a projector recalibrated or re-blended after it, or the rig changed. */
export function signOffStale(s: CalibSignOff, outputs: ProjectorOutput[]): boolean {
  const live = outputs.filter((o) => o.enabled && o.calibration?.poseRms != null);
  if (live.length !== s.rig.length) return true;
  return live.some((o) => {
    const r = s.rig.find((x) => x.surfaceId === o.surfaceId);
    return !r || r.calibratedAt !== o.calibration?.calibratedAt || r.blendSolvedAt !== o.blend?.solvedAt;
  });
}
