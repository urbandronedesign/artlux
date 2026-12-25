// In a page that knows nothing when it opens: it says HELLO to whoever opened it and gets one port. And the files of the project, asked for over that port.
import type { SceneFiles } from './assets.ts';
import type { Answered, Asked } from './link-parts.ts';

/** `port`: called for each new one; the page is then told everything again. */
export function openPort(hello: string, word: string, hear: (m: unknown) => void): (m: unknown, give?: Transferable[]) => void {
  const inFrame = parent !== window;
  let port: MessagePort | null = null;
  addEventListener('message', e => {
    // Only from who has opened this page: in a frame its parent, otherwise the preload, which speaks in this window. A frame takes one port and no other.
    const from = e.source === (inFrame ? parent : window), holder = location.ancestorOrigins?.[0];
    if (e.data !== word || !from || (inFrame && holder !== undefined && e.origin !== holder) || !e.ports[0] || (inFrame && port)) return;
    port?.close();
    port = e.ports[0];
    port.onmessage = x => hear(x.data);
  });
  (inFrame ? parent : window).postMessage(hello, '*');
  return (m, give = []) => { port?.postMessage(m, give); };
}
export function askFiles(send: (m: Asked) => void): SceneFiles & { answered(a: Answered): void; forget(): void } {
  const waiting = new Map<number, { yes: (v: never) => void; no: (e: Error) => void }>();
  let asks = 0;
  const ask = <T>(m: { kind: 'read'; file: string } | { kind: 'list'; folder: string }) => new Promise<T>((yes, no) => { waiting.set(++asks, { yes, no }); send({ ...m, ask: asks }); });
  return {
    list: folder => ask<string[]>({ kind: 'list', folder }), read: async file => new Uint8Array(await ask<ArrayBuffer>({ kind: 'read', file })),
    answered(a) { const w = waiting.get(a.ask), v = a.kind === 'file' ? a.bytes : a.names; waiting.delete(a.ask); if (v === null) w?.no(new Error(a.why ?? 'It is not there.')); else w?.yes(v as never); },
    forget() { for (const w of waiting.values()) w.no(new Error('The project was closed.')); waiting.clear(); },
  };
}
