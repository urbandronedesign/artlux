// HAP plugin — renderer activation. Registers the HAP video codec; the host dispatches .mov content
// (surfaces + timeline layers + thumbnails) through the codec registry.

import type { RendererPlugin, RendererPluginContext, VideoCodecContribution } from '@artlux/sdk/renderer';
import { hapCodec } from './hapCodec';
import * as enginePreview from './enginePreview';

export const plugin: RendererPlugin = {
  manifest: { id: 'hap', name: 'HAP', version: '0.0.0' },

  activate(ctx: RendererPluginContext): void {
    ctx.videoCodecs.register(hapCodec as VideoCodecContribution);
    // The native engine's previews of the films it draws (main enginePreview.ts) — the editor stops decoding them.
    enginePreview.listen();
  },
};
