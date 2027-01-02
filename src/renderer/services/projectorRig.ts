// THE PLACED PROJECTORS, as edits on ProjectData.projectorRig. Pure: App applies them (it owns the document) and
// scripts/test-projector-optics.cjs runs them. Two rules live here because a caller would forget them: a placement
// always stays inside its lens (zoom, shift), and the project always carries the models it uses.

import type { PlacedProjector, ProjectorModelSpec, ProjectorRig, RigPerson } from '../../../shared/protocol';
import { clampShift, modelProblems, pictureRay, resolveProjector, throwLine } from '../../../shared/projectorOptics';
import { FIRST_PROJECTOR, SHIPPED_PROJECTORS } from '../../../shared/projectorModels';

/** Distance along a ray to the venue, or null when it hits nothing. The 3D view answers (services/venueRay). */
export type RayFn = (origin: [number, number, number], dir: [number, number, number]) => number | null;

export const emptyRig = (): ProjectorRig => ({ projectors: [], models: [] });

/** Every model that can be picked: the project's own first (they win over a shipped one of the same id). */
export const allModels = (rig: ProjectorRig, mine: ProjectorModelSpec[] = []): ProjectorModelSpec[] => {
  const out = [...rig.models];
  for (const s of [...mine, ...SHIPPED_PROJECTORS]) if (!out.some((m) => m.id === s.id)) out.push(s);
  return out;
};

/** Bring a model from this machine's own list into the project, before a projector is switched to it. */
export const withModel = (rig: ProjectorRig, m: ProjectorModelSpec | undefined): ProjectorRig =>
  (m && !allModels(rig).some((x) => x.id === m.id) ? { ...rig, models: [...rig.models, m] } : rig);

// Keep what is used and what the operator typed; a shipped model nobody uses any more need not stay in the file.
export const embed = (rig: ProjectorRig): ProjectorRig => {
  const used = new Set(rig.projectors.map((p) => p.modelId));
  return { ...rig, models: allModels(rig).filter((m) => m.custom || used.has(m.id)) };
};

const AIM: ReadonlyArray<keyof PlacedProjector> = ['position', 'rotation', 'zoom', 'shift', 'lensId', 'modelId', 'mount'];

/** Front of the body to the venue, where the centre of the picture lands. */
export function measureThrow(rig: ProjectorRig, p: PlacedProjector, ray: RayFn | null): number | null {
  const r = ray && resolveProjector(rig.models, p);
  if (!r) return null;
  const q = pictureRay(r.model, r.lens, p), hit = ray(q.origin, q.dir);
  const d = hit == null ? null : hit * q.axial + throwLine(r.lens, p.zoom).b;
  return d != null && d > 0.05 ? +d.toFixed(3) : null;
}

export function patchProjector(rig: ProjectorRig, id: string, patch: Partial<PlacedProjector>, ray: RayFn | null = null): ProjectorRig {
  const old = rig.projectors.find((p) => p.id === id);
  // Someone standing in the room is moved by the same gizmo; of its patch they take the place alone: people stay upright.
  if (!old) return patch.position && rig.people?.some((q) => q.id === id) ? patchPerson(rig, id, { position: patch.position }) : rig;
  let p: PlacedProjector = { ...old, ...patch, id };
  // One output is one machine: linking it here takes it from whichever projector had it.
  const others = (q: PlacedProjector) => (patch.outputId && q.outputId === patch.outputId ? { ...q, outputId: undefined } : q);
  const next = embed({ ...rig, projectors: rig.projectors.map((q) => (q.id === id ? p : others(q))) });
  const r = resolveProjector(next.models, p);
  if (r) {
    p = { ...p, lensId: r.lens.id, zoom: Math.min(1, Math.max(0, Number.isFinite(p.zoom) ? p.zoom : 0)), shift: clampShift(r.lens, p.mount, p.shift) };
    if (patch.throwDist == null && AIM.some((k) => k in patch)) p.throwDist = measureThrow(next, p, ray) ?? p.throwDist;
  }
  return { ...next, projectors: next.projectors.map((q) => (q.id === id ? p : q)) };
}

export function addProjector(rig: ProjectorRig, id: string, name: string, ray: RayFn | null = null, modelId = FIRST_PROJECTOR): ProjectorRig {
  const model = allModels(rig).find((m) => m.id === modelId) ?? SHIPPED_PROJECTORS[0];
  const p: PlacedProjector = {
    id, name, modelId: model.id, lensId: model.lenses[0].id,
    // In front of the scene at table height, looking at it; each new one stands beside the last.
    position: { x: rig.projectors.length * 1.2, y: 1.5, z: 8 }, rotation: { x: 0, y: 0, z: 0 },
    zoom: 0, shift: [0, 0], mount: 'table', throwDist: 8, visible: true,
  };
  return patchProjector(embed({ ...rig, projectors: [...rig.projectors, p] }), id, { position: p.position }, ray);
}

export const removeProjector = (rig: ProjectorRig, id: string): ProjectorRig =>
  embed({ ...rig, projectors: rig.projectors.filter((p) => p.id !== id), ...(rig.people ? { people: rig.people.filter((q) => q.id !== id) } : {}) });

export const LIGHT = { reflectance: 0.8, ambient: 0 };
const share = (v: unknown, lo: number, hi: number, or: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : or);
export const patchLight = (rig: ProjectorRig, patch: Partial<typeof LIGHT>): ProjectorRig => {
  const l = { ...LIGHT, ...rig.light, ...patch };
  return { ...rig, light: { reflectance: share(l.reflectance, 0.01, 1, LIGHT.reflectance), ambient: share(l.ambient, 0, 100000, 0) } };
};

export const addPerson = (rig: ProjectorRig, id: string, name: string): ProjectorRig =>
  ({ ...rig, people: [...(rig.people ?? []), { id, name, position: { x: (rig.people?.length ?? 0) * 0.8, y: 0, z: 2 }, height: 1.8 }] });
export const patchPerson = (rig: ProjectorRig, id: string, patch: Partial<RigPerson>): ProjectorRig =>
  ({ ...rig, people: (rig.people ?? []).map((q) => (q.id === id ? { ...q, ...patch, id, height: share(patch.height ?? q.height, 0.5, 2.5, 1.8) } : q)) });

/** Store a typed model and put it on `onto`. Every projector using it is brought back inside its limits. */
export function saveModel(rig: ProjectorRig, spec: ProjectorModelSpec, onto: string | null, ray: RayFn | null = null): ProjectorRig {
  if (modelProblems(spec).length) return rig;
  const m = { ...spec, custom: true };
  let next: ProjectorRig = { ...rig, models: [...rig.models.filter((x) => x.id !== m.id), m] };
  for (const p of next.projectors) if (p.id === onto || p.modelId === m.id) next = patchProjector(next, p.id, { modelId: m.id }, ray);
  return next;
}

/** What a project file holds → a rig that cannot crash the view. A projector whose model is gone is KEPT: the list says so. */
export function normalizeRig(raw: unknown): ProjectorRig {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<ProjectorRig>;
  const vec = (v: unknown): v is PlacedProjector['position'] => { const o = v as PlacedProjector['position']; return !!o && [o.x, o.y, o.z].every(Number.isFinite); };
  const usable = (m: ProjectorModelSpec) => { try { return !!m.id && modelProblems(m).length === 0; } catch { return false; } };
  const people = (Array.isArray(r.people) ? r.people : []).filter((q) => q && q.id && vec(q.position)).map((q) => ({ ...q, name: String(q.name ?? 'Person'), height: share(q.height, 0.5, 2.5, 1.8) }));
  return {
    projectors: (Array.isArray(r.projectors) ? r.projectors : []).filter((p) => p && p.id && vec(p.position) && vec(p.rotation)).map((p) => ({
      ...p, name: String(p.name ?? 'Projector'), mount: p.mount === 'ceiling' ? 'ceiling' : 'table', visible: p.visible !== false,
      zoom: Number.isFinite(p.zoom) ? Math.min(1, Math.max(0, p.zoom)) : 0,
      shift: Array.isArray(p.shift) && p.shift.length === 2 && p.shift.every(Number.isFinite) ? p.shift : [0, 0],
      throwDist: Number.isFinite(p.throwDist) && p.throwDist > 0 ? p.throwDist : 5,
      focus: typeof p.focus === 'number' && p.focus > 0 ? p.focus : undefined,
    })),
    models: (Array.isArray(r.models) ? r.models : []).filter((m) => m && usable(m)),
    ...(r.light && typeof r.light === 'object' ? { light: patchLight(emptyRig(), r.light).light } : {}),
    ...(people.length ? { people } : {}),
  };
}
