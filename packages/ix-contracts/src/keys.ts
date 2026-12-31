// KeyIn: buttons, barcode readers, gamepads and MIDI (plans/artlux-interactive/key-in.md). Pins and texts, and what the app tells the graph of each image.
// The graph never touches the hardware: it is told what was pressed (`KeyFacts`), so a visit can be played again, and keys can be pressed without a keyboard.
import type { Project } from './document.ts';
import type { LibraryPins } from './library.ts';
import type { Pins, PinSpec } from './nodes.ts';
import type { Value } from './values.ts';

export const KEY_IN = 'artlux/key-in@1';
export const KEY_SOURCES = ['Keyboard', 'Reader', 'Gamepad', 'MIDI'] as const;
export type KeySource = (typeof KEY_SOURCES)[number];
/** What the setting *Source* offers: the app hears nothing else yet. */
const OFFERED: readonly KeySource[] = ['Keyboard', 'Reader'];
/** A code of a reader: so many letters at most, and less than so many ms from one to the next, Enter too. A stick must move by more than this to be somebody. */
export const MAX_BARCODE = 200, CODE_GAP_MS = 50, STICK_MOVED = 0.15;

/**
 * One key, button, stick, knob or note. `code`: its place or name, as `KeyA`, `Button 1`, `Stick 1 X`, `Note 60`. `char`: of a keyboard, the character it gives,
 * as it was when it went down: a node may ask for either. `value`: 0 to 1, a stick -1 to 1; how hard a note was struck. A key is 0 or 1.
 */
export interface KeyState { code: string; char?: string; down: boolean; value: number }
/** One source in one image. */
export interface KeyFact {
  /** False: it hears nothing now, and all of it is up. No release that no hand made may come while it is true: that one would count as somebody. */
  there: boolean;
  /** In words: why nothing can come. `quiet`: nothing to repair, as when another program has the keyboard. */
  wrong?: string;
  quiet?: true;
  /** All that is down, and each stick or knob that is not at rest. */
  now?: readonly KeyState[];
  /** What changed since the last image, oldest first: so a tap between two images is not lost. */
  changes?: readonly KeyState[];
  /** Of the Reader: the codes read since the last image, oldest first. */
  codes?: readonly string[];
}
/** By source, in every image. A source that is missing is as one that is not there. */
export type KeyFacts = Readonly<Partial<Record<KeySource, KeyFact>>>;

/** The setting Key against a key. One single character means that character, a small or a capital one; anything longer is a place or a name. */
export function keyMatches(key: string, is: { code: string; char?: string }): boolean {
  // A single space is a character: it must not be cut off.
  const k = key.length > 1 ? key.trim() : key, one = [...k].length === 1;
  return k !== '' && (one ? is.char : is.code)?.toLowerCase() === k.toLowerCase();
}

export interface KeysAsked { keys: Record<Exclude<KeySource, 'Reader'>, string[]>; /** Somebody wants codes. */ reader: boolean }
/** Is there a node that hears, on the page, in a block or in a puck UI? Then *Try keys* is offered. */
export const hasKeyIn = (p: Project): boolean => [p.root, ...Object.values(p.blocks).map(b => b.graph), ...Object.values(p.pucks).map(q => q.graph)].some(g => Object.values(g.nodes).some(n => n.use === KEY_IN));
/** What the nodes of a project name, on the page, in blocks and in puck UIs: the app passes on nothing else. */
export function keysAsked(p: Project): KeysAsked {
  const of = { Keyboard: new Set<string>(), Gamepad: new Set<string>(), MIDI: new Set<string>() };
  let reader = false;
  for (const g of [p.root, ...Object.values(p.blocks).map(b => b.graph), ...Object.values(p.pucks).map(q => q.graph)]) for (const n of Object.values(g.nodes)) {
    if (n.use !== KEY_IN) continue;
    const source = KEY_SOURCES.find(s => s === n.set?.Source) ?? 'Keyboard', key = String(n.set?.Key ?? '');
    if (source === 'Reader') reader = true; else if (key) of[source].add(key);
  }
  return { keys: { Keyboard: [...of.Keyboard].sort(), Gamepad: [...of.Gamepad].sort(), MIDI: [...of.MIDI].sort() }, reader };
}
/** Is this key one of them? Ask when it goes down; whose going down was passed on must be passed on when it comes up too, whatever character it gives then. */
export const isAsked = (a: KeysAsked, source: Exclude<KeySource, 'Reader'>, is: { code: string; char?: string }): boolean => a.keys[source].some(k => keyMatches(k, is));

const flag = (v: unknown) => v === undefined || v === true, text = (v: unknown) => v === undefined || typeof v === 'string';
const states = (v: unknown) => v === undefined || Array.isArray(v) && v.every(s => typeof s === 'object' && s !== null && typeof s.code === 'string' && text(s.char) && typeof s.down === 'boolean' && Number.isFinite(s.value));
/** What a kept visit says of the keys: a file may be damaged, or made by hand. */
export const isKeys = (v: unknown): v is KeyFacts => typeof v === 'object' && v !== null && !Array.isArray(v) && Object.entries(v).every(([source, f]) => (KEY_SOURCES as readonly string[]).includes(source) && typeof f === 'object' && f !== null &&
  typeof f.there === 'boolean' && text(f.wrong) && flag(f.quiet) && states(f.now) && states(f.changes) && (f.codes === undefined || Array.isArray(f.codes) && f.codes.every((c: unknown) => typeof c === 'string')));

/** Where each control stood when it counted last, by `source/code`. */
export type KeyMarks = Readonly<Record<string, { value: number; down: boolean }>>;
/** Is somebody there? A press, a move of more than a tremble, or a code that was read. A source that is gone says nothing: its releases are nobody's. For *Idle* and for a show. */
export function keysUsed(keys: KeyFacts | undefined, was: KeyMarks = {}): { used: boolean; marks: KeyMarks } {
  const marks: Record<string, { value: number; down: boolean }> = { ...was };
  let used = false;
  for (const source of KEY_SOURCES) {
    const fact = keys?.[source];
    if (!fact?.there) { for (const id of Object.keys(marks)) if (id.startsWith(`${source}/`)) delete marks[id]; continue; }
    if (fact.codes?.length) used = true;
    for (const s of fact.changes ?? []) {
      const id = `${source}/${s.code}`, m = marks[id] ?? { value: 0, down: false }, value = Number.isFinite(s.value) ? s.value : 0;
      const counts = s.down && !m.down || Math.abs(value - m.value) > STICK_MOVED;
      if (counts) used = true;
      // Held against the value that counted last: a slow movement is one too.
      marks[id] = { value: counts ? value : m.value, down: s.down };
    }
  }
  return { used, marks };
}

const seldom = { optional: true } as const;
const enabled: PinSpec = { name: 'Enabled', kind: 'switch', value: true, about: 'Off: it hears nothing, and nothing is down.', ...seldom };
const source: PinSpec = { name: 'Source', kind: 'choice', value: 'Keyboard', choices: [...OFFERED], about: 'Where it comes from. Many button boxes and barcode readers are a keyboard to the PC: Reader takes the codes of such a reader.' };
export const KEY_IN_PINS: Record<string, LibraryPins> = {
  [KEY_IN]: {
    name: 'KeyIn', category: 'IO', tags: 'key, keyboard, button, press, box, big button, arcade, barcode, scanner, reader, code, card, input, device'.split(', '),
    about: 'Hears one key of a keyboard or of a button box, or the codes of a barcode reader.',
    in: [enabled],
    out: [
      { name: 'Down', kind: 'switch', value: false, about: 'On while it is held.' },
      { name: 'Pressed', kind: 'event', about: 'Fires when it goes down. Once, however long it is held.' },
      { name: 'Released', kind: 'event', about: 'Fires when it comes up.' },
      { name: 'Value', kind: 'number', value: 0, about: '1 while it is held, else 0.' },
    ],
    set: [source, { name: 'Key', kind: 'text', value: '', about: 'Press it to choose it, or write its name, such as KeyA. A single character means itself.' }],
  },
};
const reader = (d: LibraryPins): Pins => ({ ...d, out: [
  { name: 'Text', kind: 'text', value: '', about: 'The last code that was read. It stays until the next one.' },
  { name: 'Read', kind: 'event', about: 'Fires for each code, also when it is the same one, and carries it.' },
], set: [source] });
export const KEY_IN_BY_SETTINGS: Record<string, (set: Record<string, Value>) => Pins> = { [KEY_IN]: set => (set.Source === 'Reader' ? reader(KEY_IN_PINS[KEY_IN]!) : KEY_IN_PINS[KEY_IN]!) };
