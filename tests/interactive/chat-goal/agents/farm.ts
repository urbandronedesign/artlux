// A model of a LlmOnLan in this network, by what is really served there. The address is heard, stays in memory and is never written; the name of the machine neither.
//   … --agent tests/interactive/chat-goal/agents/farm.ts -- --serves "A model" [--machine "A name"] [--minutes 5]
// Other people work there: it asks one question at a time, begins a message only when the machine is free, and gives up after ten minutes of waiting. Nothing of this PC goes along.
import { createSocket } from 'node:dgram';
import { homedir, hostname, userInfo } from 'node:os';
import path from 'node:path';
import { farmOf } from '../../../../packages/ix-chat/src/index.ts';
import type { Farm } from '../../../../packages/ix-chat/src/index.ts';
import type { CreateAgent } from '../kit/types.ts';
import { createAgent as ixChat } from './ix-chat.ts';

/** The run leaves such a wish out of its table: it says nothing about the model. */
const away = (why: string) => Object.assign(new Error(why), { code: 'busy' });
export const ONE = true;
const GROUP = '239.255.43.10', PORT = 41998, nap = (ms: number) => new Promise(r => setTimeout(r, ms));
export const createAgent: CreateAgent = async args => {
  const opt = (n: string) => { const i = args.indexOf(`--${n}`); return i < 0 ? undefined : args[i + 1]; }, machine = opt('machine')?.toLowerCase() ?? '', serves = opt('serves')?.toLowerCase(); if (!serves) throw new Error('Say which model: --serves "its name"');
  let farm: Farm | null = null, load = { taken: false, at: 0 }, asked = false, mineIs = ''; const s = createSocket({ type: 'udp4', reuseAddr: true });
  s.on('message', (m, from) => { try { const t = m.toString(), f = farmOf(t, from.address); if (!f || f.locked || !f.name.toLowerCase().includes(machine) || !JSON.stringify(f.real ?? f.models).toLowerCase().includes(serves) || (mineIs && f.url !== mineIs)) return; const c = (JSON.parse(t) as { capacity?: { busy?: number | null; queued?: number | null; clients?: number } }).capacity; farm = f;
      // Some do not say how much they work, only how many people they know. We are one of them once we have asked.
      load = { taken: typeof c?.busy === 'number' ? c.busy > 0 || (c.queued ?? 0) > 0 : (c?.clients ?? 0) > (asked ? 1 : 0), at: Date.now() }; } catch { /* Not one of ours. */ } });
  await new Promise<void>((ok, no) => { s.once('error', no); s.bind(PORT, () => { s.addMembership(GROUP); ok(); }); }); s.unref();
  for (let i = 0; i < 200 && !farm; i++) await nap(100); const f = farm as Farm | null; if (!f) { s.close(); throw new Error(`No machine with "${serves}" is heard in this network.`); } mineIs = f.url;
  /** Three signs of life in a row that say nobody works there. Each one comes several times, once for each of our networks. */
  const free = async () => { const until = Date.now() + 600_000; for (let calm = 0, seen = load.at; calm < 3;) { if (Date.now() > until) throw away('the machine was busy'); await nap(250); if (load.at - seen < 1000) { if (Date.now() - seen > 30_000) throw away('the machine is gone'); continue; } seen = load.at; calm = load.taken ? 0 : calm + 1; } };
  const real = globalThis.fetch, mine = [userInfo().username, hostname(), homedir(), path.join(import.meta.dirname, '../../../..')].map(w => w.replaceAll('\\', '/').toLowerCase()).filter(w => w.length > 2), host = new URL(f.url).host;
  globalThis.fetch = (async (u, o) => { if (new URL(String(u)).host === host && typeof o?.body === 'string') { const low = o.body.replace(/;base64,[A-Za-z0-9+/=]+/g, '').toLowerCase().replace(/\\+/g, '/'); if (mine.some(w => low.includes(w))) throw new Error('Something of this PC stood in the question, so it was not sent.'); asked = true; } return real(u, o); }) as typeof fetch;
  const model = f.models[0]!, a = await ixChat([host, '--model', model, ...(f.room ? ['--room', String(f.room)] : []), '--minutes', opt('minutes') ?? '5']);
  return { name: `ix-chat, ${(f.real?.[model] ?? model).split(' · ')[0]}`, close: () => s.close(), ready: free, open: (start, about) => a.open(start, about) };
};
