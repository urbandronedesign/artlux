// assistant — main-process activation: the door an AI assistant on this PC comes through (docs/ASSISTANT.md).
// The tools run in the editor window, where the document is (plugin.renderer.ts); here is only the switch, the key and HTTP.
//
// Channels (namespaced 'plugin:assistant:*' by the host):
//   handle  assistant:act (AssistantAct → AssistantNow) · assistant:copy (AssistantCopy → true)
//   on      assistant:answer (AssistantAnswer)
//   send    assistant:ask (AssistantAsk) · assistant:changed (AssistantNow)
import { app, clipboard } from 'electron';
import * as path from 'node:path';
import type { MainPlugin, MainPluginContext } from '@artlux/sdk/main';
import { APP_DISPLAY_NAME, ARTLUX_CHANNEL } from '../../../shared/appIdentity';
import { createKeeper, type Keeper } from './keeper';
import { INSTRUCTIONS, INSTRUCTIONS_CALIBRATOR, proposing } from './words';
import type { AssistantAct, AssistantAnswer, AssistantCopy } from './types';

// ArtLux Dev has a profile of its own and may run beside the stable app: two apps cannot have one port. 41870 is ArtLux Interactive.
const PORT = ARTLUX_CHANNEL === 'dev' ? 41872 : 41871;
// NEVER IN AN UNATTENDED SHOW, whatever was saved: nobody is there to see who reads it. The Calibrator's night jobs run in broadcast too.
const BARRED = process.argv.includes('--broadcast') ? 'The assistant is never available in a broadcast.'
  : process.argv.includes('--headless') ? 'The assistant is never available without a window.' : null;

let keeper: Keeper | null = null;

export const plugin: MainPlugin = {
  manifest: { id: 'assistant', name: 'Assistant', version: '0.0.0' },
  activate({ ipc }: MainPluginContext): void {
    keeper = createKeeper({
      file: path.join(app.getPath('userData'), 'assistant.json'), port: PORT, barred: BARRED,
      about: { info: { name: ARTLUX_CHANNEL === 'dev' ? 'artlux-dev' : 'artlux-show', title: APP_DISPLAY_NAME, version: app.getVersion() }, instructions: __ARTLUX_APP__ === 'calibrator' ? INSTRUCTIONS_CALIBRATOR : INSTRUCTIONS },
      proposing: proposing(__ARTLUX_APP__ === 'calibrator' ? INSTRUCTIONS_CALIBRATOR : INSTRUCTIONS),
      ask: (q) => ipc.send('assistant:ask', q),
      tell: (n) => ipc.send('assistant:changed', n),
    });
    ipc.handle('assistant:act', (a) => keeper!.act(a as AssistantAct));
    ipc.handle('assistant:copy', (what) => { clipboard.writeText(keeper!.text(what as AssistantCopy)); return true; });
    ipc.on('assistant:answer', (a) => keeper?.answer(a as AssistantAnswer));
  },
  deactivate(): void { keeper?.stop(); keeper = null; },
  status: () => ({ state: 'ok', detail: BARRED ? 'never in this launch' : 'off until it is turned on in Preferences' }),
};
