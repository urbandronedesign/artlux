// How the UI half reaches main: the IPC handle `activateUi` was given — the same bridge in every window.
import type { PluginIpc } from '@artlux/sdk/renderer';
let ipc: PluginIpc | null = null;
export function setIpc(i: PluginIpc): void { ipc = i; }
export function getIpc(): PluginIpc | null { return ipc; }
