// Live values as short texts. Read from a frame when it is painted, never through React. Pure.
import { libraryPins, stateOn, wiresInto } from '@artlux/ix-contracts';
import { valuesAt } from '@artlux/ix-graph';
import { pinsOfNode } from '@artlux/ix-project';
import type { Id, Picture, PinSpec, Project, RoomFrame, Value, Visit } from '@artlux/ix-contracts';
import { channelValue, graphAt, own, pinKey, sources } from './model.ts';

/** One image of a running piece, as `ix-play` gives it. The canvas only reads it. */
export interface LiveFrame {
  /** `PlayOut.room`: what each screen and each strip shows. Only the page Outputs needs it. */
  room?: Pick<RoomFrame, 'screens' | 'pieces' | 'strips' | 'sampled'>;
  visit: Visit;
  values: Record<string, Record<string, Value>>;
  /** `PlayOut.fired`: the events of this image, for the flash of a wire and *2 s ago*. */
  fired?: { run: number; node: Id; pin: string }[];
  /** Only while they are asked for (`Live.wanted`): what each node took. Null: not measured long enough yet. */
  times?: ReadonlyMap<string, { ms: number; runs: number }> | null;
  /** And what the graphics card takes for one drawing of each node that draws, by `<run>/<node>`; null: not drawn again. `card` false: it cannot say. */
  gpu?: { card: boolean; nodes: ReadonlyMap<string, number | null> } | null;
  /** And the code of each layer of the 3D scene on the table: its time in the page of the table. */
  scripts?: ReadonlyMap<string, number> | null;
  /** Lines of the log of this image: an arrow that was taken lights up. */
  log?: { kind: string; machine?: string; arrow?: Id }[];
}

const base = (file: string) => file.slice(file.lastIndexOf('/') + 1);
export function pictureText(p: Picture): string {
  switch (p.kind) {
    case 'film': case 'image': return base(p.file);
    case 'fill': return colourText(p.colour);
    case 'placed': return pictureText(p.picture);
    case 'scene': return p.width && p.height ? `${p.width} × ${p.height}` : '3D scene';
    case 'page': return `page ${p.page}`;
    case 'live': return p.source ? `${p.source} live` : '–';
    case 'stack': { const top = p.layers.filter(l => l.opacity > 0).at(-1); return top ? pictureText(top.picture) : '–'; }
    case 'mix': { const shown = p.amount < 0.5 ? p.a ?? p.b : p.b ?? p.a; return shown ? pictureText(shown) : '–'; }
  }
}
export const colourText = (c: { r: number; g: number; b: number }) => `#${[c.r, c.g, c.b].map(v => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0')).join('')}`;
export const numberText = (v: number) => (Number.isInteger(v) ? String(v) : Math.abs(v) >= 100 ? v.toFixed(1) : v.toFixed(2));
export function textOf(v: Value | undefined): string {
  if (v === null || v === undefined || v === '') return '–';
  if (typeof v === 'number') return numberText(v);
  if (typeof v === 'boolean') return v ? 'on' : 'off';
  if (typeof v === 'string') return v.includes('/') ? base(v) : v;
  if (Array.isArray(v)) return v.length === 1 ? textOf(v[0]) : v.length ? `${v.length} items` : '–';
  if ('kind' in v) return v.kind === 'ref' ? v.of : v.kind === 'transform' ? `${numberText(v.m[12]!)}, ${numberText(v.m[14]!)}` : pictureText(v);
  if ('r' in v) return colourText(v);
  return `${numberText(v.x)}, ${numberText(v.y)}`;
}

/** Of a run of the visit, or of one in a frame. */
const at = (f: LiveFrame | null, key: string) => (f ? valuesAt(f.values, key) : undefined);
/** What arrives on an input now. A frame gives only outputs, so the wire, the channel or the constant is followed here. */
export function inputNow(p: Project, f: LiveFrame | null, path: string, run: number | undefined, node: Id, pin: PinSpec): Value | undefined {
  const g = graphAt(p, path), n = own(g?.nodes, node);
  if (!g || !n) return undefined;
  const all = sources(g).get(pinKey(node, pin.name)), from = all?.at(-1);
  // Several wires into one input arrive as one list.
  if (pin.many && all && all.length > 1) return run === undefined ? undefined : wiresInto(g, [node, pin.name], id => pinsOfNode(p, path, id, libraryPins)?.out.map(o => o.name) ?? []).flatMap(([id, out]) => { const v = own(at(f, `${run}/${id}`), out); return v === null || v === undefined ? [] : v as Value[]; }) as Value;
  if (from) return run === undefined ? undefined : own(at(f, `${run}/${from[0]}`), from[1]);
  const set = own(n.in, pin.name);
  if (set && 'channel' in set) { const r = run === undefined ? undefined : f?.visit.runs[run]; return channelValue(p, f?.visit, set.channel, set.puck ?? r?.puck); }
  // Before anything plays no state is active: what the state brings is shown then, or a button could not be placed.
  if (set && 'states' in set) return f ? set.states.some(s => stateOn(f.visit, s, run)) : pin.value;
  return set ? set.value : pin.value;
}
export const outputNow = (f: LiveFrame | null, run: number | undefined, node: Id, pin: string): Value | undefined => (run === undefined ? undefined : own(at(f, `${run}/${node}`), pin));

/** Seconds are easier than milliseconds, for a length of 10,000. */
export interface Scale { by: number; unit: string; /** The least that one pixel under the hand gives: a hundredth of a millimetre is nothing. */ least?: number }
export const scaleOf = (unit: string | undefined): Scale => (unit === 'ms' ? { by: 1000, unit: 's' } : unit === 'mm' || unit === 'degrees' || unit === '°' ? { by: 1, unit: unit === 'mm' ? unit : '°', least: 1 } : { by: 1, unit: unit === 'per second' ? '/s' : unit ?? '' });
/** What was written, as a number of the field: null when it is none. `whole`: there "1,920" and "1.920" are 1920; elsewhere a comma is the decimal one, as in "0,5". Spaces and the unit may be there. */
export function parseNumber(text: string, whole: boolean, unit?: string): number | null {
  const { by, unit: shown } = scaleOf(unit), m = /^([-+]?[\d.,'’]+(?:e[-+]?\d+)?)([^\d.,]*)$/i.exec(text.replace(/\s/g, '')), said = m?.[2]!.toLowerCase();
  if (!m || !['', shown, unit?.toLowerCase(), ...(whole ? ['px'] : [])].includes(said)) return null;
  let t = m[1]!.replace(/['’]/g, '');
  const last = Math.max(t.lastIndexOf('.'), t.lastIndexOf(',')), marks = t.replace(/[^.,]/g, '');
  if (marks.length > 1) {
    // Two marks: the last one is the decimal one, unless they are all the same, as in 1,234,567.
    const alike = new Set(marks).size === 1;
    if (alike ? !/^[-+]?\d{1,3}([.,]\d{3})+$/.test(t) : new Set(marks.slice(0, -1)).size > 1) return null;
    t = alike ? t.replace(/[.,]/g, '') : `${t.slice(0, last).replace(/[.,]/g, '')}.${t.slice(last + 1)}`;
  } else t = whole && /^[-+]?[1-9]\d{0,2}[.,]\d{3}$/.test(t) ? t.replace(/[.,]/, '') : t.replace(',', '.');
  const v = Number(t);
  return t === '' || !Number.isFinite(v) ? null : said !== '' && said === unit?.toLowerCase() && said !== shown ? v : v * by;
}
/** How a number moves under the hand: its whole range in 200 px, or a hundredth of itself for each pixel. */
export function dragged(start: number, px: number, min: number | undefined, max: number | undefined, fine: boolean, least = 0.01): number {
  const step = min !== undefined && max !== undefined && max > min ? (max - min) / 200 : Math.max(Math.abs(start) / 100, least), by = step * (fine ? 0.1 : 1);
  const digits = Math.max(0, Math.min(4, 1 - Math.floor(Math.log10(by)))), v = start + px * by;
  return +Math.min(max ?? Infinity, Math.max(min ?? -Infinity, v)).toFixed(digits);
}
