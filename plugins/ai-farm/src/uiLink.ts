// How the ai-farm UI half reaches main: the IPC handle `activateUi` was given — the same bridge in
// every window, so the Preferences section works from a panel window exactly as from the editor.
import type { PluginIpc } from '@artlux/sdk/renderer';
let ipc: PluginIpc | null = null;
export function setIpc(i: PluginIpc): void { ipc = i; }
export function getIpc(): PluginIpc | null { return ipc; }
