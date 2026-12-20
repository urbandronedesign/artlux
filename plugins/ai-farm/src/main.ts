// @artlux/plugin-ai-farm/main — main-process barrel. Single module identity for the farm dispatcher
// (discovery, jobs, downloads). The host reaches it only through here; the plugin's own files import
// each other relatively. NEVER pull renderer/React code from this entry, and never the engine.

export { plugin } from './plugin.main';
