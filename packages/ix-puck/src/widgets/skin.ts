// The four styles of a puck UI: which colours a widget is made of. One colour of the author gives all of them, so nothing has to be matched by hand.
import type { Colour } from '@artlux/ix-contracts';

const mix = (a: Colour, b: Colour, u: number): Colour => ({ r: a.r + (b.r - a.r) * u, g: a.g + (b.g - a.g) * u, b: a.b + (b.b - a.b) * u });
const hex = (h: string): Colour => ({ r: parseInt(h.slice(0, 2), 16) / 255, g: parseInt(h.slice(2, 4), 16) / 255, b: parseInt(h.slice(4, 6), 16) / 255 });
const byte = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 255);
const css = (c: Colour, a = 1) => (a === 1 ? `rgb(${byte(c.r)} ${byte(c.g)} ${byte(c.b)})` : `rgb(${byte(c.r)} ${byte(c.g)} ${byte(c.b)} / ${a})`);
/** How bright one sees it, 0 to 1 (WCAG). */
export const light = (c: Colour): number => { const l = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * l(c.r) + 0.7152 * l(c.g) + 0.0722 * l(c.b); };
/** Around what is bright: on a bright table its shape is still seen, and on a dark one nobody sees this line. */
const RIM = hex('08090b'), rimOf = (c: Colour) => css(light(c) > 0.18 ? RIM : PAPER);
const on = (c: Colour) => (light(c) > 0.179 ? hex('0c0d0f') : hex('ffffff'));
const DARK = hex('101215'), PAPER = hex('f4f1ea'), INK = hex('1a1c20'), WHITE = hex('ffffff');

/** `face`: a surface at rest; `pick`: the chosen one; `line`: a track or an arc on the bare table. The surfaces are closed, or nearly: under them a film may play. */
export type Skin = Record<'--face' | '--shine' | '--edge' | '--edge-w' | '--rim' | '--ink' | '--press' | '--press-edge' | '--pick-edge' | '--tick' | '--quiet' | '--pick' | '--on-pick' | '--line' | '--rail' | '--rail-in' | '--knob' | '--on-knob' | '--shade', string>;
/** What the author chose besides: the surface of the chosen one, and that of the others. Letters, edges and what is seen under a finger follow from them. */
export interface Own { pick?: Colour | null | undefined; rest?: Colour | null | undefined; rim?: number | undefined }
export function skinOf(colour: Colour, style: string, own?: Own): Skin {
  const s = styled(colour, style), pick = own?.pick, rest = own?.rest;
  if (rest) { const ink = on(rest), far = light(rest) > 0.179 ? INK : WHITE, face = css(rest); Object.assign(s, { '--face': face, '--edge': css(mix(rest, far, 0.4)), '--edge-w': '0.6', '--rim': css(mix(rest, far, 0.4)), '--ink': css(ink), '--quiet': css(ink, 0.78), '--press': css(mix(rest, pick ?? colour, 0.5)) } satisfies Partial<Skin>); }
  if (pick) Object.assign(s, { '--pick': css(pick), '--on-pick': css(on(pick)), '--pick-edge': rimOf(pick), '--press-edge': css(pick), ...(!rest && { '--press': css(mix(style === 'Soft' ? PAPER : DARK, pick, 0.5)) }) } satisfies Partial<Skin>);
  if (own?.rim) Object.assign(s, { '--edge': s['--line'], '--pick-edge': s['--line'], '--edge-w': String(own.rim) } satisfies Partial<Skin>);
  return s;
}
function styled(colour: Colour, style: string): Skin {
  // Under a finger: on the way to the chosen one, so one sees what will happen.
  const press = (face: Colour, pick = colour) => css(mix(face, pick, 0.5));
  const base = { '--shine': 'none', '--edge': 'none', '--edge-w': '0', '--rim': 'none', '--ink': '#fff', '--quiet': 'rgb(255 255 255 / 0.78)', '--press': press(DARK), '--pick': css(colour), '--press-edge': css(colour), '--pick-edge': rimOf(colour), '--tick': css(mix(DARK, colour, 0.75)), '--on-pick': css(on(colour)), '--line': css(colour), '--rail': css(mix(DARK, colour, 0.2)), '--rail-in': css(mix(DARK, colour, 0.42)), '--knob': css(colour), '--on-knob': css(on(colour)), '--shade': 'none' };
  if (style === 'Solid') return { ...base, '--face': css(mix(hex('191c20'), colour, 0.26)), '--rail': css(mix(hex('191c20'), colour, 0.26)), '--edge': css(RIM, 0.8), '--edge-w': '0.5', '--shade': 'rgb(0 0 0 / 0.35)' };
  if (style === 'Glass') return { ...base, '--face': css(mix(hex('1b2027'), colour, 0.08), 0.84), '--shine': 'url(#ixp-shine)', '--edge': 'rgb(255 255 255 / 0.38)', '--edge-w': '0.45', '--rail': css(mix(hex('1b2027'), colour, 0.08), 0.84), '--rail-in': 'rgb(255 255 255 / 0.28)' };
  if (style === 'Soft') {
    // On paper a pale colour would not be seen as chosen: it is then the dark one.
    const strong = light(colour) > 0.6 ? INK : colour, rim = css(mix(PAPER, INK, 0.62));
    return { ...base, '--face': css(mix(PAPER, colour, light(colour) > 0.6 ? 0 : 0.12)), '--press': press(PAPER, strong), '--edge': rim, '--edge-w': '0.6', '--rim': rim, '--press-edge': css(strong), '--pick-edge': strong === INK ? css(PAPER) : rimOf(strong), '--tick': css(INK, 0.5), '--ink': css(INK), '--quiet': css(INK, 0.72), '--pick': css(strong), '--on-pick': css(strong === INK ? PAPER : on(strong)), '--rail': css(mix(PAPER, colour, light(colour) > 0.6 ? 0 : 0.12)), '--rail-in': css(INK, 0.22), '--line': css(strong), '--knob': css(strong), '--on-knob': css(strong === INK ? PAPER : on(strong)), '--shade': 'rgb(0 0 0 / 0.4)' };
  }
  return { ...base, '--face': css(mix(DARK, colour, 0.07)), '--edge': css(mix(DARK, colour, 0.6)), '--edge-w': '0.6' };
}
export { WHITE };
