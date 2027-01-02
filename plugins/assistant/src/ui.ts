// The assistant plugin's UI HALF: its Preferences section, with nothing that runs. It talks to main (uiLink.ts), so it works in any window.
import type { RendererPluginUi, SettingsSection } from '@artlux/sdk/renderer';
import { AssistantSettings } from './AssistantSettings';
import { setIpc } from './uiLink';

export const ui: RendererPluginUi = {
  id: 'assistant',
  activateUi(ctx) {
    setIpc(ctx.ipc);
    ctx.settings.register({ id: 'assistant', title: 'Assistant', Component: AssistantSettings } as unknown as SettingsSection);
  },
};
