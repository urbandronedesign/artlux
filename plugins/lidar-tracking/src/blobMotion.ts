// Show's one motion filter (One-Euro smoothing + a short prediction). The filter itself lives in
// packages/tracking (motion.ts), which ArtLux Interactive uses too; this file holds its MEMORY, one per window.
import { configureMotion, ingestMotion, newMotionState, resetMotion, tickMotion } from '@artlux/tracking';
import type { Blob, LiveTrack, MotionConfig, MotionState } from '@artlux/tracking';

export type { LiveTrack, TrailPoint } from '@artlux/tracking';

const state: MotionState = newMotionState();

export function configure(next: Partial<MotionConfig>): void { configureMotion(state, next); }

// Feed the current active blobs.
export function ingest(entries: { surface: string; blob: Blob }[], now: number): void { ingestMotion(state, entries, now); }

// Per render frame: advance, fade, prune.
export function tick(now: number): LiveTrack[] { return tickMotion(state, now); }

// Drop all tracks (e.g. viz disabled) so stale identities don't linger.
export function reset(): void { resetMotion(state); }
