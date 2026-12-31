// The keys of a keyboard as a visit hears them, and the codes of a barcode reader, which types like a keyboard only much faster than a person. No clock and no keyboard here: they are handed in.
import { CODE_GAP_MS, isAsked, MAX_BARCODE } from '@artlux/ix-contracts';
import type { KeyFacts, KeysAsked, KeyState, Ms } from '@artlux/ix-contracts';

/** What has come of a code. `long`: more letters than a code has, so whatever ends it, it is none. */
export interface ReaderState { text: string; at: Ms; long?: true }
export const startReader = (): ReaderState => ({ text: '', at: 0 });
/** `key`: as the browser names it (`KeyboardEvent.key`): the character, or a name such as `Enter` or `Shift`. `t`: when it went down. */
export function readKey(was: ReaderState, key: string, t: Ms): { reader: ReaderState; code?: string } {
  const goesOn = was.text !== '' && t - was.at < CODE_GAP_MS;
  if (key === 'Enter') return { reader: startReader(), ...(goesOn && !was.long && { code: was.text }) };
  // A reader holds Shift for a capital letter: that and every other named key is no letter, and ends nothing.
  if ([...key].length !== 1) return { reader: was };
  if (!goesOn) return { reader: { text: key, at: t } };
  return { reader: was.long || was.text.length >= MAX_BARCODE ? { text: was.text, at: t, long: true } : { text: was.text + key, at: t } };
}

/** A key as the PC says it. `key`, `code`: as the browser names them. `altGraph`: AltGr is held, where that is known. */
export interface KeyPress { key: string; code: string; down: boolean; repeat?: boolean; control?: boolean; alt?: boolean; meta?: boolean; altGraph?: boolean; t: Ms }
/** Escape, and the keys Ctrl, Alt and Windows themselves, are never of a piece. */
const APPS_OWN = /^(Escape|(Control|Alt|Meta|OS)(Left|Right))$/;
export const ELSEWHERE = 'Another program has the keyboard';
export type KeyHearing = ReturnType<typeof createKeyHearing>;
/**
 * What one visit hears. It keeps only what a node of its project asks for (`asked`, the same object while the project is the same): what is down, and what
 * happened since `facts` was asked last. Nothing else is remembered of a key.
 */
export function createKeyHearing(asked: () => KeysAsked) {
  /** By place: with the character it gave when it went down, as it may come up with another one. */
  const held = new Map<string, KeyState>();
  let changes: KeyState[] = [], codes: string[] = [], reader = startReader(), altGr = false, away = false, changed = true, told: KeyFacts | undefined, of: KeysAsked | null = null;
  const forget = () => { held.clear(); changes = []; codes = []; reader = startReader(); altGr = false; };
  return {
    press(p: KeyPress): void {
      // Windows gives AltGr as Ctrl and Alt: while it is held, those two are no command.
      if (p.key === 'AltGraph') { altGr = p.down; return; }
      const id = p.code || p.key;
      // Whose going down was passed on comes up too, whatever is held beside it by now.
      if (!p.down) { const k = held.get(id); if (k) { held.delete(id); changes.push({ ...k, down: false, value: 0 }); changed = true; } return; }
      if (p.repeat || APPS_OWN.test(p.code) || p.meta || (p.control || p.alt) && !(altGr || p.altGraph)) return;
      const a = asked();
      if (a.reader) { const r = readKey(reader, p.key, p.t); reader = r.reader; if (r.code !== undefined) { codes.push(r.code); changed = true; } }
      const s: KeyState = { code: id, ...([...p.key].length === 1 && { char: p.key }), down: true, value: 1 };
      if (!held.has(id) && isAsked(a, 'Keyboard', s)) { held.set(id, s); changes.push(s); changed = true; }
    },
    /** The window has lost the keyboard, or has it again. What was held goes up without a change: no hand let it go. */
    away(on: boolean): void { if (on !== away) { away = on; forget(); changed = true; } },
    /** For one image. Undefined: the project asks for no key. The same object as long as nothing happens; what happened is told once. */
    facts(): KeyFacts | undefined {
      const a = asked();
      if (!a.reader && !a.keys.Keyboard.length && !held.size) { forget(); of = a; return told = undefined; }
      if (changed || of !== a) {
        const gone = { there: false, wrong: ELSEWHERE, quiet: true } as const;
        told = away ? { Keyboard: gone, Reader: gone } : { Keyboard: { there: true, now: [...held.values()], ...(changes.length && { changes }) }, Reader: { there: true, ...(codes.length && { codes }) } };
        // Once more after something has happened: the next one says it no longer.
        changed = changes.length > 0 || codes.length > 0; of = a; changes = []; codes = [];
      }
      return told;
    },
  };
}
