// Makes the light one out of the bytes of a picture or a model, in a worker of its own. Nothing is written here: who asks keeps the original and gives the new one its name.
import type { Role } from './fit.ts';

export interface FitAsk { bytes: Uint8Array; size: number; role: Role; model: boolean }
export type FitAnswer = { ok: true; is: Uint8Array } | { ok: false; reason: string } | { done: number; total: number };
/** `reason`: empty when it was stopped. */
export const makeFit = (ask: FitAsk, o: { signal?: AbortSignal; progress?: (done: number, total: number) => void } = {}): Promise<{ ok: true; is: Uint8Array } | { ok: false; reason: string }> => new Promise(res => {
  const w = new Worker(new URL('./fit.worker.tsx', import.meta.url), { type: 'module' }), end = (r: { ok: true; is: Uint8Array } | { ok: false; reason: string }) => { w.terminate(); o.signal?.removeEventListener('abort', stop); res(r); }, stop = () => end({ ok: false, reason: '' });
  if (o.signal?.aborted) { stop(); return; } o.signal?.addEventListener('abort', stop);
  w.onmessage = (e: MessageEvent<FitAnswer>) => { if ('done' in e.data) o.progress?.(e.data.done, e.data.total); else end(e.data); }; w.onerror = e => end({ ok: false, reason: `It cannot be made smaller: ${e.message || 'the PC has stopped it'}` });
  w.postMessage(ask);
});
