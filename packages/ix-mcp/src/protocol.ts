// MCP for the tools of a piece: the protocol itself is shared with ArtLux Show (packages/assistant-door). Here is only who answers.
import { serve as speak } from '@artlux/assistant-door/protocol';
import type { About, Transport } from '@artlux/assistant-door/protocol';
import { INSTRUCTIONS } from './tools.ts';
import type { Tools } from './tools.ts';

export { LEGACY, MAX_MESSAGE, MODERN } from '@artlux/assistant-door/protocol';
export type { Transport } from '@artlux/assistant-door/protocol';
export const ABOUT: About = { info: { name: 'artlux-interactive', title: 'ArtLux Interactive', version: '0.1.0' }, instructions: INSTRUCTIONS };
export const serve = (tools: Tools, transport: Transport): { stop(): void } => speak(tools, transport, ABOUT);
