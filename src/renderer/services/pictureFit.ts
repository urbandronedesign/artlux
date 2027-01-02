// FROM WHERE THE PROJECTORS STAND TO WHAT EACH ONE PLAYS: the part of the picture, and the soft edge (packages/projection/src/plan.ts
// pictureLayout). A person presses "Fit the pictures"; an assistant cannot, because outputs are not in undo. New outputs are OFF.
// Pure; App applies it.

import { defaultProjectorOutput, defaultSoftEdge, type ProjectorOutput, type ProjectorRig, type SceneModel } from '../../../shared/protocol';
import { aimOf, beamOf, coverOf, movedSince, pictureLayout, resolveProjector, within, type Rect } from '@artlux/projection';
import type { Surface, SurfaceContent } from '../types';
import { uvCheckerContent } from './testSource';
import type { VenueHitFn } from './venueRay';

export interface Fit { surfaces: Surface[]; outputs: ProjectorOutput[]; rig: ProjectorRig; made: number; fitted: number; /** Names of those that look at a slant or past every flat screen. */ alone: string[] }

export function fitPictures(d: { surfaces: Surface[]; outputs: ProjectorOutput[]; rig: ProjectorRig; models: SceneModel[] }, newId: () => string): Fit {
  const layout = pictureLayout(d.models, d.rig), byId = (id: string) => d.rig.projectors.find((p) => p.id === id)!;
  let surfaces = [...d.surfaces], outputs = [...d.outputs], projectors = d.rig.projectors, made = 0, fitted = 0;
  const own = (p: string) => { const o = byId(p).outputId; return o ? surfaces.find((s) => s.id === o) : undefined; };
  const cutFrom = (p: string) => { const c = own(p)?.content; return c?.type === 'SLICE' ? c.sliceOf : undefined; };
  const perSource = new Map<string, Set<string>>();
  for (const s of layout.screens) for (const p of s.parts) { const f = cutFrom(p.projector); if (f) perSource.set(f, (perSource.get(f) ?? new Set()).add(s.screen)); }
  const top = () => surfaces.reduce((m, s) => Math.max(m, s.zIndex), -1) + 1;
  for (const s of layout.screens) {
    // The picture this screen shows already, or a new one with a test picture on it.
    let source = s.parts.map((p) => cutFrom(p.projector)).filter((f) => f && surfaces.some((x) => x.id === f))[0];
    if (!source) {
      source = newId(); const width = 0.4;
      surfaces.push({ id: source, name: `${s.name} picture`, x: 0.05, y: 0.05, width, height: Math.min(0.9, (width * s.size[1]) / s.size[0]), rotation: 0, zIndex: top(), content: uvCheckerContent('fhd') as unknown as SurfaceContent });
    }
    const src = surfaces.find((x) => x.id === source)!;
    // One film for several walls (an unfolded room) has its own map: this screen keeps its region of it. Otherwise the whole film is used, unstretched.
    let region: Rect;
    if ((perSource.get(source)?.size ?? 0) > 1) {
      const r = s.parts.flatMap((p) => (cutFrom(p.projector) === source ? [own(p.projector)!.content.sliceRect as Rect] : [])).filter(Boolean), x = Math.min(...r.map((q) => q.x)), y = Math.min(...r.map((q) => q.y));
      region = { x, y, w: Math.max(...r.map((q) => q.x + q.w)) - x, h: Math.max(...r.map((q) => q.y + q.h)) - y };
    } else region = coverOf(src.width / src.height, s.size);
    for (const part of s.parts) {
      const p = byId(part.projector), rect = within(region, part.rect), old = own(part.projector), id = old && old.id !== source ? old.id : newId();
      const content = { ...(old?.content?.type === 'SLICE' ? old.content : { opacity: 1 }), type: 'SLICE', sliceOf: source, sliceRect: rect } as unknown as SurfaceContent;
      // An output that plays something of its own keeps it: only its soft edge follows the place.
      const keeps = old && old.id !== source && old.content?.type !== 'SLICE';
      if (!old || old.id === source) surfaces.push({ id, name: p.name, x: src.x + rect.x * src.width, y: src.y + rect.y * src.height, width: src.width * rect.w, height: src.height * rect.h, rotation: 0, zIndex: top(), content });
      else if (!keeps) surfaces = surfaces.map((x) => (x.id === id ? { ...x, content } : x));
      const cur = outputs.find((o) => o.surfaceId === id), softEdge = { ...part.edge, gamma: cur?.softEdge?.gamma ?? defaultSoftEdge().gamma };
      if (cur) { outputs = outputs.map((o) => (o.surfaceId === id ? { ...o, softEdge } : o)); fitted++; } else { outputs.push({ ...defaultProjectorOutput(id), name: p.name, enabled: false, displayId: null, softEdge }); made++; }
      if (p.outputId !== id) projectors = projectors.map((x) => (x.id === p.id ? { ...x, outputId: id } : x));
    }
  }
  // Flat again: what a model wore before is over for those that lie on a screen now.
  projectors = projectors.map((p) => { if (!p.wrap || layout.alone.includes(p.id) || !p.visible) return p; const { wrap: _, ...flat } = p; return flat; });
  return { surfaces, outputs, rig: { ...d.rig, projectors }, made, fitted, alone: layout.alone.map((id) => byId(id).name) };
}

// ── ON A MODEL ── (packages/projection/src/wrap.ts). Nothing is made but the note of where each projector stands now: it belongs to the
// rig, so undo takes it back, and outputs and displays stay as they are. For the simulation: no real output plays it.

/** Every visible projector whose light meets the model shows it. `others`: names of those that do not reach it. */
export function wrapPictures(rig: ProjectorRig, modelId: string, surfaceId: string, hit: VenueHitFn): { rig: ProjectorRig; fitted: number; others: string[] } {
  const others: string[] = []; let fitted = 0;
  const projectors = rig.projectors.map((p) => {
    const r = p.visible && resolveProjector(rig.models, p); if (!r) return p;
    const b = beamOf(r.model, r.lens, p), n = 5;
    let meets = false;
    for (let i = 0; i < n * n && !meets; i++) meets = hit(b.from, b.ray(((i % n) + 0.5) / n, (Math.floor(i / n) + 0.5) / n))?.id === modelId;
    if (meets) { fitted++; return { ...p, wrap: { modelId, surfaceId, from: aimOf(p) } }; }
    others.push(p.name); if (p.wrap?.modelId !== modelId) return p;
    const { wrap: _, ...flat } = p; return flat;
  });
  return { rig: { ...rig, projectors }, fitted, others };
}
/** What the list shows: the model and the picture in use, and who was moved since. */
export function wrapState(rig: ProjectorRig): { modelId: string; surfaceId: string; moved: string[] } | null {
  const on = rig.projectors.filter((p) => p.wrap); if (!on.length) return null;
  return { modelId: on[0].wrap!.modelId, surfaceId: on[0].wrap!.surfaceId, moved: on.filter(movedSince).map((p) => p.name) };
}
