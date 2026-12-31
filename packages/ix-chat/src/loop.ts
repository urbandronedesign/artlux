// The loop: what the person says goes to the model, the model calls tools, their answers go back, until it has only words left. Every way in which this could go on for ever has an end.
import { toolName } from '@artlux/ix-mcp';
import type { Tools } from '@artlux/ix-mcp';
import { Trouble } from './trouble.ts';
import { ask } from './wire.ts';
import type { AskOptions, Model, Question, Reply, Result, Shown, Turn } from './wire.ts';
import type { Code } from './trouble.ts';

export interface Limits {
  /** Questions to the model for one message of the person (owner, 2026-12-27: 60). */ steps: number; /** Calls in one answer. */ calls: number;
  /** Letters that the model writes for one message, seen or not. */ letters: number; /** For one message, with everything. */ ms: number;
  /** How often a proposal that does not fit goes back to the model. */ returns: number;
  /** The same call with the same answer. */ same: number;
  /** Letters of a whole chat, for a model that says nothing of its length. */ chat: number;
}
export const LIMITS: Limits = { steps: 60, calls: 8, letters: 240_000, ms: 300_000, returns: 5, same: 3, chat: 600_000 };
export interface Hooks extends Pick<AskOptions, 'firstMs' | 'idleMs' | 'maxOut'> {
  signal?: AbortSignal;
  /** A piece of the words of the model. */ onText?: (text: string) => void;
  /** Its last words do not count: it looks at its work once more, and says them again. */ onDrop?: () => void;
  /** Few answers are left for this message: what is done stays, and it says its last words soon. */ onSoon?: () => void;
  /** It has said something, or nothing, and uses this tool now. */ onTool?: (name: string) => void;
  /** The question did not get through, and is asked again: why. Null: an answer comes. */ onWait?: (code: Code | null) => void;
}
export type Outcome = { end: 'done' | 'stopped' } | { end: 'limit'; what: 'steps' | 'time' | 'length' | 'same' } | { end: 'failed'; why: string };
export interface Talk { say(text: string, h?: Hooks, /** That the person shows with these words. */ pictures?: Shown[]): Promise<Outcome>; readonly turns: readonly Turn[] }

/** What can be better a moment later, and is asked again by itself. */
const AGAIN = new Set<Code>(['busy', 'server', 'cut', 'offline', 'no-answer']), /** Before the second, third and fourth try of one question. */ WAITS = [2000, 6000, 15_000], /** All the waiting for one message. */ WAITED = 60_000, /** What a server can ask for at once. */ ASKED = 30_000;
const sleep = (ms: number, signal: AbortSignal) => new Promise<void>(ok => { const end = () => { clearTimeout(t); signal.removeEventListener('abort', end); ok(); }, t = setTimeout(end, ms); signal.addEventListener('abort', end); if (signal.aborted) end(); });
/** Who only reads: after so many answers of this kind in a row it is told, and after so many it is the end. */
const READS = new Set(['look', 'find', 'check']), ENOUGH = 15, TOO_LONG = 25, /** The same change, taken so often: it goes back and forth. */ TAKEN = 4;
/** Without what says why and on which state: the same change is the same. */
const change = (name: string, args: unknown) => { const { rev: _, why: __, ...rest } = (typeof args === 'object' && args !== null ? args : {}) as Record<string, unknown>; return JSON.stringify([name, rest]); };
/** Tools whose refusal means: this proposal does not fit. */
const WRITES = new Set(['edit', 'write_code', 'propose_show']);
/** What a person would see: from here on it is worth a look before the last word. One small edit is not, and stays quick. */
const LARGE = 3, large = (name: string, args: unknown) => (name === 'write_code' ? LARGE : name === 'edit' ? (() => { const l = (args as { edits?: unknown } | null)?.edits; return Array.isArray(l) ? l.reduce<number>((n, e) => n + (/^(make|addRecipe|addBlock)/.test(String((e as { do?: unknown } | null)?.do)) ? LARGE : 1), 0) : 0; })() : 0);
/** So many answers before the end it is told: one that goes on improving would end without a word to the person. */
const SOON = 6, /** How often the app plays its visits for one message: the piece as it is, and twice what was repaired. */ PLAYS = 3, /** Not said that it is done by then: the app plays its visits anyway, while there is time to repair. */ EARLY = 12;
const LEFT_OUT = '(Left out, because the chat is long. Read it again if you need it.)', STOPPED = '(The person stopped this answer.)', LONG = 20_000, /** What a picture takes in the memory of a model, in letters: about 2600 tokens. */ PICTURE = 8000;
/** A small model that cannot call tools writes the call as text. */
const written = (all: string, names: string[], text = all.slice(0, 4000)) => /["'](name|tool|function|tool_name)["']\s*:\s*["']([\w.]+)["']/.exec(text)?.[2]?.replace(/^functions?\./, '').toLowerCase() ?? /^\s*(?:```\w*\s*)?<?(?:tool_call|function_call)|^\s*(?:```\w*\s*)?(\w+)\s*\(\s*\{/.exec(text)?.[1] ?? (names.some(n => text.trim() === n) ? text.trim() : undefined);

/** "a screen Hall", "un écran Mur et un ruban de LED Ruban": the names that a person gives to screens and strips. */
export function namesSaid(text: string): string[] {
  const kind = "(?:[Ss]creens?|[Pp]rojectors?|[Ss]trips?|[éÉ]crans?|[Pp]rojecteurs?|[Rr]ubans?|[Bb]andeaux?|Bildschirme?|Leinwand|Beamer|LED-Streifen|Streifen)", glue = "(?:\\s+(?:de|d['’]|à|of|with)?\\s*LEDs?)?(?:\\s+(?:called|named|appelée?s?|nommée?s?|qui s['’]appelle|namens|genannt))?", name = "[\"“«]?\\s?(\\p{Lu}[\\p{L}\\p{N}]*)(?:\\s?[\"”»])?";
  return [...new Set([...text.matchAll(new RegExp(`(?<![\\p{L}])${kind}${glue}\\s+${name}(?:\\s+(?:and|et|und)\\s+${name})?`, 'gu'))].flatMap(m => [m[1]!, m[2]]).filter((n): n is string => !!n && !/^LEDs?$/i.test(n)))];
}
/** Without what the app has put before the words of the person, and behind them. */
const ownWords = (t: string) => t.replace(/^\[ArtLux: another model has talked[^]*?The person says now:\]\n/, '').replace(/^(?:\[ArtLux: [^\n]*\]\n)+/, '').replace(/\n\[ArtLux: [^\n]*\]$/, '');
/** What is sent of a chat that is longer than the model: first the old answers of tools go, then the oldest messages. Never for Claude: it refuses a history that was changed, and has room enough. */
export function fitted(turns: readonly Turn[], letters: number): Turn[] {
  const size = (t: Turn) => (t.who === 'person' ? t.text.length + (t.pictures?.length ?? 0) * PICTURE : t.who === 'model' ? t.text.length + JSON.stringify(t.calls).length : t.results.reduce((n, r) => n + r.text.length + (r.png ? PICTURE : 0), 0)), all = (l: Turn[]) => l.reduce((n, t) => n + size(t), 0);
  const l = [...turns], keep = l.length - 4;
  for (let i = 0; i < keep && all(l) > letters; i++) { const t = l[i]!; if (t.who === 'tools') l[i] = { who: 'tools', results: t.results.map(({ png: _, ...r }) => (r.text.length > 200 ? { ...r, text: LEFT_OUT } : r)) }; }
  for (let i = 0; i < keep && all(l) > letters; i++) { const t = l[i]!; if (t.who === 'person' && t.pictures?.length) l[i] = { who: 'person', text: `${t.text}\n(The person has shown ${t.pictures.map(p => JSON.stringify(p.name)).join(', ')} here. It is left out, because the chat is long.)` }; }
  while (all(l) > letters) { const next = l.findIndex((t, i) => i > 0 && t.who === 'person'); if (next < 0) break; l.splice(0, next); }
  if (all(l) > letters) { const now = l.findLast(t => t.who === 'person'); throw new Trouble(now?.who === 'person' && now.pictures?.length && all(l) - now.pictures.length * PICTURE <= letters ? 'pictures' : 'too-long'); }
  return l;
}

export function createTalk(o: { model: Model; system: string; /** Asked before each message: another piece may be open by now. */ tools: () => Promise<Tools>; limits?: Partial<Limits>; now?: () => number; ask?: (m: Model, q: Question, o: AskOptions) => Promise<Reply>; /** The wait before a question is asked again. */ pause?: (ms: number, signal: AbortSignal) => Promise<void> }): Talk {
  const lim = { ...LIMITS, ...o.limits }, now = o.now ?? (() => performance.now()), put = o.ask ?? ask, pause = o.pause ?? sleep, turns: Turn[] = [];
  let busy = false;
  const sent = (tools: Tools, maxOut: number): Turn[] => {
    const fixed = o.system.length + JSON.stringify(tools.list).length;
    if (o.model.kind === 'claude') { if (fixed + JSON.stringify(turns, (k, v: unknown) => (k === 'png' || k === 'jpeg' ? undefined : v)).length + turns.reduce((n, t) => n + (t.who === 'person' ? t.pictures?.length ?? 0 : 0), 0) * PICTURE > lim.chat) throw new Trouble('too-long'); return turns; }
    // Three letters to a token: German and French are longer than English, and a chat that is cut off in silence by the server is worse than a short one.
    return fitted(turns, o.model.room ? Math.max(6000, (o.model.room - maxOut) * 3 - fixed) : lim.chat);
  };
  /** All that the person has said. What the app alone has said is no wish: its English would choose the language of the piece. */
  const said = () => turns.flatMap(t => { const own = t.who === 'person' ? ownWords(t.text) : ''; return !own || own.startsWith('[ArtLux:') ? [] : [own]; }).join('\n'), wishes = () => said().slice(-4000), canPlay = (tools: Tools) => tools.list.some(t => t.name === 'check' && t.inputSchema.properties?.visits);
  /** Each call needs its answer, or the next request is refused. */
  const answers = (r: Reply, text: string): Turn => ({ who: 'tools', results: r.calls.map(c => ({ id: c.id, text, isError: true })) });

  async function go(text: string, h: Hooks, pictures: Shown[]): Promise<Outcome> {
    const start = now(), begun = turns.length, seen = new Map<string, number>(), maxOut = h.maxOut ?? (o.model.kind === 'claude' ? 32_000 : Math.min(16_000, Math.floor((o.model.room ?? 32_000) / 4)));
    // The time of the model alone: while the app plays its visits, the clock stands.
    const clock = new AbortController(); let spare = 0, late = setTimeout(() => clock.abort(), lim.ms);
    const stopped = async <T>(f: () => Promise<T>): Promise<T> => { const at = now(); clearTimeout(late); try { return await f(); } finally { spare += now() - at; late = setTimeout(() => clock.abort(), Math.max(0, lim.ms - (now() - start - spare))); } };
    const signal = h.signal ? AbortSignal.any([h.signal, clock.signal]) : clock.signal, over = () => signal.aborted;
    const ended = (): Outcome => (h.signal?.aborted ? { end: 'stopped' } : { end: 'limit', what: 'time' });
    let /** Pictures without a graphics card take long, and that is not the time of the model either: as long again as it has, at most. */ looked = 0, letters = 0, failed = 0, nudged = false, partial = '', work = 0, seenIt = false, checked = false, named = false, wrote = false, plays = 0, fresh = false, /** Its last look showed black and nothing else. */ black = false, blackSaid = false, /** The last words that the person has seen and that were taken back. */ words = '', /** They are off the screen, and nothing stands there instead. */ away = false, asked = false;
    /** `still`: they were not shown to be wrong. */
    const drop = (t: string, still = true) => { if (!still) words = ''; else if (t.trim()) words = t; away = true; h.onDrop?.(); };
    let waited = 0, waiting = false;
    const through = () => { if (waiting) { waiting = false; h.onWait?.(null); } };
    /** One question, and the same again while it is only the way or a busy server. Nothing of a broken answer is kept. */
    const question = async (q: Question, first: boolean): Promise<Reply> => {
      for (let tries = 0, silent = false; ; tries++) {
        partial = '';
        try {
          const r = await put(o.model, q, { signal, maxOut, ...(h.firstMs && { firstMs: h.firstMs }), ...(h.idleMs && { idleMs: h.idleMs }), onText: s => { if (over()) return; through(); partial += s; if (s.trim()) away = false; h.onText?.(s); } });
          through(); return r;
        } catch (e) {
          if (over() || !(e instanceof Trouble) || !AGAIN.has(e.code)) throw e;
          if (partial.trim()) drop('');
          partial = '';
          const mute = e.code === 'no-answer', ms = mute ? 0 : e.after !== undefined ? Math.min(e.after * 1000, ASKED) : WAITS[tries] ?? 0;
          // Who was never reached has most likely no program running: waiting does not start it.
          if (tries >= WAITS.length || (mute && silent) || (e.code === 'offline' && first && !tries) || waited + ms > WAITED) throw e;
          silent ||= mute; waited += ms; waiting = true; h.onWait?.(e.code);
          if (ms) await stopped(() => pause(ms, signal));
          if (over()) throw e;
        }
      }
    };
    turns.push({ who: 'person', text, ...(pictures.length && { pictures }) });
    try {
      const tools = await o.tools(), names = tools.list.map(t => t.name);
      // What every question carries, at four letters to a token, the room for a short chat and for the answer: a model that holds less would forget the beginning and go on as if nothing was.
      if (o.model.room && (o.system.length + JSON.stringify(tools.list).length) / 4 + 1500 + maxOut > o.model.room) throw new Trouble('small');
      let /** Answers in a row that only read. */ reading = 0, hurried = false; const taken = new Map<string, number>();
      /** What a new piece lacks of a beginning and an end goes in first, so that it is played too. */ let added: string | null = null;
      const visits = () => stopped(async () => { added = await tools.finish?.(wishes(), signal).catch(() => null) ?? null; return tools.call('check', { visits: true, wish: wishes() }, signal); }), told = () => (added ? `The app has added this to your proposal, for nobody had said it: ${added} If the wish wants it otherwise, or other words fit better, change it.\n` : '');
      for (let step = 0; ; step++) {
        if (over()) return ended();
        if (step >= lim.steps) return { end: 'limit', what: 'steps' };
        if (letters > lim.letters) return { end: 'limit', what: 'length' };
        if (now() - start - spare > lim.ms) return { end: 'limit', what: 'time' };
        const r = await question({ system: o.system, tools: tools.list, turns: sent(tools, maxOut) }, !step);
        letters += r.size;
        // "functions.edit" runs as edit, so it counts as edit here too.
        for (const c of r.calls) c.name = toolName(c.name, names) ?? c.name;
        turns.push({ who: 'model', text: r.text, calls: r.calls, ...(r.raw?.length && { raw: r.raw as never }) });
        partial = '';
        // Half a sentence is no last word, and a model that only thought until its end has said nothing at all.
        if (r.end === 'cut') { if (r.calls.length) turns.push(answers(r, 'Your answer was too long and was cut off, so nothing was done. Make a smaller call.')); else { drop(''); turns.push({ who: 'person', text: '[ArtLux: your answer was too long and was cut off, so the person has not got it. Think less, and go on: the next call, or your last words in at most three sentences.]' }); } if (++failed > lim.returns) return { end: 'failed', why: 'its answers are too long' }; continue; }
        if (!r.calls.length) {
          reading = 0;
          const call = written(r.text, names);
          if (call === undefined || !names.includes(call)) {
            // Models stop when the edit is taken, and half of a long wish is missing. Asked once, they find it.
            // They look for their own word in the room: a piece on "Wall" is lost for whoever said "Hall".
            if (wrote && !named && names.includes('look') && step + 2 <= lim.steps) {
              named = true; const room = await tools.call('look', { at: ['room'] }, signal), low = room.text.toLowerCase(), gone = room.isError ? [] : namesSaid(said()).filter(n => !low.includes(`"${n.toLowerCase()}`));
              if (gone.length) { drop(r.text); turns.push({ who: 'person', text: `[ArtLux: the person speaks of ${gone.slice(0, 4).map(n => `"${n}"`).join(' and ')}, and no screen or strip in the room has this name, so they will not find it. If it is the name of one, give it with renameOutput, such as {"do":"renameOutput","id":"wall","name":"${gone[0]!}"}. Then say your last words again, in the language of the person, without a word about this.]` }); continue; }
            }
            const time = step + 4 <= lim.steps && now() - start - spare <= lim.ms * 0.7;
            // "Done" rests on what the app has played, not on what the model believes. After a repair it is played again.
            if (work >= LARGE && fresh && plays < PLAYS && step + 2 <= lim.steps && canPlay(tools)) {
              const again = plays++ > 0; fresh = false; h.onTool?.('rehearse');
              const x = await visits();
              if (over()) return ended();
              const faults = /^REHEARSED: \d/m.test(x.text), last = plays >= PLAYS || !time, few = lim.steps - step - 1;
              if (!x.isError && (!again || faults)) {
                checked = true; drop(r.text, !faults);
                turns.push({ who: 'person', text: `[ArtLux: before the person reads this, the app has played visits of your proposal:\n${told()}${x.text.slice(x.text.indexOf('REHEARSED:'), LONG)}\n${!last && few <= 2 * SOON ? `Only ${few} more answers of yours are possible, the last words among them. ` : ''}${last ? 'There is no time to repair more.' : `${faults ? 'Repair each fault with one edit. ' : ''}${again ? '' : `Then take the message above piece by piece: is each thing it says in the proposal, and joined to what must move it?${names.includes('see') && !seenIt ? ' Call see, and look at the pictures.' : ''} Correct what is missing or wrong. `}`}Then say your last words again, in the language of the person and in plain words, without a word about this message. Add ${faults && last ? 'what is still wrong, and ' : ''}one sentence that names what nobody has tried yet, such as real hands on the real table. Never say that you tested more than stands here.]` });
                continue;
              }
            }
            // "Ready" was said of a lamp whose nine pictures were all black.
            if (black && wrote && !blackSaid && step + 2 <= lim.steps) {
              blackSaid = true; drop(r.text, false);
              turns.push({ who: 'person', text: `[ArtLux: the last time you looked, the picture was black, so nobody has seen that this works. ${time ? 'Find out why, repair it, and look again. If it stays black, s' : 'S'}ay so plainly in your last words, and do not call it ready. In the language of the person, without a word about this message.]` }); continue;
            }
            if (work < LARGE || checked || !time) {
              // Asked to look once more, some have nothing to add, and the person would stand before an empty chat.
              if (!r.text.trim() && !asked && step + 2 <= lim.steps) { asked = true; turns.push({ who: 'person', text: '[ArtLux: your answer was empty. Say your last words to the person now, in their language: what they see, and what is still missing.]' }); continue; }
              return { end: 'done' };
            }
            checked = true; drop(r.text);
            turns.push({ who: 'person', text: `[ArtLux: before the person reads this, check it. Take the message above piece by piece: is each thing it says in the proposal, and joined to what must move it?${names.includes('see') && !seenIt ? ' Call see, and look at the pictures.' : ''} Correct what is missing or wrong. Then say your last words again, in the language of the person, without a word about this check.]` });
            continue;
          }
          // Code is nothing for a beginner to read.
          drop('');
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
          const a = c.broken !== undefined ? { text: `The arguments are not JSON, so nothing was done. ${c.fault ?? `You sent: ${JSON.stringify(c.broken)}`}`, isError: true } : c.name === 'see' && looked < lim.ms ? await (async () => { const at = now(); try { return await stopped(() => tools.call(c.name, c.args, signal)); } finally { looked += now() - at; } })() : await tools.call(c.name, c.args, signal);
          const s = a.text.length > LONG ? { ...a, text: `${a.text.slice(0, LONG)}… cut` } : a;
          results.push({ ...s, id: c.id });
          if (WRITES.has(c.name)) { if (a.isError) { failed++; last = a.text; } else { failed = 0; wrote = fresh = true; words = ''; work += large(c.name, c.args); seenIt = false; const k = change(c.name, c.args), n = (taken.get(k) ?? 0) + 1; taken.set(k, n); same ||= n >= TAKEN; } }
          if (c.name === 'see' && !a.isError) { seenIt = true; black = /NOTHING TO SEE: all of it is black/.test(a.text) && !/the most frequent colour is|the ground #|NOTHING TO SEE: all of it is #/.test(a.text); }
          const key = JSON.stringify([c.name, c.broken ?? c.args, a.text]), n = (seen.get(key) ?? 0) + 1;
          seen.set(key, n); same ||= n >= lim.same;
        }
        // Behind the answer of a tool, for some models refuse a message of the person here.
        const behind = (t: string) => { const l = results.at(-1); if (l) results[results.length - 1] = { ...l, text: `${l.text}\n[ArtLux: ${t}]` }; };
        if (step === lim.steps - EARLY && work >= LARGE && fresh && !plays && !over() && canPlay(tools)) {
          plays++; fresh = false; h.onTool?.('rehearse'); const x = await visits();
          if (!x.isError && !over()) behind(`the app has played visits of your proposal as it is now:\n${told()}${x.text.slice(x.text.indexOf('REHEARSED:'), LONG)}\nOnly ${EARLY - 1} more answers of yours are possible. Repair the faults, and begin nothing new.`);
        }
        reading = r.calls.every(c => READS.has(c.name)) ? reading + 1 : 0;
        if (reading === ENOUGH && !hurried) { hurried = true; behind('you have searched long enough. Build now with what you have found, or say to the person what is missing.'); }
        if (step === lim.steps - 2) behind('your next answer is the last one that is possible: only words to the person, no tool. Say what they see, what is still missing, and what nobody has tried.');
        if (step === lim.steps - SOON) h.onSoon?.();
        if (step === lim.steps - SOON) behind(`only ${SOON - 1} more answers of yours are possible for this message. Repair what is broken with one edit, begin nothing new, and then say your last words to the person: what they see, and what is still missing.`);
        if (over()) return ended();
        if (failed > lim.returns) return { end: 'failed', why: last.split('\n')[0]!.slice(0, 300) };
        if (same) return { end: 'limit', what: 'same' };
        if (reading >= TOO_LONG) return { end: 'limit', what: 'steps' };
      }
    } catch (e) {
      if (over()) return ended();
      // Nothing came back at all: the message is sent again as if it was new, and must not stand there twice.
      if (turns.length === begun + 1) turns.pop();
      throw e;
    } finally {
      clearTimeout(late);
      // However it ended, the last words that were not wrong are better than none.
      if (away && words && !h.signal?.aborted) h.onText?.(words);
      // The next message comes behind an answer, however short: some models refuse two of the same side.
      if (over() && turns.at(-1)?.who !== 'model') turns.push({ who: 'model', text: partial.trim() ? `${partial.trim()} ${STOPPED}` : STOPPED, calls: [] });
    }
  }
  return {
    turns,
    async say(text, h = {}, pictures = []) { if (busy) throw new Error('it is still answering'); busy = true; try { const r = await go(text, h, pictures); /* It ran out in the middle: what stands on the card still gets its beginning and its end. */ if (r.end === 'limit' && !h.signal?.aborted) await o.tools().then(t => t.finish?.(wishes(), h.signal)).catch(() => null); return r; } finally { busy = false; } },
  };
}
