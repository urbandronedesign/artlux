// THE PICTURE ON A MODEL. A flat picture thrown on a building is right at one depth only. Here each projector shows what the
// BUILDING wears, as seen from the projector, so it lands on its edges; and its light fades out where a neighbour's begins, on
// the building itself and not on a flat wall. This is what a calibrated projector does on site, done for the PLAN.
//
// What is stored is from WHERE the picture was worked out (`from`), not the picture: it is made again when a project opens. So a
// projector that is moved afterwards shows the break that it would show on site, until the pictures are fitted again.
//
// Pure. The map of pixels is made by the 3D view (Simulator3D/wrapBake.ts).

import type { PlacedProjector, ProjectorAim, ProjectorLensSpec, ProjectorModelSpec } from './types.ts';
import { rotationOf } from './optics.ts';
import { beamOf, type V3 } from './light.ts';

/** Everything of a placed projector that decides where its light goes. */
export const aimOf = (p: PlacedProjector): ProjectorAim => ({ modelId: p.modelId, lensId: p.lensId, position: { ...p.position }, rotation: { ...p.rotation }, zoom: p.zoom, shift: [...p.shift], mount: p.mount, throwDist: p.throwDist });
/** The projector as it stood when its picture was worked out. */
export const asFitted = (p: PlacedProjector): PlacedProjector => (p.wrap ? { ...p, ...p.wrap.from } : p);
/** Has it been moved, turned, zoomed or exchanged since? A tenth of a millimetre counts, rounding does not. */
export function movedSince(p: PlacedProjector): boolean {
  const f = p.wrap?.from; if (!f) return false;
  const nums = (a: ProjectorAim | PlacedProjector): number[] => [a.position.x, a.position.y, a.position.z, a.rotation.x, a.rotation.y, a.rotation.z, a.zoom, ...a.shift], b = nums(f);
  return f.modelId !== p.modelId || f.lensId !== p.lensId || f.mount !== p.mount || nums(p).some((v, i) => Math.abs(v - b[i]) > 1e-4);
}

/**
 * Projectors that throw the same picture on each other to make it brighter share one number. Neighbours do not. Between numbers the
 * light is shared out, so that an overlap is as bright as the rest; inside one it must add up, or a second machine would add nothing.
 */
export function stacks(list: ReadonlyArray<{ p: PlacedProjector; model: ProjectorModelSpec; lens: ProjectorLensSpec }>): number[] {
  const beams = list.map((q) => beamOf(q.model, q.lens, q.p)), group = list.map((_, i) => i);
  /** The share of a's picture, at the distance of its screen, that lies inside b's. */
  const inside = (a: number, b: number): number => {
    const m = rotationOf(list[a].p.rotation), ahead: V3 = [-m[2], -m[5], -m[8]]; let n = 0;
    for (let i = 0; i < 25; i++) {
      const d = beams[a].ray(((i % 5) + 0.5) / 5, (Math.floor(i / 5) + 0.5) / 5), r = list[a].p.throwDist / (d[0] * ahead[0] + d[1] * ahead[1] + d[2] * ahead[2]), f = beams[a].from;
      if (beams[b].at([f[0] + d[0] * r, f[1] + d[1] * r, f[2] + d[2] * r], ahead)) n++;
    }
    return n / 25;
  };
  for (let a = 0; a < list.length; a++) for (let b = a + 1; b < list.length; b++) {
    if (group[a] === group[b] || inside(a, b) < 0.9 || inside(b, a) < 0.9) continue;
    const from = group[b], to = group[a]; group.forEach((g, i) => { if (g === from) group[i] = to; });
  }
  const names = [...new Set(group)]; return group.map((g) => names.indexOf(g));
}
