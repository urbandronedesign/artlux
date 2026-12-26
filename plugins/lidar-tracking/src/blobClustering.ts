import * as tracking from '@artlux/tracking';
import type { PeopleState, TrackingSnapshot } from '@artlux/tracking';

// Show's one person tracker. The merging and the tracker itself live in packages/tracking (people.ts), which
// ArtLux Interactive uses too; this file holds the MEMORY of Show's tracker, one per window.
//
// Stateful: call clusterAndTrack ONCE per frame, from people.ts only (single window, single caller).

export { clusterBlobs, clusterSnapshot } from '@artlux/tracking';

const state: PeopleState = tracking.newPeopleState();

// Clear all tracks (e.g. when merging is turned off) so a later re-enable starts fresh.
export function resetPeopleTracking(): void { tracking.resetPeopleTracking(state); }

// Cluster + track into stable people. Returns a snapshot whose blobs ARE the tracked people.
export function clusterAndTrack(snap: TrackingSnapshot, radiusM: number, now: number): TrackingSnapshot {
  return tracking.clusterAndTrack(state, snap, radiusM, now);
}
