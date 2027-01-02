// "How far is the venue along this ray, and which object is it?", asked by App and answered by the 3D view while it is mounted. A
// leaf module with no three in it, so the document side never pulls the 3D in. No answer (no view, nothing hit) is null.
import type { RayFn } from './projectorRig';

/** `id`: the scene object that is hit. */
export type VenueHitFn = (...a: Parameters<RayFn>) => { distance: number; id: string } | null;
let fn: VenueHitFn | null = null;
export const setVenueHit = (f: VenueHitFn | null): void => { fn = f; };
export const venueHit: VenueHitFn = (o, d) => fn?.(o, d) ?? null;
export const venueRay: RayFn = (o, d) => venueHit(o, d)?.distance ?? null;
