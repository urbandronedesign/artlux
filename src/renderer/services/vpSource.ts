// VP3-1 — the `uvProjFrom` tag for a TRACKED CAMERA (`'vp:<cameraId>'`). Dependency-free on purpose: projectImport
// must stay loadable by a plain tsc + node harness, so it cannot pull three through vpProjection.ts.
// The prefix IS the type tag: a ProjectorOutput's surfaceId never starts with it, so both kinds of source share the
// field with no migration. Anything that reads `uvProjFrom` as a surface id asks isVpSource() first.

import type { SceneModel } from '../../../shared/protocol';

export const VP_SOURCE_PREFIX = 'vp:';

export const isVpSource = (from: string | undefined | null): from is string =>
  typeof from === 'string' && from.startsWith(VP_SOURCE_PREFIX);
export const vpSourceOf = (cameraId: string): string => VP_SOURCE_PREFIX + cameraId;
/** The camera a model's projection follows, or undefined (not projected, or not from a tracked camera). */
export function vpFollowOf(m: Pick<SceneModel, 'uvMode' | 'uvProjFrom'>): string | undefined {
  return m.uvMode === 'projected' && isVpSource(m.uvProjFrom) ? m.uvProjFrom.slice(VP_SOURCE_PREFIX.length) : undefined;
}
