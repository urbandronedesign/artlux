// "How far is the venue along this ray?", asked by App and answered by the 3D view while it is mounted. A leaf module
// with no three in it, so the document side never pulls the 3D in. No answer (no view, nothing hit) is null.
import type { RayFn } from './projectorRig';

let fn: RayFn | null = null;
export const setVenueRay = (f: RayFn | null): void => { fn = f; };
export const venueRay: RayFn = (o, d) => fn?.(o, d) ?? null;
