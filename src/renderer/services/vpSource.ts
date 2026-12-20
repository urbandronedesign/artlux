// VP3-1 — the `uvProjFrom` tag for a TRACKED CAMERA (`'vp:<cameraId>'`). Dependency-free on purpose: projectImport
// must stay loadable by a plain tsc + node harness, so it cannot pull three through vpProjection.ts.
// The prefix IS the type tag: a ProjectorOutput's surfaceId never starts with it, so both kinds of source share the
// field with no migration. Anything that reads `uvProjFrom` as a surface id asks isVpSource() first.

import type { Scene3D, SceneModel } from '../../../shared/protocol';

export const VP_SOURCE_PREFIX = 'vp:';

export const isVpSource = (from: string | undefined | null): from is string =>
  typeof from === 'string' && from.startsWith(VP_SOURCE_PREFIX);
export const vpSourceOf = (cameraId: string): string => VP_SOURCE_PREFIX + cameraId;
/** The camera a model's projection follows, or undefined (not projected, or not from a tracked camera). */
export function vpFollowOf(m: Pick<SceneModel, 'uvMode' | 'uvProjFrom'>): string | undefined {
  return m.uvMode === 'projected' && isVpSource(m.uvProjFrom) ? m.uvProjFrom.slice(VP_SOURCE_PREFIX.length) : undefined;
}

/**
 * VP3-2: the scene WITHOUT the virtual world's models (SceneModel.vpWorld) — what a projector window is sent. A world
 * model is drawn only by a Virtual camera surface; the physical venue never shows, occludes with or receives it.
 * The very scene given when it has none (identity kept for the per-frame callers).
 */
export function withoutVpWorld<S extends Pick<Scene3D, 'models'>>(scene: S): S {
  const models = scene.models;
  return models?.some((m) => m.vpWorld) ? { ...scene, models: models.filter((m) => !m.vpWorld) } : scene;
}
