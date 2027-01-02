// What an app needs to let an assistant in: the protocol and the door. Each call of openDoor is one door with its own state; this package keeps none.
// An app that only speaks MCP over something else (stdio), or runs in a window, takes ./protocol, which needs nothing of Node's network.
export { HOST, openDoor, PATH } from './door.ts';
export type { Caller, Client, Door, DoorOptions } from './door.ts';
export { LEGACY, MAX_MESSAGE, mimeOf, MODERN, nameIn, serve, toolName } from './protocol.ts';
export type { About, Said, Tool, Tools, Transport } from './protocol.ts';
