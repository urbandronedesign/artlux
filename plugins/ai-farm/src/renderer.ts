// @artlux/plugin-ai-farm/renderer — renderer-process barrel. NEVER pull main/node code (farm.ts:
// dgram, fs, the network). The renderer half only pushes the two facts main cannot see (transport
// playing, open project path); the UI half (ui.ts) is the Preferences section.

export { plugin } from './plugin.renderer';
