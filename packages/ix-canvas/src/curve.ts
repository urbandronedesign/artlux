// How an ease looks: its shape on a key, its short name, its small picture. As in ArtLux Show (components/timeline/ease.ts). The picture is sampled from the function that plays, so it cannot disagree with it. Pure.
import { EASES } from '@artlux/ix-contracts';
import { colourAt, ease, valueAt } from '@artlux/ix-graph';
export { colourAt, valueAt };

/** linear ◆, hold ■, ease ●, and ▷◁ for those that go past the next value before they rest. */
export type EaseFamily = 'linear' | 'hold' | 'ease' | 'over';
export const familyOf = (e: string | undefined): EaseFamily => (!e || e === 'linear' || !EASES.includes(e) ? 'linear' : e === 'hold' ? 'hold' : /(Back|Elastic|Bounce)$/.test(e) ? 'over' : 'ease');
export const SHAPES = ['Sine', 'Quad', 'Cubic', 'Quart', 'Quint', 'Expo', 'Circ', 'Back', 'Elastic', 'Bounce'] as const;
export const WAYS = [['easeIn', 'in'], ['easeOut', 'out'], ['easeInOut', 'in-out']] as const;
/** `easeInOutCubic`: in-out cubic. */
export function easeText(e: string | undefined): string {
  const w = [...WAYS].reverse().find(([a]) => e?.startsWith(a));
  return w ? `${w[1]} ${e!.slice(w[0].length).toLowerCase()}` : e || 'linear';
}
/** Elastic goes from about -0.4 to 1.4. */
const LOW = -0.45, HIGH = 1.45;
export function easePath(e: string, w: number, h: number, pad = 2): string {
  const n = 32, y = (v: number) => pad + (1 - (v - LOW) / (HIGH - LOW)) * (h - 2 * pad);
  return `M${Array.from({ length: n + 1 }, (_, i) => `${(pad + (i / n) * (w - 2 * pad)).toFixed(1)},${y(e === 'hold' ? (i === n ? 1 : 0) : ease(e, i / n)).toFixed(1)}`).join('L')}`;
}
/** The right half of a key, from the middle above to the middle below, in a square of `s`. */
export function halfKey(f: EaseFamily, s: number): string {
  const c = s / 2, i = s * 0.12, w = s * 0.16;
  return f === 'hold' ? `M${c},${i}L${s - i},${i}L${s - i},${s - i}L${c},${s - i}` : f === 'ease' ? `M${c},0A${c},${c} 0 0 1 ${c},${s}` : f === 'over' ? `M${c},${c - w}L${s},0L${s},${s}L${c},${c + w}` : `M${c},0L${s},${c}L${c},${s}`;
}
