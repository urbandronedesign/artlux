// The placed projectors, for the calibration wizard (which imports host modules, never the store itself).
import { useMemo } from 'react';
import { useDocSlice } from '../state/docStore';
import { resolveProjector } from '../../../shared/projectorOptics';
import type { PlacedProjector, ProjectorLensSpec, ProjectorModelSpec } from '../../../shared/protocol';

export { projectorK, placedPose } from '../../../shared/projectorOptics';
export interface ResolvedProjector { placed: PlacedProjector; model: ProjectorModelSpec; lens: ProjectorLensSpec }

/** Every placed projector whose model the project knows. */
export function usePlacedProjectors(): ResolvedProjector[] {
  const rig = useDocSlice('projectorRig');
  return useMemo(() => rig.projectors.flatMap((placed) => { const r = resolveProjector(rig.models, placed); return r ? [{ placed, ...r }] : []; }), [rig]);
}
