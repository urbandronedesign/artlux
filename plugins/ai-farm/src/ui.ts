// The ai-farm plugin's UI HALF: the "AI Farm" Preferences section, with nothing that runs — discovery
// and dispatch are main's. Talks to main through ctx.ipc (uiLink.ts), so it works in any window.
import type { RendererPluginUi, SettingsSection } from '@artlux/sdk/renderer';
import { AiFarmSettings } from './AiFarmSettings';
import { setIpc } from './uiLink';

export const ui: RendererPluginUi = {
  id: 'ai-farm',
  activateUi(ctx) {
    // The dispatcher (main half) is in the combined app only — ArtLux Show plays shows and prepares
    // nothing. Gated HERE rather than in the host list, which verify:invariants reads as one flat list.
    if (__ARTLUX_APP__ !== 'suite') return;
    setIpc(ctx.ipc);
    ctx.settings.register({ id: 'ai-farm', title: 'AI Farm', Component: AiFarmSettings } as unknown as SettingsSection);
  },
};
