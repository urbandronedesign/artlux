// Models that one need not type: a LlmOnLan that says on the network that it is there, and what runs on this PC.
import { createSocket } from 'node:dgram';
import { networkInterfaces } from 'node:os';
import { bodyOf, FARM_CHAT, FARM_GROUP, FARM_PORT, farmOf, listModels } from '@artlux/ix-chat';
import type { Farm } from '@artlux/ix-chat';
import type { Found } from '../preload/chat.ts';

/** `own`: where the one on this PC tells of itself, for one that says nothing on the network. `only`: a test, which must hear nobody but itself. */
export interface Ears { port?: number; own: string | null; only?: boolean; /** The port of the chat, in a test: null is any. */ chat?: number | null }
/** Hears who is there until it is stopped. They say it every few seconds. */
export function listenFarms(o: Ears): (heard: (f: Farm) => void) => () => void {
  return heard => {
    const over = new AbortController(), take = (text: string, from: string) => { const f = farmOf(text, from, o.chat === undefined ? FARM_CHAT : o.chat); if (f && !over.signal.aborted) heard(f); };
    let s: ReturnType<typeof createSocket> | null = null;
    const ears = () => {
      if (over.signal.aborted) return;
      const mine = s = createSocket({ type: 'udp4', reuseAddr: !o.only });
      mine.on('error', e => { console.warn('[chat]', e.message); try { mine.close(); } catch { /* Closed already. */ } if (!over.signal.aborted) setTimeout(ears, 5000).unref(); }).on('message', (m, from) => take(m.toString('utf8'), from.address));
      mine.bind(o.port ?? FARM_PORT, o.only ? '127.0.0.1' : undefined, () => { if (!o.only) for (const a of Object.values(networkInterfaces()).flat()) if (a?.family === 'IPv4' && !a.internal) try { mine.addMembership(FARM_GROUP, a.address); } catch { /* This card has no multicast: they broadcast too. */ } });
    };
    ears();
    const own = async () => { const r = await fetch(o.own!, { signal: AbortSignal.any([over.signal, AbortSignal.timeout(2000)]), redirect: 'error' }); if (r.ok) take((await bodyOf(r, 60_000)).text, '127.0.0.1'); }, ask = () => void own().catch(() => { /* Most PCs have none. */ }), beat = o.own ? setInterval(ask, 5000) : undefined;
    beat?.unref(); if (o.own) ask();
    return () => { over.abort(); clearInterval(beat); try { s?.close(); } catch { /* Closed already. */ } };
  };
}
/** The LlmOnLan of one machine, asked by its address: for a network that loses what they call out. It tells there the same as on the network. Null: none answers. */
export function askFarm(o: { port?: number; /** As in `Ears`. */ chat?: number | null } = {}): (host: string) => Promise<Farm | null> {
  return async host => { try { const r = await fetch(`http://${host}:${o.port ?? 41997}/lol/self`, { signal: AbortSignal.timeout(3000), redirect: 'error' }); return r.ok ? farmOf((await bodyOf(r, 60_000)).text, host.replace(/^\[|\]$/g, ''), o.chat === undefined ? FARM_CHAT : o.chat) : null; } catch { return null; } };
}
/** Is it what it says? It gives a list, and what it has announced stands in it. */
export async function answers(f: Farm, key?: string): Promise<boolean> { const l = await listModels({ kind: 'openai', url: f.url, ...(key && { key }) }, undefined, 5000); return f.models.some(m => l.includes(m)); }

type Tell = (f: Found) => void;
/** Programs on this PC that speak the chat API, asked once, when the person wants it. */
export function findModels(near: { name: string; url: string }[]): (found: Tell, signal: AbortSignal) => Promise<void> {
  // Nobody at an address is no fault: most PCs have none of these.
  return async (found, signal) => { await Promise.allSettled(near.map(async n => { const models = await listModels({ kind: 'openai', url: n.url }, signal, 2000); if (models.length) found({ kind: 'other', name: n.name, url: n.url, models: models.map(id => ({ id, name: id })), locked: false }); })); };
}
