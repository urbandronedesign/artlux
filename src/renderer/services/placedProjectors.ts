// The placed projectors, for the calibration wizard (which imports host modules, never the store itself).
import { useMemo } from 'react';
import { useDocSlice } from '../state/docStore';
import { resolveProjector } from '@artlux/projection';
import type * as pkg from '@artlux/projection';
import type { PlacedProjector, ProjectorLensSpec, ProjectorModelSpec, SoftEdge } from '../../../shared/protocol';

export { projectorK, placedPose } from '@artlux/projection';

// The package has its own copy of the saved shapes, so that it knows no app. A field added to one side only fails here, in the type check.
type Same<A, B> = (<T>() => T extends A ? 1 : 2) extends (<T>() => T extends B ? 1 : 2) ? true : never;
const _same: [Same<PlacedProjector, pkg.PlacedProjector>, Same<ProjectorModelSpec, pkg.ProjectorModelSpec>, Same<ProjectorLensSpec, pkg.ProjectorLensSpec>, Same<SoftEdge, pkg.EdgeSpec>] = [true, true, true, true]; void _same;

export interface ResolvedProjector { placed: PlacedProjector; model: ProjectorModelSpec; lens: ProjectorLensSpec }

/** Every placed projector whose model the project knows. */
export function usePlacedProjectors(): ResolvedProjector[] {
  const rig = useDocSlice('projectorRig');
  return useMemo(() => rig.projectors.flatMap((placed) => { const r = resolveProjector(rig.models, placed); return r ? [{ placed, ...r }] : []; }), [rig]);
}
