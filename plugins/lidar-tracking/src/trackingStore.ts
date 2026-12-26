// LiDAR blob tracking store — the renderer-side sink for the 61fps tracking system's OSC data.
// Singleton pub/sub like dmxSignal: render-free, so high-rate blob updates never trigger React
// re-renders. Consumers (interactive effects, debug overlays) subscribe and read the snapshot.
//
// The protocol and the reading of it live in packages/tracking (blobs.ts), which ArtLux Interactive uses too.
// What is here is Show's: the one store of this window, its clock, its subscribers, and the replay override.
import * as tracking from '@artlux/tracking';
import type { Blob, BlobStore, SurfaceTrack, TrackingSnapshot } from '@artlux/tracking';

export type { Blob, SurfaceTrack, TrackingSnapshot } from '@artlux/tracking';

const surfaces: BlobStore = tracking.newBlobStore();
const subs = new Set<() => void>();

// Replay/simulation override: while a recorded take is driving the store (trackingPlayback),
// live OSC blob/spec messages are swallowed so the recording is authoritative. When no take is
// playing this is false and the live tracker flows through normally.
let replaySource = false;
export function setReplaySource(on: boolean): void { replaySource = on; }
export function isReplaySource(): boolean { return replaySource; }

// Coalesce notifications to one per animation frame — a tracking frame is many leaf messages.
let dirty = false;
let rafId = 0;
function markDirty(): void {
  dirty = true;
  if (rafId) return;
  rafId = requestAnimationFrame(() => {
    rafId = 0;
    if (!dirty) return;
    dirty = false;
    subs.forEach((cb) => { try { cb(); } catch (e) { console.error('[tracking] subscriber error', e); } });
  });
}

// Returns true if the address belonged to the tracking protocol (so the router can stop here).
export function ingest(address: string, value: number): boolean {
  if (replaySource) return tracking.isTrackingAddress(address); // a recorded take owns the store — ignore the live tracker
  if (!tracking.ingest(surfaces, address, value, performance.now())) return false;
  markDirty();
  return true;
}

export function subscribe(cb: () => void): () => void {
  subs.add(cb);
  return () => { subs.delete(cb); };
}

// Active blobs (id !== 0) for one surface, or all surfaces when omitted.
export function getActiveBlobs(surface?: string): Blob[] { return tracking.getActiveBlobs(surfaces, surface); }

// Active blobs tagged with their surface — for the 3D viz, which maps each onto its zone.
export function getActiveEntries(): { surface: string; blob: Blob }[] { return tracking.getActiveEntries(surfaces); }

// Serialize active state for bridging to the Scene window. A blob that has gone silent is left out.
export function snapshot(): TrackingSnapshot { return tracking.snapshot(surfaces, performance.now()); }

// Replace the store from a bridged snapshot (Scene window) or a replayed take. The blobs count as fresh.
export function applySnapshot(snap: TrackingSnapshot): void {
  tracking.applySnapshot(surfaces, snap, performance.now());
  markDirty();
}

export function getSurfaceTrack(surface: string): SurfaceTrack | undefined {
  return surfaces.get(surface);
}

export function getSurfaces(): string[] {
  return [...surfaces.keys()];
}

// Normalized blob position in SCREEN space (top-left origin, Y down) — flips the bottom-left v.
export { screenUV } from '@artlux/tracking';
