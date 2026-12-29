// What a node is, in words one can read: for the part *Read* of its help (ix-canvas) and for docs/INTERACTIVE-NODES.md (scripts/gen-interactive-docs.cjs).
// Both come from here, so the page and the app can never say two things. Nothing is written by hand that the pins know.
import { freshSet, LIBRARY, libraryPins, PINS_BY_SETTINGS } from './library.ts';
import type { PinSpec } from './nodes.ts';
import type { Colour, PinKind, Point, Value } from './values.ts';

/** Each kind in a few plain words. A new kind without words does not compile. */
export const KIND_SAYS: Record<PinKind, string> = {
  number: 'A number, as 0.5', switch: 'On or off', text: 'Words', choice: 'One word of a short list', colour: 'Red, green and blue',
  point: 'A place: X and Y together', list: 'Many values, one after the other', content: 'The name of a file of the project: a film, an image, a 3D scene',
  picture: 'What a screen can show: a film, an image, a drawing', transform: 'Where a thing is, how it is turned, and how large it is', event: 'A moment: something happens now. Some also say where or what',
  entity: 'A thing or a light in a 3D scene', points: 'Places on a surface, each with its direction', material: 'What the surface of a 3D thing looks like', camera: 'From where one looks at a 3D scene',
  effects: 'What is done to the finished 3D picture', layer: 'A shape or words on a 2D sheet', paint: 'How a 2D shape is filled, or its line drawn', land: 'A land without an edge, with its rain, snow and trees', sdf: 'Shapes made of formulas, which melt, cut and bend',
};

export interface PinSheet {
  name: string;
  /** "number, or a list" */ takes: string;
  /** What it is while nothing arrives; for an output nothing. */ start: string;
  /** "0 to 1", "0 or more", or the words to choose from. */ limits: string;
  about: string;
  /** Not on the node: in Details, under *More*. */ seldom: boolean;
}
export interface NodeSheet { name: string; category: string; about: string; place: 'root' | 'puck' | undefined; in: PinSheet[]; set: PinSheet[]; out: PinSheet[]; /** Its pins are others when its settings are. */ changes: boolean }

const UNITS: Record<string, string> = { degrees: '°', turns: ' turns', 'per second': ' per second', 'per minute': ' per minute', away: ' away' };
const round = (n: number) => String(Math.round(n * 1000) / 1000);
/** As the fields of the app show it: a length is kept in ms and read in seconds. */
const amount = (n: number, unit?: string): string => (unit === 'ms' ? `${round(n / 1000)} s` : unit === undefined ? round(n) : `${round(n)}${UNITS[unit] ?? ` ${unit}`}`);
export const hexOf = (c: Colour): string => `#${[c.r, c.g, c.b].map(x => Math.round(Math.min(1, Math.max(0, x)) * 255).toString(16).padStart(2, '0')).join('')}`;
const NAMED: Record<string, string> = { '#000000': 'black', '#ffffff': 'white' };

function startOf(p: PinSpec, fresh?: Value): string {
  const v = fresh ?? p.value;
  if (p.kind === 'event') return '';
  if (Array.isArray(v)) return v.length ? `${v.length} ${p.kind === 'list' && typeof v[0] === 'object' ? 'points' : 'values'}` : 'nothing';
  if (v === undefined || v === null) return 'nothing';
  switch (p.kind) {
    case 'number': return amount(v as number, p.unit);
    case 'switch': return v ? 'on' : 'off';
    case 'colour': { const h = hexOf(v as Colour); return NAMED[h] ?? h; }
    case 'point': { const q = v as Point; return `${round(q.x)}, ${round(q.y)}${p.unit ? ` ${p.unit}` : ''}`; }
    default: return v === '' ? 'empty' : String(v).split('\n').join(', ');
  }
}
function limitsOf(p: PinSpec): string {
  if (p.choices) return p.choices.join(', ');
  if (p.kind !== 'number') return '';
  const { min, max } = p;
  return min !== undefined && max !== undefined ? `${amount(min)} to ${amount(max, p.unit)}` : min !== undefined ? `${amount(min, p.unit)} or more` : max !== undefined ? `${amount(max, p.unit)} or less` : '';
}
/** An output has no start that would show it. */
const IN: Record<string, string> = { ms: 'seconds', s: 'seconds', h: 'hours', px: 'pixels' };
function takesOf(p: PinSpec): string {
  const kinds = [p.kind, ...(p.also ?? []).filter(k => k !== 'list')], list = p.kind !== 'list' && (p.many || p.also?.includes('list'));
  return `${kinds.length > 1 ? `${kinds.slice(0, -1).join(', ')} or ${kinds.at(-1)}` : kinds[0]}${list ? ', or a list' : ''}${p.many ? '; several wires' : ''}`;
}
/** `start` and `finished` are written as the others, as on the node. */
const named = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export const pinSheet = (p: PinSpec, fresh?: Value): PinSheet => ({ name: named(p.name), takes: takesOf(p), start: startOf(p, fresh), limits: limitsOf(p), about: p.about ?? '', seldom: p.optional === true });

/** Settings that nobody writes in a field: they have a page of their own, or the app keeps them. */
const ELSEWHERE = new Set(['Code', 'Pins', 'Tracks', 'In']);
/** A node of the library as a new one is. Null: the library does not have it. */
export function nodeSheet(use: string): NodeSheet | null {
  if (!Object.hasOwn(LIBRARY, use)) return null;
  const l = LIBRARY[use]!, pins = libraryPins(use, {})!, fresh = freshSet(use) ?? {};
  return { name: l.name, category: l.category, about: l.about, place: l.place, in: pins.in.map(p => pinSheet(p)), out: pins.out.map(p => { const s = pinSheet(p); return { ...s, takes: `${s.takes.replace('; several wires', '')}${p.unit === undefined ? '' : `, in ${IN[p.unit] ?? p.unit}`}`, start: '' }; }),
    set: (pins.set ?? []).filter(p => !ELSEWHERE.has(p.name)).map(p => pinSheet(p, fresh[p.name])), changes: Object.hasOwn(PINS_BY_SETTINGS, use) };
}
