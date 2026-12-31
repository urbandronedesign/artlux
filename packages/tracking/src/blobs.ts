// The blobs of a tracking server, as they arrive over OSC, and the readable copy of them. Pure: the store is the
// caller's (newBlobStore), and so is the clock.
//
// Protocol (one value per OSC message, accumulated per surface + slot):
//   /<surface>/specs/Scalex                 float  zone width  (meters)
//   /<surface>/specs/Scaley                 float  zone height (meters)
//   /<surface>/blobs/blob<n>/{id,tx,ty,u,v}
// where <surface> ∈ SOL (floor) | MUR (wall) | SOL_MUR (combined), <n> = slot index from 0.
// id == 0 means the slot is empty. u/v are normalized [0..1] with origin BOTTOM-LEFT (Y up);
// tx/ty are meters about the zone CENTER. See docs/TRACKING_SYNC.md for the full spec.

export interface Blob {
  slot: number;   // blob<n> slot index from the address
  id: number;     // live tracking id; 0 = inactive slot
  tx: number;     // world x, meters, origin = zone center
  ty: number;     // world y, meters, origin = zone center
  u: number;      // normalized x [0..1], origin bottom-left
  v: number;      // normalized y [0..1], origin bottom-left (Y up)
  updatedAt: number; // the caller's clock (ms) at the last field update
  // ── Only on a TRACKED PERSON (people.ts trackSurface), never on a raw OSC blob ──────────────
  // Optional so a raw blob, a recorded take (which stores raw blobs) and every older consumer are
  // untouched. Zone space, metres, Y up — the same frame as tx/ty.
  vx?: number;           // smoothed velocity, m/s
  vy?: number;
  heading?: number;      // walking direction, radians, atan2(y, x); 0 = +x. HELD while standing still
  headingValid?: number; // 1 once the person has walked far enough to have a direction, else 0
  bornAt?: number;       // the caller's clock (ms) when the track was first seen
}

export interface SurfaceTrack {
  surface: string;          // SOL | MUR | SOL_MUR | …
  scaleX: number;           // zone width in meters (from specs/Scalex)
  scaleY: number;           // zone height in meters (from specs/Scaley)
  blobs: Map<number, Blob>; // keyed by slot index
}

// A flat, serializable copy of the active tracking state: what a take holds, and what Show bridges to its
// projector windows (which never see OSC directly).
export interface TrackingSnapshot {
  surfaces: { surface: string; scaleX: number; scaleY: number; blobs: Blob[] }[];
}

/** Everything that was heard, by surface name. */
export type BlobStore = Map<string, SurfaceTrack>;
export const newBlobStore = (): BlobStore => new Map();

function getSurface(surfaces: BlobStore, name: string): SurfaceTrack {
  let s = surfaces.get(name);
  if (!s) { s = { surface: name, scaleX: 0, scaleY: 0, blobs: new Map() }; surfaces.set(name, s); }
  return s;
}

function getBlob(s: SurfaceTrack, slot: number): Blob {
  let b = s.blobs.get(slot);
  if (!b) { b = { slot, id: 0, tx: 0, ty: 0, u: 0, v: 0, updatedAt: 0 }; s.blobs.set(slot, b); }
  return b;
}

const SPEC_RE = /^\/([^/]+)\/specs\/(Scalex|Scaley)$/i;
const BLOB_RE = /^\/([^/]+)\/blobs\/blob(\d+)\/(id|tx|ty|u|v)$/i;

// Does the address belong to the tracking protocol?
export function isTrackingAddress(address: string): boolean { return SPEC_RE.test(address) || BLOB_RE.test(address); }

/** For a reader that does not trust its sender: no more surfaces than `surfaces`, and only the slots 0 … `slots` - 1. */
export interface StoreLimits { surfaces: number; slots: number }
const full = (surfaces: BlobStore, name: string, limits?: StoreLimits): boolean => !!limits && !surfaces.has(name) && surfaces.size >= limits.surfaces;

// Take one value in. Returns true if the address belonged to the tracking protocol (so a router can stop here), also when
// a limit left it out.
export function ingest(surfaces: BlobStore, address: string, value: number, now: number, limits?: StoreLimits): boolean {
  const spec = SPEC_RE.exec(address);
  if (spec) {
    if (full(surfaces, spec[1], limits)) return true;
    const s = getSurface(surfaces, spec[1]);
    if (spec[2].toLowerCase() === 'scalex') s.scaleX = value; else s.scaleY = value;
    return true;
  }
  const m = BLOB_RE.exec(address);
  if (m) {
    const slot = parseInt(m[2], 10);
    if ((limits && slot >= limits.slots) || full(surfaces, m[1], limits)) return true;
    const s = getSurface(surfaces, m[1]);
    const b = getBlob(s, slot);
    const field = m[3].toLowerCase() as 'id' | 'tx' | 'ty' | 'u' | 'v';
    b[field] = value;
    b.updatedAt = now;
    return true;
  }
  return false;
}

// Active blobs (id !== 0) for one surface, or all surfaces when omitted.
export function getActiveBlobs(surfaces: BlobStore, surface?: string): Blob[] {
  const out: Blob[] = [];
  for (const s of surfaces.values()) {
    if (surface && s.surface !== surface) continue;
    for (const b of s.blobs.values()) if (b.id !== 0) out.push(b);
  }
  return out;
}

// Active blobs tagged with their surface — for the 3D viz, which maps each onto its zone.
export function getActiveEntries(surfaces: BlobStore): { surface: string; blob: Blob }[] {
  const out: { surface: string; blob: Blob }[] = [];
  for (const s of surfaces.values()) {
    for (const b of s.blobs.values()) if (b.id !== 0) out.push({ surface: s.surface, blob: b });
  }
  return out;
}

// Ghost backstop: drop active blobs whose updates went silent (a slot dropped without an id=0).
// id==0 stays the primary leave signal; this only catches a misbehaving sender. `now` must be
// of the same clock that stamped updatedAt.
const STALE_TTL_MS = 1200;

// Serialize active state: for a take, for the tracker, for another window.
export function snapshot(surfaces: BlobStore, now: number): TrackingSnapshot {
  const out: TrackingSnapshot['surfaces'] = [];
  for (const s of surfaces.values()) {
    const blobs: Blob[] = [];
    for (const b of s.blobs.values()) if (b.id !== 0 && now - b.updatedAt <= STALE_TTL_MS) blobs.push({ ...b });
    if (blobs.length || s.scaleX || s.scaleY) out.push({ surface: s.surface, scaleX: s.scaleX, scaleY: s.scaleY, blobs });
  }
  return { surfaces: out };
}

// Replace the store from a bridged snapshot or a replayed take. Stamp updatedAt=now so these
// just-applied blobs count as fresh: Show's main window re-bridges via snapshot(), whose
// STALE_TTL ghost filter would otherwise drop a recorded take's original (old) timestamps and the
// projector/Scene would show nothing. Clone so cached take frames aren't mutated.
export function applySnapshot(surfaces: BlobStore, snap: TrackingSnapshot, now: number): void {
  surfaces.clear();
  for (const su of snap.surfaces) {
    const t: SurfaceTrack = { surface: su.surface, scaleX: su.scaleX, scaleY: su.scaleY, blobs: new Map() };
    for (const b of su.blobs) t.blobs.set(b.slot, { ...b, updatedAt: now });
    surfaces.set(su.surface, t);
  }
}

// Normalized blob position in SCREEN space (top-left origin, Y down) — flips the bottom-left v.
export function screenUV(b: Blob): [number, number] {
  return [b.u, 1 - b.v];
}
