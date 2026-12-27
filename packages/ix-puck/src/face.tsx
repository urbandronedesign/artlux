// How the first elements look, and what a finger does to them. SVG in mm, with the middle of the thing at 0, 0; for a ring that is the middle of the puck.
import type { ComponentType } from 'react';
import type { Colour, Id, Point, Value } from '@artlux/ix-contracts';
import { dialText, dialWidth, ringName, sliderName, VALUE_LETTERS } from './measure.ts';
import type { Way } from './measure.ts';
import { polar, RING_GAP, RING_HALF } from './arrange.ts';
import type { Thing } from './element.ts';
import type { Grip } from './grips.ts';
import { LINE, textWidth } from './text.ts';
import { PLATE } from './widgets/items.ts';
import { WIDGET_FACES } from './widgets/faces.tsx';

/** The inputs and the outputs of its node, in the last image. */
export type Values = Readonly<Record<string, Value>>;
export interface DrawProps { t: Thing; /** Of the whole page. */ colour: Colour; /** The setting *Style* of the PuckPage. */ style: string; /** When it is drawn; afterwards `paint` keeps it up to date. */ values: Values | undefined; url: Url | undefined }
/** A finger that has landed. */
export interface Finger {
  t: Thing; at: Point;
  /** The `data-part` under it; '' = the thing itself. */
  part: string;
  /** What the node says at this moment: `t` was made when the page was drawn. */
  now: Values | undefined;
  /** An event of the node, on this output. */
  press: (pin: string) => void;
  /** Sets a channel once. */
  set: (channel: Id, value: Value) => void;
  /** A menu that keeps the choice by itself: this item is chosen now, '' = none. */
  keep: (item: string) => void;
  /** Holds a number: turned by difference, and it follows when somebody else moves it. */
  grip: (channel: Id, min: number, max: number) => Grip;
}
/** What it does until it is lifted. `part`: null = not on the thing any more. Without `up`, a cancel looks the same as lifting. */
export interface Hold {
  /** `was`: where it was before, measured with the page as it stands now. So a puck that slides under a finger turns nothing. */
  move?: (at: Point, was: Point) => void; up?: (at: Point, part: string | null) => void; cancel?: () => void;
  /** It looks held until the finger is lifted, also beside it: dials. */
  keeps?: boolean;
}
export interface Face {
  Draw: ComponentType<DrawProps>;
  /** Each image, on the element that `Draw` made: attributes only, no React. */
  paint?: (e: SVGGElement, t: Thing, values: Values, colour: Colour) => void;
  down?: (f: Finger) => Hold | null;
}

export const css = (c: Colour) => `rgb(${[c.r, c.g, c.b].map(v => Math.round(Math.min(1, Math.max(0, v)) * 255)).join(' ')})`;
/** Black or white, whichever has more contrast on it (WCAG): so never under 4.5 to 1. */
export const onColour = (c: Colour) => { const l = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * l(c.r) + 0.7152 * l(c.g) + 0.0722 * l(c.b) > 0.179 ? '#000' : '#fff'; };
/** Where the browser finds a file of the project. Null: it is not there. */
export type Url = (file: string) => string | null;

/** From `a` to `b` degrees, clockwise, 0 = up. */
const arc = (r: number, a: number, b: number) => { const p = polar(r, a), q = polar(r, Math.max(a + 0.01, b)); return `M${p.x.toFixed(3)} ${p.y.toFixed(3)}A${r} ${r} 0 ${b - a > 180 ? 1 : 0} 1 ${q.x.toFixed(3)} ${q.y.toFixed(3)}`; };
/** Clockwise from one end of the opening to the other. Near an edge the layout gives a shorter way. */
const wayOf = (t: Thing): Way => { const gap = t.gap ?? 180; return t.arc && t.more ? t.more as Way : { words: gap, from: gap + RING_GAP / 2, to: gap + 360 - RING_GAP / 2 }; };
const angleAt = (w: Way, u: number) => w.from + u * (w.to - w.from);
/** The number stands alone: it may be larger, and is in the middle. */
const ALONE = 13;
const share = (v: number, t: Thing) => Math.min(1, Math.max(0, (v - t.min!) / (t.max! - t.min!)));
const KNOB = 6.5, SLIDE_Y = 5;
/** The way of the knob of a slider, in mm. */
const slideLength = (t: Thing) => t.w - KNOB * 2;

/** Moves a dial that is already drawn. */
function paintDial(e: Element, t: Thing, values: Values): void {
  const v = values.Value;
  if (typeof v !== 'number') return;
  const u = share(v, t), text = e.querySelector('.val'), s = dialText(v, t), put = (css: string, name: string, x: string) => { const n = e.querySelector(css); if (n && n.getAttribute(name) !== x) n.setAttribute(name, x); };
  if (text && text.textContent !== s) text.textContent = s;
  if (t.look === 'Ring') { const r = t.w / 2, way = wayOf(t), a = angleAt(way, u), p = polar(r, a); put('.fill', 'd', arc(r, way.from, a)); put('.knob', 'transform', `translate(${p.x.toFixed(3)} ${p.y.toFixed(3)})`); }
  else { const x = (u - 0.5) * slideLength(t); put('.fill', 'x2', x.toFixed(3)); put('.knob', 'transform', `translate(${x.toFixed(3)} ${SLIDE_Y})`); }
}

export const Words = ({ t, fill }: { t: Thing; fill: string }) => <text className="words" textAnchor="middle" fontSize={t.letters} fill={fill}>{t.lines.map((l, i) => <tspan key={i} x={0} y={((i - (t.lines.length - 1) / 2) * LINE + 0.355) * t.letters}>{l}</tspan>)}</text>;

const shortest = (d: number) => ((d + 540) % 360) - 180;
/** A plate is dark under light letters and light under dark ones: whatever plays under it, one can read them. */
function Label({ t }: DrawProps) {
  const plate = (t.more as { plate?: boolean } | undefined)?.plate === true;
  return <><rect className={plate ? 'under-text' : 'hit'} x={-t.w / 2} y={-t.h / 2} width={t.w} height={t.h} rx={plate ? 3 : 0} fill={!plate ? undefined : onColour(t.colour) === '#000' ? '#141414' : '#f2f2f2'} /><Words t={t} fill={css(t.colour)} /></>;
}
function Picture({ t, url }: DrawProps) {
  const x = -t.w / 2, y = -t.h / 2, src = t.file ? url?.(t.file) : null;
  return src ? <image href={src} x={x} y={y} width={t.w} height={t.h} preserveAspectRatio="xMidYMid meet" /> : <><rect className="none" x={x} y={y} width={t.w} height={t.h} rx={2} /><path className="none" d={`M${x + t.w * 0.2} ${t.h * 0.22}l${t.w * 0.2} ${-t.h * 0.3} ${t.w * 0.14} ${t.h * 0.18} ${t.w * 0.1} ${-t.h * 0.1} ${t.w * 0.16} ${t.h * 0.22}z`} /></>;
}
function Button({ t }: DrawProps) {
  const c = css(t.colour), x = -t.w / 2, y = -t.h / 2, r = t.shape === 'Square' ? Math.min(4, t.h * 0.14) : t.h / 2;
  // The surface is always closed: under it a film may play.
  return <>{t.lit && <rect className="halo" x={x - 1.6} y={y - 1.6} width={t.w + 3.2} height={t.h + 3.2} rx={r + 1.6} stroke={c} />}<rect className="face" x={x + 0.4} y={y + 0.4} width={t.w - 0.8} height={t.h - 0.8} rx={r - 0.4} fill={t.lit ? c : `color-mix(in srgb, ${c} 13%, #121212)`} stroke={c} /><Words t={t} fill={t.lit ? onColour(t.colour) : '#fff'} /></>;
}
/** The name and the value of a dial are white, whatever its colour: on a bright map they need the dark under them. */
const Under = ({ x, y, w, h }: { x: number; y: number; w: number; h: number }) => <rect className="under-text" x={x - w / 2} y={y - h / 2} width={w} height={h} rx={3} fill="#141414" />;
function Dial({ t, colour, values }: DrawProps) {
  const x = -t.w / 2, y = -t.h / 2;
  const now = values?.Value, v = typeof now === 'number' ? now : t.min!, u = share(v, t), k = css(colour);
  if (t.look === 'Slider') {
    const a = -slideLength(t) / 2, b = -a, at = a + u * (b - a), name = sliderName(t.text, t.w, t);
    return <><rect className="hit" x={x} y={y} width={t.w} height={t.h} />{t.bare ? <Under x={-x - PLATE.x - dialWidth(t, VALUE_LETTERS) / 2} y={y + 6.4} w={dialWidth(t, VALUE_LETTERS) + 2 * PLATE.x} h={12.8} /> : <Under x={0} y={y + 6.4} w={t.w} h={12.8} />}{!t.bare && <text className="words name" x={x + PLATE.x} y={y + 9.6} fontSize={name.size} fill="#fff">{name.lines[0]}</text>}<text className="words val" x={-x - PLATE.x} y={y + 9.6} fontSize={VALUE_LETTERS} fill="#fff" textAnchor="end">{dialText(v, t)}</text>
      <line className="under" x1={a} x2={b} y1={SLIDE_Y} y2={SLIDE_Y} /><line className="track" x1={a} x2={b} y1={SLIDE_Y} y2={SLIDE_Y} stroke={k} /><line className="fill" x1={a} x2={at} y1={SLIDE_Y} y2={SLIDE_Y} stroke={k} /><g className="knob" transform={`translate(${at} ${SLIDE_Y})`}><circle r={KNOB} fill={k} /></g></>;
  }
  const r = t.w / 2, way = wayOf(t), a = angleAt(way, u), p = polar(r, a), whole = arc(r, way.from, way.to), at = polar(r, way.words), name = ringName(t.text, r, way.words);
  return <>{t.arc ? <path className="hit ring" d={arc(r, t.arc.mid - t.arc.span / 2, t.arc.mid + t.arc.span / 2)} strokeWidth={RING_HALF * 2} /> : <circle className="hit ring" r={r} strokeWidth={RING_HALF * 2} />}<path className="under" d={whole} /><path className="track" d={whole} stroke={k} /><path className="fill" d={arc(r, way.from, a)} stroke={k} /><g className="knob" transform={`translate(${p.x} ${p.y})`}><circle r={KNOB} fill={k} /></g>
    {t.bare ? <><Under x={at.x} y={at.y} w={2 * PLATE.x + dialWidth(t, ALONE)} h={ALONE + 5} /><text className="words val" textAnchor="middle" x={at.x} y={at.y + 0.355 * ALONE} fontSize={ALONE} fill="#fff">{dialText(v, t)}</text></> : <><Under x={at.x} y={at.y + 0.4} w={2 * PLATE.x + Math.max(textWidth(name.lines[0]!, name.size), dialWidth(t, VALUE_LETTERS))} h={24} /><text className="words name" textAnchor="middle" x={at.x} y={at.y - 0.4} fontSize={name.size} fill="#fff">{name.lines[0]}</text><text className="words val" textAnchor="middle" x={at.x} y={at.y + 8.8} fontSize={VALUE_LETTERS} fill="#fff">{dialText(v, t)}</text></>}</>;
}


export const FACES: Record<string, Face> = {
  button: { Draw: Button, down: f => ({ up: (_, part) => { if (part !== null) f.press('Pressed'); } }) },
  dial: { Draw: Dial, paint: paintDial, down({ t, grip }) {
    if (t.channel === undefined) return null;
    const g = grip(t.channel, t.min!, t.max!), angle = (p: Point) => Math.atan2(p.y, p.x) * 180 / Math.PI;
    return { keeps: true, move: (at, was) => g.turn(t.look === 'Slider' ? (at.x - was.x) / slideLength(t) : shortest(angle(at) - angle(was)) / (wayOf(t).to - wayOf(t).from)), up: g.drop, cancel: g.drop };
  } },
  label: { Draw: Label }, picture: { Draw: Picture },
  ...WIDGET_FACES,
};
