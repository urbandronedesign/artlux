// The Model Context Protocol, only what tools need, over any transport that carries texts. Written from the specification of
// 2026-07-28 (stateless: each request carries its version) and of 2025-11-25 (a handshake first): a client may speak either.
// It knows no app: who answers, with which tools and which words, is handed in.

/** What a client is shown of a tool. An app may say more about its own. */
export interface Tool { name: string; title?: string; description: string; inputSchema: object; annotations?: object }
export interface Said { text: string; isError: boolean; /** A picture that belongs to the text. */ png?: Uint8Array }
export interface Tools { list: readonly Tool[]; call(name: string, args?: unknown, signal?: AbortSignal): Promise<Said>; /** In place of those of `About`. */ instructions?: string }
/** Who answers here. */
export interface About { info: { name: string; title: string; version: string }; /** What the model is told before its first call. */ instructions: string }

/** "RenameNode", "rename_node", "rename-node": the same name. */
const squash = (s: string) => s.toLowerCase().replace(/[_-]/g, '');
export const nameIn = (v: unknown, names: readonly string[]): string | undefined => { if (typeof v !== 'string') return undefined; const hits = names.filter(n => squash(n) === squash(v)); return hits.length === 1 ? hits[0] : undefined; };
/** The tool that is meant: also with other capitals, without the _, or behind "functions." or "mcp__server__". Undefined: none. */
export function toolName(name: string, names: readonly string[]): string | undefined {
  return names.includes(name) ? name : nameIn(name.replace(/^mcp__.*__/, '').replace(/^.*[./]/, ''), names);
}
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
/** Null: no picture that we give on. A large one comes as JPEG. */
export const mimeOf = (b: Uint8Array): 'image/png' | 'image/jpeg' | null => (PNG.every((x, i) => b[i] === x) ? 'image/png' : b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff ? 'image/jpeg' : null);

export interface Transport { /** One JSON-RPC message, without a line break in it. */ send(text: string): void; onMessage(hear: (text: string) => void): void }
export const MODERN = '2026-07-28', LEGACY = ['2025-11-25', '2025-06-18'];
export const MAX_MESSAGE = 2_000_000;
const PREFIX = 'io.modelcontextprotocol/', MAX_WAITING = 32;
type Obj = Record<string, any>;
type Id = string | number;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
class Wrong extends Error { code: number; data: unknown; constructor(code: number, message: string, data?: unknown) { super(message); this.code = code; this.data = data; } }

/** Answers until the transport is gone. `stop` cancels what is still being computed. `shaken`: the handshake was somewhere else, as over HTTP, where each message comes alone. */
export function serve(tools: Tools, transport: Transport, about: About, shaken = false): { stop(): void } {
  const busy = new Map<Id, AbortController>(), caps = { tools: {} }, instructions = tools.instructions ?? about.instructions;
  const send = (m: object) => transport.send(JSON.stringify({ jsonrpc: '2.0', ...m }));
  const fail = (id: Id | null, e: Wrong) => send({ ...(id !== null && { id }), error: { code: e.code, message: e.message, ...(e.data !== undefined && { data: e.data }) } });

  async function answer(method: string, params: Obj, signal: AbortSignal): Promise<object> {
    const meta = isObj(params._meta) ? params._meta : {}, version = meta[`${PREFIX}protocolVersion`], modern = version !== undefined;
    if (modern) {
      if (version !== MODERN) throw new Wrong(-32022, 'Unsupported protocol version', { supported: [MODERN], requested: String(version).slice(0, 40) });
      if (!isObj(meta[`${PREFIX}clientCapabilities`])) throw new Wrong(-32602, `Invalid params: _meta needs ${PREFIX}clientCapabilities`);
    } else if (method === 'initialize') {
      shaken = true;
      return { protocolVersion: LEGACY.includes(params.protocolVersion) ? params.protocolVersion : LEGACY[0], capabilities: caps, serverInfo: about.info, instructions };
    } else if (method === 'ping') return {};
    else if (!shaken) throw new Wrong(-32602, `Invalid params: _meta needs ${PREFIX}protocolVersion ("${MODERN}"), or send initialize first (${LEGACY.join(', ')})`);
    const done = (r: object, keep = false) => (modern ? { resultType: 'complete', ...r, ...(keep && { ttlMs: 3_600_000, cacheScope: 'private' }), _meta: { [`${PREFIX}serverInfo`]: about.info } } : r);
    if (method === 'server/discover' && modern) return done({ supportedVersions: [MODERN], capabilities: caps, instructions }, true);
    if (method === 'tools/list') return done({ tools: tools.list }, true);
    if (method === 'tools/call') {
      if (typeof params.name !== 'string') throw new Wrong(-32602, 'Invalid params: name is missing');
      const name = toolName(params.name, tools.list.map(t => t.name));
      if (!name) throw new Wrong(-32602, `Unknown tool: ${params.name.slice(0, 80)}. There is: ${tools.list.map(t => t.name).join(', ')}`);
      const { text, isError, png } = await tools.call(name, params.arguments, signal);
      return done({ content: [{ type: 'text', text }, ...(png ? [{ type: 'image', data: Buffer.from(png).toString('base64'), mimeType: mimeOf(png) ?? 'image/png' }] : [])], isError });
    }
    throw new Wrong(-32601, `Method not found: ${method.slice(0, 80)}`);
  }

  async function hear(raw: string): Promise<void> {
    let m: unknown;
    if (raw.length > MAX_MESSAGE) return fail(null, new Wrong(-32600, `Invalid request: more than ${MAX_MESSAGE} characters`));
    try { m = JSON.parse(raw); } catch { return fail(null, new Wrong(-32700, 'Parse error')); }
    if (!isObj(m)) return fail(null, new Wrong(-32600, 'Invalid request: one JSON-RPC object is expected'));
    // An answer to something this server never asks.
    if (!('method' in m) && ('result' in m || 'error' in m)) return;
    const id: Id | null = typeof m.id === 'string' || Number.isInteger(m.id) ? m.id : null, params = m.params ?? {};
    if (m.jsonrpc !== '2.0' || typeof m.method !== 'string' || !isObj(params) || ('id' in m && id === null)) return fail(id, new Wrong(-32600, 'Invalid request'));
    if (id === null) { if (m.method === 'notifications/cancelled') busy.get(params.requestId)?.abort(); return; }
    if (busy.has(id)) return fail(id, new Wrong(-32600, 'Invalid request: this id is still in use'));
    if (busy.size >= MAX_WAITING) return fail(id, new Wrong(-32603, 'Too many requests at once'));
    const stop = new AbortController();
    busy.set(id, stop);
    try { const result = await answer(m.method, params, stop.signal); if (!stop.signal.aborted) send({ id, result }); }
    catch (e) { if (!stop.signal.aborted) fail(id, e instanceof Wrong ? e : new Wrong(-32603, 'Internal error')); }
    finally { busy.delete(id); }
  }
  transport.onMessage(raw => { void hear(raw); });
  return { stop() { for (const s of busy.values()) s.abort(); } };
}
