/**
 * The NDI send's capture cap — ONE place, read by the app's projector window (ProjectorApp captureNdi) and by
 * the native engine link (nativeLink: the engine captures its own window to the same size, E6f). Up to FULL HD in
 * every mode since 2026-12-20 (the owner: NDI at a minimum of 1920x1080); the editor used to send at up to 720p.
 * `fullRes` (broadcast) is kept so the callers did not change; both answers are now 1080p.
 */
export const NDI_MAX_W = 1920, NDI_MAX_H = 1080;
export const NDI_BCAST_W = 1920, NDI_BCAST_H = 1080;
export function ndiCap(fullRes: boolean): [number, number] { return fullRes ? [NDI_BCAST_W, NDI_BCAST_H] : [NDI_MAX_W, NDI_MAX_H]; }
