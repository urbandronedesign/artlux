// NDI plugin — main-process activation. Owns the native NDI addon and wires its IPC over the
// generic plugin bridge: receive (discovery + configure + frame push) and send (per-output).

import type { MainPlugin, MainPluginContext } from '@artlux/sdk/main';
import * as ndi from './ndiManager';
import type { NdiConfig, NdiSendConfig } from './types';

export const plugin: MainPlugin = {
  manifest: { id: 'ndi', name: 'NDI', version: '0.0.0' },

  activate(ctx: MainPluginContext): void {
    const { ipc } = ctx;

    // Receive: discovery (request/response), configure (start/stop), frame push to the renderer.
    ipc.handle('ndi:available', () => ndi.available());
    ipc.handle('ndi:list', () => ndi.listSources());
    // One receiver per `id` (the renderer uses the stream name), so several streams play at once.
    // Frames go back tagged with that id. An id-less configure is the old single-receiver message.
    ipc.on('ndi:configure', (cfg) => {
      const c = cfg as NdiConfig;
      const id = c.id ?? '';
      if (c.enabled) ndi.startRecv(id, c.name ?? '', (frame) => ipc.send('ndi:frame', id, frame));
      else ndi.stopRecv(c.id);
    });

    // Send: one named NDI source per projector output (binary frames over the generic bridge).
    ipc.on('ndi:send-configure', (cfg) => {
      const c = cfg as NdiSendConfig;
      ndi.sendConfigure(c.outputId, c.enabled, c.name ?? 'ArtLux');
    });
    ipc.on('ndi:send-frame', (outputId, width, height, data) => {
      ndi.sendFrame(outputId as string, width as number, height as number, Buffer.from(data as ArrayBuffer));
    });
    // E6f: while the NATIVE ENGINE shows the projector outputs it also SENDS them, under the same names — so the
    // app's senders stand down (two senders of one name would be one source with two owners), and come back when
    // the engine gives the outputs back or dies.
    ctx.nativeEngine?.onProjectorsOwned((_owned, outputs) => ndi.setSendersSuspended(outputs));
  },

  deactivate(): void { ndi.stopAllSenders(); ndi.stopRecv(); },

  // Reported on the startup splash. Without the addon (or the NDI runtime it links) every NDI source
  // and every NDI-out silently does nothing — the one failure mode that looks exactly like success.
  status: () => ndi.available()
    ? { state: 'ok', detail: 'native addon loaded' }
    : { state: 'degraded', detail: 'addon or NDI runtime missing — install the NDI Runtime' },
};
