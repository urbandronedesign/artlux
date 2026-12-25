// A long talk is not sent whole to the window for each word that comes: only what is new in it.
import type { ChatLine, ChatNow } from './chat.ts';

export interface ChatTold extends ChatNow { /** Of all lines, as they stand. `lines` holds only those that are new or other than before. */ order: number[]; /** Words that came behind a line: from the letter `at` on. */ grew: { id: number; at: number; more: string }[] }
const textOf = (l: ChatLine) => (l.who === 'me' || l.who === 'model' ? l.text : null);

/** In main: remembers what the window was told last. */
export function createTold(): (now: ChatNow) => ChatTold {
  let had = new Map<number, string>();
  return now => {
    const next = new Map<number, string>(), lines: ChatLine[] = [], grew: ChatTold['grew'] = [];
    for (const l of now.lines) {
      const was = had.get(l.id), t = textOf(l), is = t ?? JSON.stringify(l); next.set(l.id, is);
      if (was === is) continue;
      if (t !== null && was !== undefined && t.startsWith(was)) grew.push({ id: l.id, at: was.length, more: t.slice(was.length) }); else lines.push(l);
    }
    had = next;
    return { ...now, lines, order: now.lines.map(l => l.id), grew };
  };
}
/** In the window. Null: something is missing here, so all of it must be asked for. */
export function joined(was: ChatNow, { order, grew, ...told }: ChatTold): ChatNow | null {
  const by = new Map(was.lines.map(l => [l.id, l])); for (const l of told.lines) by.set(l.id, l);
  for (const g of grew) { const l = by.get(g.id); if (!l || (l.who !== 'me' && l.who !== 'model') || l.text.length < g.at) return null; by.set(g.id, { ...l, text: l.text.slice(0, g.at) + g.more }); }
  const lines = order.flatMap(id => by.get(id) ?? []);
  return lines.length === order.length ? { ...told, lines } : null;
}
