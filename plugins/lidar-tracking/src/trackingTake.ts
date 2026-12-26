// Recorded LiDAR-blob takes (`.lblob`). The format — read, write, look up — lives in packages/tracking
// (take.ts), which ArtLux Interactive uses too. What is here is Show's: loading a sidecar file through the
// preload, and the cache of loaded takes that every panel and the playback share.
import { parse, type TrackingTake } from '@artlux/tracking';

export { buildDensity, serialize, parse, frameAt } from '@artlux/tracking';
export type { TrackingTake, TrackingTakeFrame } from '@artlux/tracking';

// ---- Load + cache (keyed by sidecar path) -----------------------------------
const cache = new Map<string, TrackingTake>();
const loading = new Set<string>();

export function getCached(path: string): TrackingTake | undefined { return cache.get(path); }
export function putCache(path: string, take: TrackingTake): void { cache.set(path, take); }

// Lazily read + cache a take's sidecar file. Returns null until the bytes are in (call again).
export async function ensureLoaded(path: string): Promise<TrackingTake | null> {
  const hit = cache.get(path);
  if (hit) return hit;
  if (loading.has(path)) return null;
  loading.add(path);
  try {
    const bytes = await window.artlux?.readFile?.(path);
    if (!bytes) return null;
    const take = parse(bytes);
    if (take) cache.set(path, take);
    return take;
  } finally {
    loading.delete(path);
  }
}
