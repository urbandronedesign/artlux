// THE ENGINE'S PREVIEW OF AN MP4 FILM — the SDK's receiver (createEnginePreviews: engine preview.rs, main
// enginePreview.ts; the protocol and the WHEN are written out there), for this codec's films. While a preview of a file
// is fresh, a surface and a timeline layer SHOW it instead of decoding the file (mp4Codec) — no second WebCodecs
// decoder session on the GPU's video engine for a film the engine already decodes.
import { createEnginePreviews, type EnginePreview } from '@artlux/sdk/renderer';

let previews: ReturnType<typeof createEnginePreviews> | null = null;

/** Start receiving (once; plugin activation). */
export function listen(): void { if (!previews) previews = createEnginePreviews('mp4'); }
export function fresh(path: string): EnginePreview | null { return previews?.fresh(path) ?? null; }
export function forget(path: string): void { previews?.forget(path); }
