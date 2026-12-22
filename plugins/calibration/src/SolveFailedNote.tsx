// The projector's points did not solve to a position — said beside the points, in every flow that solves
// from them. The reason used to reach only the machine log: the RMS stayed at "—" and Next stayed grey.
import React, { useSyncExternalStore } from 'react';
import { AlertTriangle } from 'lucide-react';
import * as calibWorkspace from './calibWorkspace';

export const SolveFailedNote: React.FC<{ surfaceId: string; count: number }> = ({ surfaceId, count }) => {
  const { solveFailed } = useSyncExternalStore(calibWorkspace.subscribe, calibWorkspace.getState);
  if (solveFailed !== surfaceId || count < 4) return null;
  return (
    <div role="status" className="flex items-start gap-1.5 text-warn text-micro leading-snug">
      <AlertTriangle size={12} className="shrink-0 mt-0.5" />
      <span>These points don't give a projector position. Check that each one is on the right feature, or add more, spread across the picture and across depth.</span>
    </div>
  );
};
