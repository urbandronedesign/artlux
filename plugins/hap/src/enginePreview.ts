// THE ENGINE'S PREVIEW OF A HAP FILM — the SDK's receiver (createEnginePreviews: engine preview.rs, main
// enginePreview.ts; the protocol and the WHEN are written out there), for this codec's films. While a preview of a file
// is fresh, the surface player and the timeline layers SHOW it instead of decoding the file (hapPlayer.tick,
// hapCodec.layerFrame) — the decode this replaces cost ~300 % of a core for a 4K HAP Q scene (the H4K soak).
import { createEnginePreviews, type EnginePreview } from '@artlux/sdk/renderer';

let previews: ReturnType<typeof createEnginePreviews> | null = null;

/** Start receiving (once; plugin activation). */
export function listen(): void { if (!previews) previews = createEnginePreviews('hap'); }
export function fresh(path: string): EnginePreview | null { return previews?.fresh(path) ?? null; }
export function forget(path: string): void { previews?.forget(path); }
