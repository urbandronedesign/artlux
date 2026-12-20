import type { ContentSourceProvider } from '@artlux/sdk/renderer';
import type { SurfaceContent } from '@/types';
import { startNdi, stopNdi, getNdiCanvas, getNdiSize } from './ndiReceiver';

// The NDI content source: ONE RECEIVER PER STREAM, refcounted by consumer key (a surface, or a timeline
// clip on a layer). A stream runs while ANY consumer wants it and stops the instant none do. Consumers
// asking for the same stream share its receiver; consumers asking for different streams each get their
// own — which is what lets two layers carry two different NDI sources at once. (It used to be a single
// app-wide receiver where the most recently acquired source won, so a second NDI layer replaced the first.)

const consumers = new Map<string, string>(); // consumer key → stream name ('' = first source)
const running = new Set<string>();

function reconcile(): void {
  const want = new Set(consumers.values());
  for (const n of running) if (!want.has(n)) { stopNdi(n); running.delete(n); }
  for (const n of want) if (!running.has(n)) { startNdi(n); running.add(n); }
}

export const ndiContentSource: ContentSourceProvider<SurfaceContent> = {
  type: 'NDI', // SourceType.NDI — kept as a core enum value; only behavior lives here
  acquire(key, content) {
    const name = content.ndiName ?? '';
    if (consumers.get(key) === name) return;
    consumers.set(key, name);
    reconcile();
  },
  release(key) {
    if (consumers.delete(key)) reconcile();
  },
  getDrawable(_key, content) { return getNdiCanvas(content.ndiName ?? ''); },
  getSize(_key, content) { return getNdiSize(content.ndiName ?? ''); },
  // No getAspect → matches the host's prior behavior (NDI surfaces reported null aspect). getNdiAspect
  // exists in ndiReceiver if we ever want to wire it.
  // Its editor fragment is the UI half's (ui.ts), activated by the host in every window.
};
