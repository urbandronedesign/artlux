// Phone: visitors take part with their own phone (plans/artlux-interactive/phone.md). Pins and texts, what the app tells the graph of each image, and what may be kept of it.
// The graph never touches the network: it is told who is here and what they did (`PhoneFacts`), and a picture says which page they see (`PhoneShown`).
import type { LibraryPins } from './library.ts';
import type { Pins, PinSpec } from './nodes.ts';
import type { Value } from './values.ts';

export const PHONE = 'artlux/phone@1';
export const PHONE_PAGES = ['Buttons', 'Slider', 'Choices', 'Pad'] as const;
export type PhonePage = (typeof PHONE_PAGES)[number];
/** So many at once, and so many words on a page. A visit may see far more phones than are here at once: of so many the votes are kept. */
export const MAX_PHONES = 100, MAX_PHONE_WORDS = 6, MAX_VOTERS = 10_000, MAX_TITLE = 100, MAX_PHONE_WORD = 60, MAX_ADDRESS = 200;
/** A slider or a finger on the field must go farther than this (of its whole way) to be somebody. */
export const PHONE_MOVED = 0.02;

/**
 * One phone that is here. `id`: its number, never given to another phone in the same visit. `key`, `round`: the page that the rest is of; without them it is on none yet.
 * `held`: the button that is down, from 0. `slider`, `pad.x`, `pad.y` (y down): 0 to 1; they and `choice` stay while the phone is silent, what it holds does not.
 */
export interface PhoneState { id: number; key?: string; round?: number; held?: number; choice?: number; slider?: number; pad?: { x: number; y: number; down: boolean } }
/** A button or a choice that was tapped, on the page that `key` and `round` name. */
export interface PhonePress { id: number; which: number; key: string; round: number }
export interface PhoneFacts {
  /** Phones can come in. False: nobody is here. */ running: boolean;
  /** What the code on the wall must hold. It has the key that lets phones in: NEVER kept (`keptPhones`, ix-play `savePlay`). '' while there is none. */ address: string;
  /** In words: why no phone can come. `quiet`: nothing to repair. */ wrong?: string;
  quiet?: true;
  here: readonly PhoneState[];
  /** Since the last image, oldest first: so a tap between two images is not lost. */ presses?: readonly PhonePress[];
}
/** The page that all phones show, from the first *Phone* that is on. `key`: which node, `<run>/<node>`. `round`: goes up with *Reset*, so the phones learn that their choice is gone. */
export interface PhoneShown { key: string; round: number; page: PhonePage; title: string; words: string[] }

const whole = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 0, num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v), rec = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
/** A place from 0 to 1. A stranger may send anything. */
export const share = (v: unknown): number | undefined => (num(v) ? Math.min(1, Math.max(0, v)) : undefined);
export const isPhoneId = (v: unknown): v is number => whole(v) && v > 0;
/** `<run>/<node>`, and nothing else: an address must not come in by this way. */
const PAGE_KEY = /^\d{1,16}\/[\w-]{1,80}$/;

/** The parts of an address that let a phone in: all of it, and what stands behind its last `/`, `#`, `?` or `=`. */
export function phoneSecrets(address: string): string[] {
  if (!address) return [];
  const key = address.replace(/\/+$/, '').split(/[/#?=&]/).at(-1)!;
  return key.length >= 6 && key !== address ? [address, key] : [address];
}
/** The same value with every word that holds one of these made empty; the same object where nothing does. */
export function withoutSecrets<T>(v: T, secrets: readonly string[]): T {
  if (!secrets.length) return v;
  const clean = (x: unknown): unknown => {
    if (typeof x === 'string') return secrets.some(s => x.includes(s)) ? '' : x;
    if (typeof x !== 'object' || x === null) return x;
    let changed = false;
    const all = Object.entries(x).map(([k, y]): [string, unknown] => { const z = clean(y); if (z !== y) changed = true; return [k, z]; });
    return !changed ? x : Array.isArray(x) ? all.map(e => e[1]) : Object.fromEntries(all);
  };
  return clean(v) as T;
}

const state = (p: unknown): PhoneState[] => {
  if (!rec(p) || !isPhoneId(p.id)) return [];
  const slider = share(p.slider), pad = rec(p.pad) ? { x: share(p.pad.x), y: share(p.pad.y), down: p.pad.down === true } : null;
  return [{ id: p.id, ...(typeof p.key === 'string' && PAGE_KEY.test(p.key) && whole(p.round) && { key: p.key, round: p.round }), ...(whole(p.held) && { held: p.held }), ...(whole(p.choice) && { choice: p.choice }), ...(slider !== undefined && { slider }), ...(pad?.x !== undefined && pad.y !== undefined && { pad: { x: pad.x, y: pad.y, down: pad.down } }) }];
};
const press = (p: unknown): PhonePress[] => (rec(p) && isPhoneId(p.id) && whole(p.which) && typeof p.key === 'string' && PAGE_KEY.test(p.key) && whole(p.round) ? [{ id: p.id, which: p.which, key: p.key, round: p.round }] : []);
/** What a visit that is recorded keeps of the facts: the numbers and what was pressed. No address, and no field that is not named here. */
export function keptPhones(f: PhoneFacts): PhoneFacts {
  const secrets = phoneSecrets(f.address);
  return { running: f.running === true, address: '', ...(typeof f.wrong === 'string' && { wrong: withoutSecrets(f.wrong, secrets) }), ...(f.quiet === true && { quiet: true as const }), here: f.here.slice(0, MAX_PHONES).flatMap(state), ...(f.presses?.length && { presses: f.presses.flatMap(press) }) };
}
/** What a kept visit says of the phones: a file may be damaged, or made by hand. One with an address in it is refused too. */
export const isPhones = (v: unknown): v is PhoneFacts => {
  if (!rec(v) || typeof v.running !== 'boolean' || v.address !== '' || !(v.wrong === undefined || typeof v.wrong === 'string') || !(v.quiet === undefined || v.quiet === true)) return false;
  if (!Array.isArray(v.here) || v.here.length > MAX_PHONES || !(v.presses === undefined || Array.isArray(v.presses))) return false;
  // Kept as `keptPhones` writes it: what would be left out or changed there was not written by it.
  const same = (a: unknown, b: unknown): boolean => (rec(a) ? rec(b) && Object.keys(a).length === Object.keys(b).length && Object.keys(a).every(k => same(a[k], b[k])) : a === b);
  return [[v.here, state], [v.presses ?? [], press]].every(([list, one]) => (list as unknown[]).every(x => { const [y] = (one as (p: unknown) => unknown[])(x); return y !== undefined && same(y, x); }));
};

/** Where each phone stood when it counted last, by its number. */
export type PhoneMarks = Readonly<Record<string, { choice?: number; slider?: number; x?: number; y?: number; down?: true }>>;
/** Is somebody there? A press, a changed choice, a finger that comes down, a slider or a point that moved. A phone that is only here, or holds, is nobody. For *Idle* and for a show. */
export function phonesUsed(phones: PhoneFacts | undefined, was: PhoneMarks = {}): { used: boolean; marks: PhoneMarks } {
  if (!phones?.running) return { used: false, marks: was };
  const marks: Record<string, { choice?: number; slider?: number; x?: number; y?: number; down?: true }> = { ...was };
  let used = !!phones.presses?.some(p => isPhoneId(p?.id) && whole(p.which)), known = Object.keys(marks).length;
  const far = (a: number | undefined, b: number | undefined) => a !== undefined && (b === undefined || Math.abs(a - b) > PHONE_MOVED);
  for (const p of phones.here.slice(0, MAX_PHONES)) {
    if (!isPhoneId(p?.id) || !Object.hasOwn(marks, p.id) && known >= MAX_VOTERS) continue;
    const m = marks[p.id] ?? {}, slider = share(p.slider), x = share(p.pad?.x), y = share(p.pad?.y), down = p.pad?.down === true;
    const chose = whole(p.choice) && p.choice !== m.choice, slid = far(slider, m.slider), moved = x !== undefined && y !== undefined && (far(x, m.x) || far(y, m.y)), came = down && !m.down;
    if (chose || slid || moved || came) used = true;
    else if (down === !!m.down) continue;
    if (!Object.hasOwn(marks, p.id)) known++;
    // Held against the value that counted last: a slow movement is one too.
    marks[p.id] = { ...m, ...(chose && { choice: p.choice! }), ...(slid && { slider: slider! }), ...(moved && { x: x!, y: y! }) };
    if (down) marks[p.id]!.down = true; else delete marks[p.id]!.down;
  }
  return { used, marks };
}

const seldom = { optional: true } as const, list = (name: string, kind: PinSpec['kind'], about: string, more: Partial<PinSpec> = {}): PinSpec => ({ name, kind, value: [], many: true, about, ...more });
export const PHONE_PINS: Record<string, LibraryPins> = {
  [PHONE]: {
    name: 'Phone', category: 'IO', tags: 'phone, smartphone, mobile, visitor, audience, vote, poll, buttons, slider, choice, quiz, pad, remote, qr, code, wifi, input, device'.split(', '),
    about: 'Visitors take part with their own phone: buttons, a slider, a vote, or a field where a finger moves one point each.',
    in: [
      { name: 'Title', kind: 'text', value: '', about: 'One line at the top of the page.' },
      { name: 'Words', kind: 'text', value: ['Yes', 'No'], many: true, about: 'The buttons or the choices, six at most. For Slider the words at its two ends.' },
      { name: 'Enabled', kind: 'switch', value: true, about: 'Off: the phones show "Look at the wall", and it hears nothing.', ...seldom },
      { name: 'Reset', kind: 'event', about: 'All votes are gone.' },
    ],
    out: [
      { name: 'Address', kind: 'text', value: '', about: 'What the code on the wall must hold. It goes into QRCode.' },
      { name: 'Count', kind: 'number', value: 0, about: 'How many phones are here.' },
      list('Ids', 'number', 'A small number for each phone, the lowest first. All lists here are in this order.'),
      list('Value', 'number', 'For each phone: the button that is down or the choice, from 0, and -1 for none. The slider from 0 to 1. Pad: 1 while its finger is down.'),
      list('Points', 'point', 'Where each phone has its point, in units of the picture: 0, 0 is the middle, 1000 high, y down.'),
      { name: 'Pressed', kind: 'event', about: 'Fires for each tap on a button or a choice, and carries its number.' },
      { name: 'Who', kind: 'number', value: 0, about: 'Which phone tapped last. 0: none yet.' },
      { name: 'Which', kind: 'number', value: -1, about: 'The button or choice of that tap, from 0. -1: none yet.' },
      list('Votes', 'number', 'For each word: how many phones have chosen it, or hold it down.'),
      { name: 'Running', kind: 'switch', value: false, about: 'On when phones can come in.' },
    ],
    set: [
      { name: 'Page', kind: 'choice', value: 'Buttons', choices: [...PHONE_PAGES], about: 'What the phones show. Pad: a field where a finger moves its own point.' },
      { name: 'Width', kind: 'number', value: 1000, min: 1, max: 10_000, about: 'How wide the field is in the picture, in its units. It is 1000 high.', ...seldom },
    ],
  },
};
/** Only a *Pad* has points, and a field to make wider. */
const flat = (d: LibraryPins): Pins => ({ ...d, out: d.out.filter(p => p.name !== 'Points'), set: d.set!.filter(p => p.name !== 'Width') });
export const PHONE_BY_SETTINGS: Record<string, (set: Record<string, Value>) => Pins> = { [PHONE]: set => (set.Page === 'Pad' ? PHONE_PINS[PHONE]! : flat(PHONE_PINS[PHONE]!)) };
