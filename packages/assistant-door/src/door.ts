// The door for an assistant: MCP over HTTP, on this PC only. It knows nothing of projects: whoever opens it gives the tools.
// Written from "Streamable HTTP" of the specification of 2026-07-28, and of 2025-11-25 without a session. Each request comes alone and gets one JSON answer.
import { createHash, timingSafeEqual } from 'node:crypto';
import { createServer } from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { LEGACY, MAX_MESSAGE, MODERN, serve } from './protocol.ts';
import type { About, Tools } from './protocol.ts';

export const HOST = '127.0.0.1', PATH = '/mcp';
const MAX_WAITING = 32, LINGER = 500, META = 'io.modelcontextprotocol/';
/** Older versions say theirs in this header after the handshake; the first one with HTTP said nothing. */
const OLD = [...LEGACY, '2025-03-26'];
type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

export interface Door { port: number; close(): void }
/** Who sends, as the program itself says. `known`: this message says it at all; `begins`: a handshake, and what comes after it will not say it again. */
export interface Client { known: boolean; begins: boolean; name?: string; title?: string; /** The header User-Agent: each request has it, also one that does not say the name. */ agent: string }
/** A program, for `tools`. `id`: the same as long as it is the same one. Null: it could be one of several. */
export type Caller = { id: string; name: string | null } | null;
export interface DoorOptions { about: About; /** Where the person finds the key, for a program that has none or a wrong one: "In ArtLux Interactive: Assistant, Key, Copy". */ keyAt: string; key: string; /** 0: any that is free. */ port: number; /** Somebody with the key is here. What it gives is handed to `tools`. */ heard: (c: Client) => Caller; tools: (who: Caller) => Promise<Tools> }

/** The same time for every wrong key: both sides are made equally long first. */
function sameKey(given: string, key: string): boolean {
  const h = (s: string) => createHash('sha256').update(s).digest();
  return timingSafeEqual(h(given), h(key));
}
function client(m: unknown, agent = ''): Client {
  const params = isObj(m) && isObj(m.params) ? m.params : {}, begins = isObj(m) && m.method === 'initialize', info = begins ? params.clientInfo : (isObj(params._meta) ? params._meta : {})[`${META}clientInfo`], word = (v: unknown) => (typeof v === 'string' ? v.slice(0, 200) : undefined), c = isObj(info) ? info : {}, name = word(c.name), title = word(c.title);
  return { known: begins || isObj(info), begins, agent: agent.slice(0, 200), ...(name !== undefined && { name }), ...(title !== undefined && { title }) };
}
/** The names in the headers must be those of the body: a program between us could have let pass the one and not the other. Null: they fit. */
function mismatch(req: IncomingMessage, m: Obj): string | null {
  const params = isObj(m.params) ? m.params : {}, says = (isObj(params._meta) ? params._meta : {})[`${META}protocolVersion`], head = req.headers['mcp-protocol-version'];
  if (says === undefined && head !== MODERN) return null;
  const text = (v: string | string[] | undefined) => { const b = typeof v === 'string' && /^=\?base64\?(.*)\?=$/.exec(v); return b ? Buffer.from(b[1]!, 'base64').toString('utf8') : v; };
  const wants: [string, unknown, unknown][] = [['MCP-Protocol-Version', head, says], ['Mcp-Method', req.headers['mcp-method'], m.method], ...(m.method === 'tools/call' ? [['Mcp-Name', text(req.headers['mcp-name']), params.name] as [string, unknown, unknown]] : [])];
  const bad = wants.find(([, h, b]) => h === undefined || h !== b);
  return bad ? `Header mismatch: ${bad[0]} is missing, or is not what the body says` : null;
}
/** What HTTP says with an answer that is an error. The old versions know only the answer itself. */
const statusOf = (answer: Obj, modern: boolean): number => {
  const code = isObj(answer.error) ? answer.error.code : 0;
  return code === -32700 || code === -32600 || code === -32022 || (modern && code === -32602) ? 400 : modern && code === -32601 ? 404 : 200;
};

export async function openDoor(o: DoorOptions): Promise<Door> {
  let waiting = 0, port = 0;
  const say = (res: ServerResponse, status: number, body: object | null) => { if (res.destroyed) return; res.writeHead(status, { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...(body && { 'Content-Type': 'application/json' }) }); res.end(body && JSON.stringify(body)); };
  /** The answer goes out at once and the connection ends. What was still coming is thrown away for a moment first: Windows would else drop the answer with it, and the client only hears that something broke. */
  const refuse = (res: ServerResponse, status: number, message: string, headers: Record<string, string> = {}, code = -32000) => {
    if (res.destroyed) return;
    const { req } = res, body = Buffer.from(JSON.stringify({ jsonrpc: '2.0', error: { code, message } }));
    res.writeHead(status, { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Type': 'application/json', 'Content-Length': body.length, Connection: 'close', ...headers });
    if (req.complete) { res.end(body); return; }
    res.write(body);
    const late = setTimeout(() => res.end(), LINGER);
    req.once('close', () => clearTimeout(late)); req.once('end', () => { clearTimeout(late); res.end(); }); req.resume();
  };

  async function read(req: IncomingMessage): Promise<string | null> {
    if (Number(req.headers['content-length']) > MAX_MESSAGE) return null;
    const parts: Buffer[] = [];
    let size = 0;
    // Not `for await`: leaving that loop early closes the connection before the answer.
    return new Promise((done, fail) => {
      req.on('data', (p: Buffer) => { size += p.length; if (size > MAX_MESSAGE) done(null); else parts.push(p); });
      req.on('end', () => done(Buffer.concat(parts).toString('utf8'))); req.on('error', fail); req.on('close', () => fail(new Error('gone')));
    });
  }
  async function hear(req: IncomingMessage, res: ServerResponse): Promise<void> {
    // A web page, first of all: a browser always says where it comes from when it sends something, and a name that was bent to point at this PC stands in Host.
    if (req.headers.origin !== undefined) return refuse(res, 403, 'Not for web pages');
    if (req.headers.host !== `${HOST}:${port}`) return refuse(res, 403, 'Wrong host');
    // Before the path and the rest: whoever has no key learns nothing.
    if (!sameKey(/^Bearer +(\S+)$/i.exec(req.headers.authorization ?? '')?.[1] ?? '', o.key)) return refuse(res, 401, `The key is missing or wrong. ${o.keyAt}`, { 'WWW-Authenticate': 'Bearer' });
    if (req.url !== PATH) return refuse(res, 404, 'Nothing here');
    if (req.method !== 'POST') return refuse(res, 405, 'Only POST', { Allow: 'POST' });
    if (!/^application\/json *(;|$)/i.test(req.headers['content-type'] ?? '')) return refuse(res, 415, 'Only application/json');
    if (waiting >= MAX_WAITING) return refuse(res, 503, 'Too many requests at once');
    waiting++;
    try {
      const text = await read(req), head = req.headers['mcp-protocol-version'];
      if (text === null) return refuse(res, 413, `More than ${MAX_MESSAGE} bytes`);
      let m: unknown;
      try { m = JSON.parse(text); } catch { /* `serve` says it. */ }
      const who = o.heard(client(m, req.headers['user-agent']));
      if (isObj(m) && !('id' in m) && ('method' in m || 'result' in m || 'error' in m)) return say(res, 202, null);
      const meta = isObj(m) && isObj(m.params) && isObj(m.params._meta) ? m.params._meta : {}, modern = head === MODERN || meta[`${META}protocolVersion`] !== undefined;
      const wrong = isObj(m) ? mismatch(req, m) : null;
      if (wrong !== null) return say(res, 400, { jsonrpc: '2.0', ...(isObj(m) && (typeof m.id === 'string' || typeof m.id === 'number') && { id: m.id }), error: { code: -32020, message: wrong } });
      if (!modern && head !== undefined && !OLD.includes(String(head))) return refuse(res, 400, `This version of MCP is not known here. There is: ${[MODERN, ...LEGACY].join(', ')}`);
      const tools = await o.tools(who);
      await new Promise<void>(done => {
        let begin: (text: string) => void = () => {};
        const one = serve(tools, { onMessage: f => { begin = f; }, send: t => { const a = JSON.parse(t) as Obj; say(res, statusOf(a, modern), a); done(); } }, o.about, true);
        // Nobody waits any more: what is being computed is stopped, and a change that is not made yet is not made.
        res.once('close', () => { one.stop(); done(); });
        if (res.destroyed) done(); else begin(text);
      });
    } finally { waiting--; }
  }

  const server = createServer({ headersTimeout: 5000, requestTimeout: 15_000, connectionsCheckingInterval: 2000 }, (req, res) => { hear(req, res).catch(() => { if (!res.headersSent) refuse(res, 500, 'Internal error', {}, -32603); else res.destroy(); }); });
  server.maxConnections = 64;
  await new Promise<void>((ok, no) => { server.once('error', no); server.listen({ host: HOST, port: o.port, exclusive: true }, () => { server.off('error', no); ok(); }); });
  server.on('error', e => console.error('[assistant]', e));
  port = (server.address() as AddressInfo).port;
  // At once, also with somebody connected: the app must be able to end.
  return { port, close() { server.close(); server.closeAllConnections(); } };
}
