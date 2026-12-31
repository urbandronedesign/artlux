// A model that says what the test wants, over real HTTP on this PC: in the way of OpenAI under /v1/chat/completions, in that of Claude under /v1/messages.
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';

export interface Asked { messages: any[]; system?: string; tools: any[]; model: string; [k: string]: any }
export interface Answer {
  text?: string; calls?: { name: string; args?: object; /** Instead of arguments. */ raw?: string }[];
  /** Instead of an answer. */ status?: number; body?: string; /** The header Retry-After of it. */ after?: string;
  /** Ends in the middle. */ cut?: boolean; /** Never ends. */ hang?: boolean; /** Waits so long before each word. */ slow?: number;
  /** The reason at the end. */ why?: string; /** Claude: its thinking ends before its signature. */ unsigned?: boolean; redirect?: string;
}
export async function falseModel(answer: (asked: Asked, n: number) => Answer, o: { key?: string; models?: string[] } = {}) {
  const asked: Asked[] = [], heads: Record<string, unknown>[] = [];
  let open = 0;
  const server = createServer((q, r) => {
    let s = '';
    q.on('data', d => { s += d; });
    q.on('end', async () => {
      heads.push(q.headers);
      const claude = q.url === '/v1/messages', key = q.headers['x-api-key'] ?? String(q.headers.authorization ?? '').replace('Bearer ', '');
      if (o.key && key !== o.key) { r.writeHead(401, { 'content-type': 'application/json' }).end(JSON.stringify({ error: { type: 'authentication_error', message: `invalid key ${key}` } })); return; }
      if (q.url === '/v1/models') { r.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ data: (o.models ?? ['false']).map(id => ({ id })) })); return; }
      if (!claude && q.url !== '/v1/chat/completions') { r.writeHead(404).end(); return; }
      const body = JSON.parse(s) as Asked, a = answer(body, asked.push(body) - 1);
      if (a.redirect) { r.writeHead(307, { location: a.redirect }).end(); return; }
      if (a.status) { r.writeHead(a.status, { 'content-type': 'application/json', ...(a.after && { 'retry-after': a.after }) }).end(a.body ?? '{}'); return; }
      r.writeHead(200, { 'content-type': 'text/event-stream' });
      open++; r.on('close', () => { open--; });
      const send = (e: object) => { r.write(claude ? `event: ${(e as { type: string }).type}\ndata: ${JSON.stringify(e)}\n\n` : `data: ${JSON.stringify(e)}\n\n`); };
      const words = (a.text ?? '').match(/\S+\s*/g) ?? [], calls = a.calls ?? [], json = (c: (typeof calls)[number]) => c.raw ?? JSON.stringify(c.args ?? {});
      const rest = () => new Promise(ok => setTimeout(ok, a.slow ?? 0));
      if (claude) {
        send({ type: 'message_start', message: { id: 'm', type: 'message', role: 'assistant', content: [], usage: { input_tokens: 1, output_tokens: 1 } } }); send({ type: 'ping' }); send({ type: 'something_new', x: 1 });
        let i = 0;
        send({ type: 'content_block_start', index: i, content_block: { type: 'thinking', thinking: '', signature: '' } }); send({ type: 'content_block_delta', index: i, delta: a.unsigned ? { type: 'thinking_delta', thinking: 'half a tho' } : { type: 'signature_delta', signature: `sig${asked.length}` } }); send({ type: 'content_block_stop', index: i++ });
        if (words.length) { send({ type: 'content_block_start', index: i, content_block: { type: 'text', text: '' } }); for (const w of words) { await rest(); if (r.destroyed) return; send({ type: 'content_block_delta', index: i, delta: { type: 'text_delta', text: w } }); } send({ type: 'content_block_stop', index: i++ }); }
        for (const c of calls) { const t = json(c); send({ type: 'content_block_start', index: i, content_block: { type: 'tool_use', id: `t${asked.length}_${i}`, name: c.name, input: {} } }); for (let k = 0; k < t.length; k += 7) send({ type: 'content_block_delta', index: i, delta: { type: 'input_json_delta', partial_json: t.slice(k, k + 7) } }); if (a.cut) { await new Promise(ok => setTimeout(ok, 50)); r.destroy(); return; } send({ type: 'content_block_stop', index: i++ }); }
        if (a.cut) { r.end(); return; } if (a.hang) return;
        send({ type: 'message_delta', delta: { stop_reason: a.why ?? (calls.length ? 'tool_use' : 'end_turn') }, usage: { output_tokens: 5 } }); send({ type: 'message_stop' }); r.end();
      } else {
        const delta = (d: object, why: string | null = null) => send({ choices: [{ index: 0, delta: d, finish_reason: why }] });
        delta({ role: 'assistant', content: '' });
        for (const w of words) { await rest(); if (r.destroyed) return; delta({ content: w }); }
        for (const [i, c] of calls.entries()) { const t = json(c); delta({ tool_calls: [{ index: i, id: `c${asked.length}_${i}`, type: 'function', function: { name: c.name, arguments: '' } }] }); for (let k = 0; k < t.length; k += 7) delta({ tool_calls: [{ index: i, function: { arguments: t.slice(k, k + 7) } }] }); }
        if (a.cut) { await new Promise(ok => setTimeout(ok, 50)); r.destroy(); return; } if (a.hang) return;
        delta({}, a.why ?? (calls.length ? 'tool_calls' : 'stop')); r.end('data: [DONE]\n\n');
      }
    });
  });
  // A test that fails must not leave the run waiting for this one.
  server.unref(); server.on('connection', s => { s.unref(); });
  await new Promise<void>(ok => server.listen(0, '127.0.0.1', ok));
  const { port } = server.address() as AddressInfo;
  return { url: `http://127.0.0.1:${port}/v1`, port, asked, heads, get open() { return open; }, stop: () => { server.closeAllConnections(); server.close(); } };
}
/** What the last tools said, whichever way it was sent. */
export function told(a: Asked): string {
  const l = a.messages.at(-1);
  return l.role === 'tool' ? l.content : Array.isArray(l.content) ? l.content.map((c: any) => (c.type === 'tool_result' ? c.content.map((x: any) => x.text ?? '').join('') : c.text ?? '')).join('\n') : l.content;
}
