// The keys of a keyboard as a visit hears them, and the codes of a barcode reader, which types like a keyboard only much faster than a person. No clock and no keyboard here: they are handed in.
import { CODE_GAP_MS, isAsked, MAX_BARCODE, padStates, readMidi, STICK_UP } from '@artlux/ix-contracts';
import type { KeyFact, KeyFacts, KeysAsked, KeyState, Ms, PadLike } from '@artlux/ix-contracts';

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
/** A gamepad is no keyboard, but it is not heard behind another program either. */
export const PAD_ELSEWHERE = 'Another program is in front';
export const NO_PAD = 'No gamepad yet: plug one in and press a button on it';
export const NO_MIDI = 'No MIDI device is connected';
export const MIDI_REFUSED = 'The app was not let in to the MIDI devices';
/** What the MIDI devices of this PC are and say. `now`: every note that is held and every control that is not at 0. */
export interface MidiInfo { there: boolean; wrong?: string; quiet?: true; now: readonly KeyState[] }
/**
 * The MIDI devices of this PC: the last value of each note and control, so a knob keeps its place while its device is there. In memory only. Of two devices that send
 * the same one, the first one counts for as long as it is there. A device that is unplugged takes what it held with it.
 */
export function createMidiBank() {
  const at = new Map<string, { port: string; s: KeyState }>();
  let ports = new Set<string>(), state: 'asking' | 'on' | 'refused' = 'asking';
  return {
    /** The devices that are there now: at the start, and each time one comes or goes. */
    connected(ids: readonly string[]): void { state = 'on'; ports = new Set(ids); for (const [code, v] of at) if (!ports.has(v.port)) at.delete(code); },
    refused(): void { state = 'refused'; ports.clear(); at.clear(); },
    reset(): void { state = 'asking'; ports.clear(); at.clear(); },
    message(port: string, data: ArrayLike<number> | null | undefined): KeyState | undefined {
      const s = readMidi(data), had = s && at.get(s.code);
      if (!s || !ports.has(port) || had && had.port !== port) return;
      at.set(s.code, { port, s }); return s;
    },
    /** Until the question for the devices is answered, nothing is said. */
    info(): MidiInfo | undefined {
      if (state === 'asking') return;
      if (state === 'refused') return { there: false, wrong: MIDI_REFUSED, now: [] };
      return ports.size ? { there: true, now: [...at.values()].flatMap(v => (v.s.down || v.s.value ? [v.s] : [])) } : { there: false, wrong: NO_MIDI, quiet: true, now: [] };
    },
  };
}
/** Of one source, between two images. A stick that moves says one thing, not one for each step: only what it says last. */
const note = (list: KeyState[], s: KeyState) => { for (let i = list.length - 1; i >= 0; i--) if (list[i]!.code === s.code) { if (list[i]!.down === s.down) { list[i] = s; return; } break; } list.push(s); };
export type KeyHearing = ReturnType<typeof createKeyHearing>;
/**
 * What one visit hears. It keeps only what a node of its project asks for (`asked`, the same object while the project is the same): what is down, and what
 * happened since `facts` was asked last. Nothing else is remembered of a key.
 */
export function createKeyHearing(asked: () => KeysAsked) {
  /** By place: with the character it gave when it went down, as it may come up with another one. */
  const held = new Map<string, KeyState>();
  /** The pads as they were read last. `id`: which they were; undefined: not read, so what is held on the next reading was not pressed just now. */
  let pad: { id: string | undefined; at: Map<string, KeyState> } = { id: undefined, at: new Map() }, padChanges: KeyState[] = [];
  let changes: KeyState[] = [], codes: string[] = [], reader = startReader(), altGr = false, away = false, changed = true, told: KeyFacts | undefined, of: KeysAsked | null = null;
  /** MIDI is no keyboard: it goes on behind another program, so nothing of it is forgotten with the keyboard. */
  let midi: MidiInfo | undefined, midiSaid = '', midiChanges: KeyState[] = [];
  const forget = () => { held.clear(); changes = []; codes = []; reader = startReader(); altGr = false; pad = { id: undefined, at: new Map() }; padChanges = []; };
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
    /** The gamepads, once for each image. Undefined: nobody asks for one. */
    pad(pads: readonly (PadLike | null)[] | undefined): void {
      if (!pads) { if (pad.id !== undefined) { pad = { id: undefined, at: new Map() }; padChanges = []; changed = true; } return; }
      const a = asked(), { id, states } = padStates(pads), next = new Map<string, KeyState>();
      // A pad that came after nobody was there was pressed to come: that press counts. After another pad, or at the start, nobody did.
      const goesOn = pad.id === '' || pad.id === id;
      for (const { stick, ...s } of states) {
        const was = pad.at.get(s.code);
        if (stick && was?.down && Math.abs(s.value) >= STICK_UP) s.down = true;
        next.set(s.code, s);
        if (was?.down === s.down && was.value === s.value) continue;
        if (!isAsked(a, 'Gamepad', s)) continue;
        changed = true;
        if (goesOn && (was || s.down || s.value)) note(padChanges, s);
      }
      if (pad.id !== id) changed = true;
      pad = { id, at: next };
    },
    /** The MIDI devices, once for each image. Undefined: nobody asks, or it is not known yet. */
    midi(info: MidiInfo | undefined): void {
      const a = asked(), next = info && { ...info, now: info.now.filter(s => isAsked(a, 'MIDI', s)) }, say = JSON.stringify(next) ?? '';
      if (say === midiSaid) return;
      midi = next; midiSaid = say; changed = true;
    },
    /** A message as it comes, so a tap between two images is not lost. */
    midiPress(s: KeyState): void { if (isAsked(asked(), 'MIDI', s)) { note(midiChanges, s); changed = true; } },
    /** The window has lost the keyboard, or has it again. What was held goes up without a change: no hand let it go. */
    away(on: boolean): void { if (on !== away) { away = on; forget(); changed = true; } },
    /** For one image. Undefined: the project asks for no key. The same object as long as nothing happens; what happened is told once. */
    facts(): KeyFacts | undefined {
      const a = asked();
      if (!a.reader && !a.pad && !a.midi && !a.keys.Keyboard.length && !a.keys.Gamepad.length && !a.keys.MIDI.length && !held.size) { forget(); midiChanges = []; of = a; return told = undefined; }
      if (changed || of !== a) {
        const gone = { there: false, wrong: ELSEWHERE, quiet: true } as const;
        const wantsPad = a.pad || a.keys.Gamepad.length > 0;
        const gamepad: KeyFact | undefined = !wantsPad ? undefined : away ? { ...gone, wrong: PAD_ELSEWHERE } : pad.id === undefined ? undefined : pad.id === '' ? { there: false, wrong: NO_PAD, quiet: true }
          : { there: true, now: [...pad.at.values()].filter(s => (s.down || s.value !== 0) && isAsked(a, 'Gamepad', s)), ...(padChanges.length && { changes: padChanges }) };
        const fact: KeyFact | undefined = !(a.midi || a.keys.MIDI.length) || !midi ? undefined
          : midi.there ? { there: true, now: midi.now, ...(midiChanges.length && { changes: midiChanges }) } : { there: false, wrong: midi.wrong!, ...(midi.quiet && { quiet: true }) };
        told = { ...(fact && { MIDI: fact }), ...(away ? { Keyboard: gone, Reader: gone } : { Keyboard: { there: true, now: [...held.values()], ...(changes.length && { changes }) }, Reader: { there: true, ...(codes.length && { codes }) } }), ...(gamepad && { Gamepad: gamepad }) };
        // Once more after something has happened: the next one says it no longer.
        changed = changes.length > 0 || codes.length > 0 || padChanges.length > 0 || midiChanges.length > 0; of = a; changes = []; codes = []; padChanges = []; midiChanges = [];
      }
      return told;
    },
  };
}
