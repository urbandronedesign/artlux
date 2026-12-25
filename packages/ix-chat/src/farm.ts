// A LlmOnLan says every few seconds on the network that it is there (farm/src/beacon.js and snapshot.js of that project). Whoever is in the same network can say so too:
// nothing of it is believed but a name to show and a port, and the address is the one it came from.
import { isNear } from './address.ts';

/** `FARM_CHAT`: where every LlmOnLan answers. One that names another port is not listened to: it could be any service. */
export const FARM_GROUP = '239.255.43.10', FARM_PORT = 41998, FARM_CHAT = 4000;
export interface Farm { name: string; url: string; models: string[]; /** It has a password. */ locked: boolean; /** The length of a chat, in tokens. */ room?: number; healthy: boolean;
  /** What a model really is, by its id: many machines call theirs all the same. Only to be read. */ real?: Record<string, string>;
  /** All its places are taken, and so many wait before one. */ full?: boolean; waiting?: number }

const short = (v: unknown, max = 60): string => (typeof v === 'string' ? v.replace(/[\p{C}\p{Z}]+/gu, ' ').trim().slice(0, max) : '');
/** `chat`: the only port that is taken; null: any, for a test. Of all the rest that stands there, keys of other services too, nothing is kept. */
export function farmOf(text: string, from: string, chat: number | null = FARM_CHAT): Farm | null {
  if (text.length > 60_000 || !isNear(from)) return null;
  let s: Record<string, unknown>;
  try { s = JSON.parse(text) as Record<string, unknown>; } catch { return null; }
  if (typeof s !== 'object' || s === null || s.v !== 1) return null;
  const port = s.proxyPort, back = s.backend as { contextPerSlot?: unknown } | undefined, room = back?.contextPerSlot;
  if (!Number.isInteger(port) || (port as number) < 1 || (port as number) > 65535 || (chat !== null && port !== chat) || !Array.isArray(s.models)) return null;
  const said = (s.models as { id?: unknown; default?: unknown; underlying?: unknown }[]).slice(0, 50).filter(m => typeof m === 'object' && m !== null && typeof m.id === 'string' && /^[\w./:@+-]{1,100}$/.test(m.id)).sort((a, b) => Number(b.default === true) - Number(a.default === true)), models = said.map(m => m.id as string);
  if (!models.length) return null;
  // Of a path or a file only what one would call it.
  const real = Object.fromEntries(said.flatMap(m => { const n = short(m.underlying, 200).split(/[\\/]/).at(-1)!.replace(/\.gguf\b/i, '').trim().slice(0, 60); return n && n !== m.id ? [[m.id as string, n]] : []; }));
  const load = (typeof s.capacity === 'object' && s.capacity !== null ? s.capacity : {}) as { slots?: unknown; busy?: unknown; queued?: unknown }, count = (v: unknown): number => (Number.isInteger(v) && (v as number) > 0 ? Math.min(v as number, 999) : 0), slots = count(load.slots);
  return { name: short(s.name) || 'LlmOnLan', url: `http://${from.includes(':') ? `[${from}]` : from}:${port as number}/v1`, models, locked: s.requiresKey === true, healthy: s.healthy !== false, ...(Number.isInteger(room) && (room as number) > 1000 && { room: room as number }), ...(Object.keys(real).length && { real }), ...(slots > 0 && { full: count(load.busy) >= slots, waiting: count(load.queued) }) };
}
