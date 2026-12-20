// @artlux/plugin-virtual-production/renderer — renderer-process barrel. NEVER pull main/node code.
//
// Host code imports the plugin ONLY through this barrel (or /main); the plugin's own files import each other
// relatively, so vpStore — the one singleton both the panels and the 3D overlay read — has a single module identity.

export { plugin } from './plugin.renderer';
export * as vpStore from './vpStore';
export { newVpDocument } from './vpModel';
export type { VpLivePose, VpEngineStatus } from './vpStore';
