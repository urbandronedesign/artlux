// ai-farm — renderer activation. Deliberately tiny: everything that talks to the farm is in MAIN. This
// half pushes the two facts main cannot read for itself:
//   • show-active — the transport is playing (host.show.getStatus().playing). THE SHOW-SAFETY GUARD's
//     input: main refuses to dispatch while it is true (farm.ts setShowActive). Change-only, plus a
//     2 s re-assert so a main that restarted its plugin cannot sit on a stale `false`.
//   • project — the open .artlux path (host.project.path()), for <project>/assets/generated.
import type { RendererPlugin, RendererPluginContext, RendererHostServices } from '@artlux/sdk/renderer';

let timer: ReturnType<typeof setInterval> | null = null;

export const plugin: RendererPlugin = {
  manifest: { id: 'ai-farm', name: 'AI Farm', version: '0.0.0' },

  activate(ctx: RendererPluginContext): void {
    // Only the editor/broadcast window owns the transport and the project.
    if (ctx.window !== 'main') return;
    // Suite only, like the main half (src/main/host/plugins.ts): nobody listens in ArtLux Show.
    if (__ARTLUX_APP__ !== 'suite') return;
    const host = ctx.host as RendererHostServices;
    let lastPlaying: boolean | null = null;
    let lastPath: string | null | undefined;
    let tick = 0;
    const push = () => {
      let playing = false;
      try { playing = !!host.show.getStatus().playing; } catch { /* no show service yet → not playing */ }
      if (playing !== lastPlaying || ++tick % 4 === 0) { lastPlaying = playing; ctx.ipc.send('aifarm:show-active', playing); }
      let p: string | null = null;
      try { p = host.project.path(); } catch { /* unsaved */ }
      if (p !== lastPath) { lastPath = p; ctx.ipc.send('aifarm:project', p); }
    };
    push();
    timer = setInterval(push, 500);
  },

  deactivate(): void { if (timer) { clearInterval(timer); timer = null; } },
};
