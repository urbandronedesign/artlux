// assistant — renderer activation. Runs the tools, because the document is in this window; main holds the door (plugin.main.ts).
// It knows no tool: the host registers Show's (src/renderer/assistant), and any plugin may bring its own (SDK AssistantTool).
import type { AssistantToolRegistry, RendererPlugin, RendererPluginContext } from '@artlux/sdk/renderer';
import { scrub } from './scrub';
import type { AssistantAnswer, AssistantAsk } from './types';

export async function answer(tools: AssistantToolRegistry, q: AssistantAsk): Promise<AssistantAnswer> {
  if (q.do === 'list') return { id: q.id, list: tools.all().map(({ name, title, description, inputSchema, proposes }) => ({ name, title, description, inputSchema, ...(proposes && { proposes }) })) };
  const t = tools.all().find((x) => x.name === q.name);
  if (!t) return { id: q.id, text: `There is no tool ${q.name}.`, isError: true };
  try {
    const args = typeof q.args === 'object' && q.args !== null && !Array.isArray(q.args) ? (q.args as Record<string, unknown>) : {};
    return { id: q.id, text: scrub(await t.run(args)), isError: false };
  } catch (e) {
    // A plain Error is a tool saying what to ask instead. Anything else (a TypeError) is a bug of ours, and belongs in the log.
    if (!(e instanceof Error) || e.constructor !== Error) console.warn(`[assistant] ${q.name} failed`, e);
    return { id: q.id, text: scrub(e instanceof Error ? e.message : String(e)), isError: true };
  }
}

let off: (() => void) | null = null;
export const plugin: RendererPlugin = {
  manifest: { id: 'assistant', name: 'Assistant', version: '0.0.0' },
  activate(ctx: RendererPluginContext): void {
    // A projector window has no document.
    if (ctx.window !== 'main') return;
    off = ctx.ipc.on('assistant:ask', (q) => { void answer(ctx.assistantTools, q as AssistantAsk).then((a) => ctx.ipc.send('assistant:answer', a)); });
  },
  deactivate(): void { off?.(); off = null; },
};
