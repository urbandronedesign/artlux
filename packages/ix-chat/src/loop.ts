// The loop: what the person says goes to the model, the model calls tools, their answers go back, until it has only words left. Every way in which this could go on for ever has an end.
import type { Tools } from '@artlux/ix-mcp';
import { Trouble } from './trouble.ts';
import { ask } from './wire.ts';
import type { AskOptions, Model, Question, Reply, Result, Turn } from './wire.ts';

export interface Limits {
  /** Questions to the model for one message of the person. */ steps: number; /** Calls in one answer. */ calls: number;
  /** Letters that the model writes for one message, seen or not. */ letters: number; /** For one message, with everything. */ ms: number;
  /** How often a proposal that does not fit goes back to the model. */ returns: number;
  /** The same call with the same answer. */ same: number;
  /** Letters of a whole chat, for a model that says nothing of its length. */ chat: number;
}
export const LIMITS: Limits = { steps: 40, calls: 8, letters: 240_000, ms: 300_000, returns: 5, same: 3, chat: 600_000 };
export interface Hooks extends Pick<AskOptions, 'firstMs' | 'idleMs' | 'maxOut'> {
  signal?: AbortSignal;
  /** A piece of the words of the model. */ onText?: (text: string) => void;
  /** Its last words do not count: it looks at its work once more, and says them again. */ onDrop?: () => void;
  /** It has said something, or nothing, and uses this tool now. */ onTool?: (name: string) => void;
}
export type Outcome = { end: 'done' | 'stopped' } | { end: 'limit'; what: 'steps' | 'time' | 'length' | 'same' } | { end: 'failed'; why: string };
export interface Talk { say(text: string, h?: Hooks): Promise<Outcome>; readonly turns: readonly Turn[] }

/** Tools whose refusal means: this proposal does not fit. */
const WRITES = new Set(['edit', 'write_code', 'propose_show']);
/** What a person would see: from here on it is worth a look before the last word. One small edit is not, and stays quick. */
const LARGE = 3, large = (name: string, args: unknown) => (name === 'write_code' ? LARGE : name === 'edit' ? (() => { const l = (args as { edits?: unknown } | null)?.edits; return Array.isArray(l) ? l.reduce<number>((n, e) => n + (/^(make|addRecipe|addBlock)/.test(String((e as { do?: unknown } | null)?.do)) ? LARGE : 1), 0) : 0; })() : 0);
const LEFT_OUT = '(Left out, because the chat is long. Read it again if you need it.)', STOPPED = '(The person stopped this answer.)', LONG = 20_000;
/** A small model that cannot call tools writes the call as text. */
const written = (all: string, names: string[], text = all.slice(0, 4000)) => /["'](name|tool|function|tool_name)["']\s*:\s*["']([\w.]+)["']/.exec(text)?.[2]?.replace(/^functions?\./, '').toLowerCase() ?? /^\s*(?:```\w*\s*)?<?(?:tool_call|function_call)|^\s*(?:```\w*\s*)?(\w+)\s*\(\s*\{/.exec(text)?.[1] ?? (names.some(n => text.trim() === n) ? text.trim() : undefined);

/** What is sent of a chat that is longer than the model: first the old answers of tools go, then the oldest messages. Never for Claude: it refuses a history that was changed, and has room enough. */
export function fitted(turns: readonly Turn[], letters: number): Turn[] {
  const size = (t: Turn) => (t.who === 'person' ? t.text.length : t.who === 'model' ? t.text.length + JSON.stringify(t.calls).length : t.results.reduce((n, r) => n + r.text.length, 0)), all = (l: Turn[]) => l.reduce((n, t) => n + size(t), 0);
  const l = [...turns], keep = l.length - 4;
  for (let i = 0; i < keep && all(l) > letters; i++) { const t = l[i]!; if (t.who === 'tools') l[i] = { who: 'tools', results: t.results.map(({ png: _, ...r }) => (r.text.length > 200 ? { ...r, text: LEFT_OUT } : r)) }; }
  while (all(l) > letters) { const next = l.findIndex((t, i) => i > 0 && t.who === 'person'); if (next < 0) break; l.splice(0, next); }
  if (all(l) > letters) throw new Trouble('too-long');
  return l;
}

export function createTalk(o: { model: Model; system: string; /** Asked before each message: another piece may be open by now. */ tools: () => Promise<Tools>; limits?: Partial<Limits>; now?: () => number; ask?: (m: Model, q: Question, o: AskOptions) => Promise<Reply> }): Talk {
  const lim = { ...LIMITS, ...o.limits }, now = o.now ?? (() => performance.now()), put = o.ask ?? ask, turns: Turn[] = [];
  let busy = false;
  const sent = (tools: Tools, maxOut: number): Turn[] => {
    const fixed = o.system.length + JSON.stringify(tools.list).length;
    if (o.model.kind === 'claude') { if (fixed + JSON.stringify(turns, (k, v: unknown) => (k === 'png' ? undefined : v)).length > lim.chat) throw new Trouble('too-long'); return turns; }
    // Three letters to a token: German and French are longer than English, and a chat that is cut off in silence by the server is worse than a short one.
    return fitted(turns, o.model.room ? Math.max(6000, (o.model.room - maxOut) * 3 - fixed) : lim.chat);
  };
  /** Each call needs its answer, or the next request is refused. */
  const answers = (r: Reply, text: string): Turn => ({ who: 'tools', results: r.calls.map(c => ({ id: c.id, text, isError: true })) });

  async function go(text: string, h: Hooks): Promise<Outcome> {
    const start = now(), begun = turns.length, seen = new Map<string, number>(), maxOut = h.maxOut ?? (o.model.kind === 'claude' ? 32_000 : Math.min(16_000, Math.floor((o.model.room ?? 32_000) / 4)));
    const clock = AbortSignal.timeout(lim.ms), signal = h.signal ? AbortSignal.any([h.signal, clock]) : clock, over = () => signal.aborted;
    const ended = (): Outcome => (h.signal?.aborted ? { end: 'stopped' } : { end: 'limit', what: 'time' });
    let letters = 0, failed = 0, nudged = false, partial = '', work = 0, seenIt = false, checked = false;
    turns.push({ who: 'person', text });
    try {
      const tools = await o.tools(), names = tools.list.map(t => t.name);
      for (let step = 0; ; step++) {
        if (over()) return ended();
        if (step >= lim.steps) return { end: 'limit', what: 'steps' };
        if (letters > lim.letters) return { end: 'limit', what: 'length' };
        if (now() - start > lim.ms) return { end: 'limit', what: 'time' };
        partial = '';
        const r = await put(o.model, { system: o.system, tools: tools.list, turns: sent(tools, maxOut) }, { signal, maxOut, ...(h.firstMs && { firstMs: h.firstMs }), ...(h.idleMs && { idleMs: h.idleMs }), onText: s => { if (over()) return; partial += s; h.onText?.(s); } });
        letters += r.size;
        turns.push({ who: 'model', text: r.text, calls: r.calls, ...(r.raw?.length && { raw: r.raw as never }) });
        partial = '';
        if (r.end === 'cut' && r.calls.length) { turns.push(answers(r, 'Your answer was too long and was cut off, so nothing was done. Make a smaller call.')); if (++failed > lim.returns) return { end: 'failed', why: 'its answers are too long' }; continue; }
        if (!r.calls.length) {
          const call = written(r.text, names);
          if (call === undefined || !names.includes(call)) {
            // Models stop when the edit is taken, and half of a long wish is missing. Asked once, they find it.
            if (work < LARGE || checked || step + 4 > lim.steps || now() - start > lim.ms * 0.7) return { end: 'done' };
            checked = true; h.onDrop?.();
            turns.push({ who: 'person', text: `[ArtLux: before the person reads this, check it. Take the message above piece by piece: is each thing it says in the proposal, and joined to what must move it?${names.includes('see') && !seenIt ? ' Call see, and look at the pictures.' : ''} Correct what is missing or wrong. Then say your last words again, in the language of the person, without a word about this check.]` });
            continue;
          }
          if (nudged) throw new Trouble('no-tools');
          nudged = true;
          turns.push({ who: 'person', text: '[ArtLux: you wrote a tool call as text, so nothing happened. Call the tool itself.]' });
          continue;
        }
        const results: Result[] = [];
        let same = false, last = '';
        turns.push({ who: 'tools', results });
        for (const [i, c] of r.calls.entries()) {
          if (over()) { results.push({ id: c.id, text: 'The person stopped this. Nothing was done.', isError: true }); continue; }
          if (i >= lim.calls) { results.push({ id: c.id, text: `Not done: at most ${lim.calls} calls at once.`, isError: true }); continue; }
          h.onTool?.(c.name);
          const a = c.broken !== undefined ? { text: `The arguments are not JSON, so nothing was done. You sent: ${JSON.stringify(c.broken)}`, isError: true } : await tools.call(c.name, c.args, signal);
          const s = a.text.length > LONG ? { ...a, text: `${a.text.slice(0, LONG)}… cut` } : a;
          results.push({ ...s, id: c.id });
          if (WRITES.has(c.name)) { if (a.isError) { failed++; last = a.text; } else { failed = 0; work += large(c.name, c.args); seenIt = false; } }
          if (c.name === 'see' && !a.isError) seenIt = true;
          const key = JSON.stringify([c.name, c.broken ?? c.args, a.text]), n = (seen.get(key) ?? 0) + 1;
          seen.set(key, n); same ||= n >= lim.same;
        }
        if (over()) return ended();
        if (failed > lim.returns) return { end: 'failed', why: last.split('\n')[0]!.slice(0, 300) };
        if (same) return { end: 'limit', what: 'same' };
      }
    } catch (e) {
      if (over()) return ended();
      // Nothing came back at all: the message is sent again as if it was new, and must not stand there twice.
      if (turns.length === begun + 1) turns.pop();
      throw e;
    } finally {
      // The next message comes behind an answer, however short: some models refuse two of the same side.
      if (over() && turns.at(-1)?.who !== 'model') turns.push({ who: 'model', text: partial.trim() ? `${partial.trim()} ${STOPPED}` : STOPPED, calls: [] });
    }
  }
  return {
    turns,
    async say(text, h = {}) { if (busy) throw new Error('it is still answering'); busy = true; try { return await go(text, h); } finally { busy = false; } },
  };
}
