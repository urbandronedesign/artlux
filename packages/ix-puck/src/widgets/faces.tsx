// How each widget looks and what a finger does to it, by its kind. In mm; for what stands around the puck the middle is that of the puck.
// The colours are variables of the skin, so what changes while the piece runs is only a class or a transform.
import type { CSSProperties, ReactNode } from 'react';
import { itemValue } from '@artlux/ix-contracts';
import type { Point, Value } from '@artlux/ix-contracts';
import { LETTERS, RING_HALF, SMALLEST } from '../arrange.ts';
import type { Thing } from '../element.ts';
import type { DrawProps, Face, Finger, Hold, Url, Values } from '../face.tsx';
import { LINE, textWidth, wrap } from '../text.ts';
import type { Lines } from '../text.ts';
import { Icon } from './icons.tsx';
import { cardAt, cardInner, dotsAt, cardLetters, cardWords, CORNER, INNER, more, PLATE, SLICE_GAP, slicesOf, spotsOf } from './items.ts';
import type { Common, Label, MenuMore } from './items.ts';
import { ARC_VALUE, arcTrack, arcWords, inOpening, shownValue } from './measure.ts';
import type { ArcMore, ArcTextMore, BadgesMore, CardMore, MeterMore, PadMore, StepsMore, ToggleMore } from './measure.ts';
import { angleOf, arc, arcBack, at, clamp, near0, sector } from './round.ts';
import { skinOf } from './skin.ts';

const num = (v: Value | undefined, or = 0) => (typeof v === 'number' ? v : or);
/** Around all of a widget. The light of *Glass* comes from above, the same for all. */
function Skin({ p, name, children }: { p: DrawProps; name: string; children: ReactNode }) {
  const m = more<Common>(p.t);
  return <g className={`w ${name} ${m.off ? 'off' : ''}`} style={skinOf(m.tint ?? p.colour, p.style) as CSSProperties}>
    {p.style === 'Glass' && <defs><linearGradient id="ixp-shine" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff" stopOpacity="0.17" /><stop offset="0.45" stopColor="#fff" stopOpacity="0.04" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></linearGradient></defs>}
    {children}</g>;
}
/** A surface: its shadow, itself, its light. */
const Face_ = ({ d, w }: { d: string; w?: string }) => <><path className="shade" d={d} transform="translate(0 0.9)" /><path className={`plate ${w ?? ''}`} d={d} fillRule="evenodd" /><path className="shine" d={d} fillRule="evenodd" /></>;
const rounded = (x: number, y: number, w: number, h: number, r: number) => { const q = Math.min(r, w / 2, h / 2); return `M${x + q} ${y}h${w - 2 * q}a${q} ${q} 0 0 1 ${q} ${q}v${h - 2 * q}a${q} ${q} 0 0 1 ${-q} ${q}h${-(w - 2 * q)}a${q} ${q} 0 0 1 ${-q} ${-q}v${-(h - 2 * q)}a${q} ${q} 0 0 1 ${q} ${-q}z`; };
const disc = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 1 ${2 * r} 0a${r} ${r} 0 1 1 ${-2 * r} 0z`;
const Words = ({ l, x = 0, y = 0, className = '', anchor = 'middle', line = LINE }: { l: Pick<Lines, 'lines' | 'size'>; x?: number; y?: number; className?: string; anchor?: 'start' | 'middle' | 'end'; line?: number }) =>
  <text className={`words ${className}`} textAnchor={anchor} fontSize={l.size}>{l.lines.map((s, i) => <tspan key={i} x={x} y={y + ((i - (l.lines.length - 1) / 2) * line + 0.355) * l.size}>{s}</tspan>)}</text>;
/** A text on the table itself, on a small plate: whatever plays under it, it is read. */
const Plate = ({ x, y, w, h }: { x: number; y: number; w: number; h: number }) => <path className="tag" d={rounded(x - w / 2, y - h / 2, w, h, 3)} />;
const wide = (l: Pick<Lines, 'lines' | 'size'>) => Math.max(...l.lines.map(s => textWidth(s, l.size))) + 2 * PLATE.x, high = (l: Pick<Lines, 'lines' | 'size'>, line = LINE) => l.lines.length * l.size * line + 2 * PLATE.y;
const Tagged = ({ l, x, y }: { l: Pick<Lines, 'lines' | 'size'>; x: number; y: number }) => <><Plate x={x} y={y} w={wide(l)} h={high(l)} /><Words className="own" l={l} x={x} y={y} /></>;
const Named = ({ label, className }: { label: Label; className?: string }) => <Words l={label} x={label.x} y={label.y} {...(className && { className })} />;

const put = (e: Element, css: string, name: string, v: string) => { const n = e.querySelector(css); if (n && n.getAttribute(name) !== v) n.setAttribute(name, v); };
const write = (e: Element, css: string, v: string) => { const n = e.querySelector(css); if (n && n.textContent !== v) n.textContent = v; };
const f = (v: number) => (Math.round(v * 1000) / 1000 + 0).toString();
const move = (p: Point) => `translate(${f(p.x)} ${f(p.y)})`;
const part = (v: number, t: Thing) => clamp((v - t.min!) / (t.max! - t.min!), 0, 1);

// ── Choose ──────────────────────────────────────────────────────────
/** A tap on an item: its event, and the item into the channel. The app lights it when it comes back from there: never before. */
const choose = (g: Finger): Hold | null => { const s = g.part; return s ? { up: (_, now) => { if (now === s) { g.press(s); send(g, s); } } } : null; };
const send = (g: Finger, item: string) => { const { channel } = g.t, m = more<MenuMore>(g.t); if (channel !== undefined) g.set(channel, itemValue(m.items, item, m.number ? 'number' : 'text')); };
const lit = (e: SVGGElement, t: Thing, values: Values) => { const now = typeof values.Chosen === 'string' ? values.Chosen : ''; for (const g of e.querySelectorAll('[data-part]')) g.classList.toggle('chosen', now !== '' && (g as SVGElement).dataset.part === now); };
const chosen = (p: DrawProps, item: string) => ((p.values?.Chosen ?? more<MenuMore>(p.t).chosen) === item ? 'chosen' : '');

const Radial = (p: DrawProps) => <Skin p={p} name="radial">{slicesOf(p.t).map(s => { const d = sector(s, SLICE_GAP, CORNER); return <g key={s.item} data-part={s.item} className={`item ${chosen(p, s.item)}`}><Face_ d={d} /><Named label={s.label} /><path className="hit" d={sector(s, 0, 0.2)} /></g>; })}</Skin>;
const Buttons = (p: DrawProps) => <Skin p={p} name="buttons">{spotsOf(p.t).map(s => <g key={s.item} data-part={s.item} className={`item ${chosen(p, s.item)}`}>
  <Face_ d={disc(s.cx, s.cy, s.d / 2)} />{s.icon === 'None' ? <Named label={s.label} /> : <><g className="ink" transform={move({ x: s.cx, y: s.cy })}><Icon name={s.icon} size={s.d * 0.56} /></g><Tagged l={s.label} x={s.label.x} y={s.label.y} /></>}
  <rect className="hit" x={s.x - s.w / 2} y={s.y - s.h / 2} width={s.w} height={s.h} rx={2} /></g>)}</Skin>;

/** Where the cards are drawn now. Only for the eye: they glide to where they belong, also when somebody else chose another one. Lost, they are there at once. */
const glides = new WeakMap<Element, number>();
const wrapped = (d: number, n: number) => (n < 3 ? d : ((d + n / 2) % n + n) % n - n / 2);
/** It holds at each card and jumps to the next one only near the catch: a hand feels steps. */
const caught = (b: number) => Math.sign(b) * Math.abs(b) ** 2.6;
function layCards(e: Element, t: Thing, pos: number) {
  const m = more<MenuMore>(t), n = m.items.length, mid = t.arc?.mid ?? 0, inner = cardInner(t), cards = [...e.querySelectorAll<SVGGElement>('[data-part]')], order: [number, SVGGElement][] = [];
  cards.forEach((g, i) => {
    const d = wrapped(i - pos, n), c = cardAt(m.card!, inner, mid, d, m.sides!), show = c.opacity > 0.02;
    g.setAttribute('transform', `${move(c)} scale(${f(c.scale)})`); g.style.opacity = f(c.opacity); g.style.display = show ? '' : 'none'; order.push([Math.abs(d), g]);
    g.classList.toggle('front', Math.abs(d) < 0.5);
  });
  e.querySelectorAll('.dot').forEach((o, i) => { const on = i === ((Math.round(pos) % n) + n) % n; o.classList.toggle('on', on); });
}
const pos = (t: Thing, values: Values | undefined) => Math.max(0, more<MenuMore>(t).items.indexOf(typeof values?.Chosen === 'string' ? values.Chosen : more<MenuMore>(t).chosen)) + caught(num(values?.Between));
function Carousel(p: DrawProps) {
  const { t } = p, m = more<MenuMore>(t), at0 = pos(t, p.values), n = m.items.length, mid = t.arc?.mid ?? 0, inner = cardInner(t), dots = dotsAt(t), card = m.card!, pictures = !!m.pictures?.some(Boolean), big = cardLetters(m.items, card), rows = pictures ? Math.max(...m.items.map(s => cardWords(s, card, true).lines.length)) : 1, x = -card.w / 2, y = -card.h / 2;
  return <Skin p={p} name="carousel">
    {m.items.map((s, i) => { const d = wrapped(i - at0, n), c = cardAt(card, inner, mid, d, m.sides!), file = m.pictures?.[i], src = file ? p.url?.(file) : null, l = cardWords(s, card, pictures, big), deep = card.h - 13 - (rows - 1) * 9;
      return <g key={s} data-part={s} className={`item ${Math.abs(d) < 0.5 ? 'front' : ''}`} transform={`${move(c)} scale(${f(c.scale)})`} style={{ opacity: c.opacity, display: c.opacity > 0.02 ? undefined : 'none' }}>
        <g className="inner"><Face_ d={rounded(x, y, card.w, card.h, 4)} />
          {pictures && (src ? <image href={src} x={x + 2} y={y + 2} width={card.w - 4} height={deep} preserveAspectRatio="xMidYMid slice" clipPath="inset(0 round 2.6px)" /> : <path className="empty" d={rounded(x + 2, y + 2, card.w - 4, deep, 2.6)} />)}
          <Words l={l} y={pictures ? card.h / 2 - 6 - (rows - 1) * 4.5 : 0} /></g><rect className="hit" x={x} y={y} width={card.w} height={card.h} /></g>; })}
    {n > 1 && m.items.map((s, i) => <circle key={s} className={`dot ${i === Math.round(at0) % n ? 'on' : ''}`} r={1.25} {...(({ x, y }) => ({ cx: x, cy: y }))(at(dots, mid + (i - (n - 1) / 2) * 5 * INNER / dots))} />)}
  </Skin>;
}
const carouselFace: Face = {
  Draw: Carousel,
  paint(e, t, values) {
    const to = pos(t, values), n = more<MenuMore>(t).items.length, was = glides.get(e) ?? to, d = wrapped(to - was, n), now = Math.abs(d) < 0.002 ? to : was + d * 0.3;
    // At rest nothing is written: a page that stands still costs nothing.
    if (glides.has(e) && now === was && e.dataset.laid === f(now)) return;
    glides.set(e, now); e.dataset.laid = f(now); layCards(e, t, now);
  },
  // The card in front is chosen by a tap; one beside it comes to the front.
  down: g => { const s = g.part, front = g.t.channel === undefined || s === frontOf(g); return s ? { up: (_, now) => { if (now !== s) return; if (front) g.press(s); else send(g, s); } } : null; },
};
const frontOf = (g: Finger) => (g.now?.Chosen as string | undefined) || more<MenuMore>(g.t).chosen || more<MenuMore>(g.t).items[0];

// ── Set ─────────────────────────────────────────────────────────────
const KNOB = 6.8;
const Rail = ({ d }: { d: string }) => <><path className="railrim" d={d} /><path className="rail" d={d} /><path className="railin" d={d} /></>;
const Knob = ({ p }: { p: Point }) => <g className="knob" transform={move(p)}><circle className="shade" r={KNOB} cy={0.9} /><circle className="body" r={KNOB} /></g>;
const turned = (a: Point, b: Point) => near0((Math.atan2(b.y, b.x) - Math.atan2(a.y, a.x)) * 180 / Math.PI);

const arcAt = (t: Thing, v: number) => { const m = more<ArcMore>(t); return m.from + part(v, t) * (m.to - m.from); };
function ArcSlider(p: DrawProps) {
  const { t } = p, m = more<ArcMore>(t), r = arcTrack(t), v = num(p.values?.Value, t.min), a = arcAt(t, v), whole = arc(r, m.from, m.to), e = arcWords(m, r);
  return <Skin p={p} name="arcs"><path className="hit ring" d={arc(r, m.from - 6, m.to + 6)} strokeWidth={RING_HALF * 2} /><Rail d={whole} /><path className="fill" d={arc(r, m.from, a)} /><Knob p={at(r, a)} />
    <Plate {...e.box} /><Words className="own" l={m.name} x={e.box.x} y={e.name} /><text className="words own val" textAnchor="middle" x={e.box.x} y={e.value + 0.355 * ARC_VALUE} fontSize={ARC_VALUE}>{shownValue(v, t)}</text></Skin>;
}
const arcFace: Face = {
  Draw: ArcSlider,
  paint(e, t, values) { const v = num(values.Value, t.min), m = more<ArcMore>(t), r = arcTrack(t), a = arcAt(t, v); put(e, '.fill', 'd', arc(r, m.from, a)); put(e, '.knob', 'transform', move(at(r, a))); write(e, '.val', shownValue(v, t)); },
  down({ t, grip }) { if (t.channel === undefined) return null; const m = more<ArcMore>(t), g = grip(t.channel, t.min!, t.max!); return { keeps: true, move: (now, was) => g.turn(turned(was, now) / (m.to - m.from)), up: g.drop, cancel: g.drop }; },
};

const STEP_VALUE = 12.5;
const notch = (t: Thing, i: number) => { const m = more<StepsMore>(t); return m.from + i / (m.steps - 1) * (m.to - m.from); };
const stepAt = (t: Thing, values: Values | undefined) => clamp(part(num(values?.Value, t.min), t) * (more<StepsMore>(t).steps - 1) + caught(num(values?.Between)) * 0.9, 0, more<StepsMore>(t).steps - 1);
/** Notches at whole numbers are read as whole numbers. */
const stepValue = (v: number, t: Thing) => { const one = (t.max! - t.min!) / (more<StepsMore>(t).steps - 1); return Number.isInteger(one) && Number.isInteger(t.min) ? shownValue(Math.round(v), { ...t, max: t.max! < t.min! + 2 ? t.min! + 2 : t.max! }) : shownValue(v, t); };
function StepRing(p: DrawProps) {
  const { t } = p, { steps } = more<StepsMore>(t), r = t.w / 2, s = stepAt(t, p.values), v = num(p.values?.Value, t.min), name = { lines: t.lines, size: t.letters }, box = Math.max(wide(name), 26), { x, y } = inOpening(box, 27, more<StepsMore>(t).words, r);
  return <Skin p={p} name="steps"><path className="hit ring" d={arc(r, notch(t, 0) - 7, notch(t, steps - 1) + 7)} strokeWidth={RING_HALF * 2} /><Rail d={arc(r, notch(t, 0), notch(t, steps - 1))} /><path className="fill" d={arc(r, notch(t, 0), notch(t, s))} />
    {Array.from({ length: steps }, (_, i) => { const q = at(r, notch(t, i)); return <g key={i} data-part={`${i}`} className="notch"><circle className="hit" cx={q.x} cy={q.y} r={RING_HALF} /><circle className={`tick ${i <= s + 0.01 ? 'on' : ''}`} cx={q.x} cy={q.y} r={i === 0 || i === steps - 1 ? 0 : 2.7} /></g>; })}
    <Knob p={at(r, notch(t, s))} />
    <Plate x={x} y={y + 1} w={box} h={27} /><Words className="own" l={name} x={x} y={y - 6} /><text className="words own val" textAnchor="middle" x={x} y={y + 11} fontSize={STEP_VALUE}>{stepValue(v, t)}</text></Skin>;
}
const stepFace: Face = {
  Draw: StepRing,
  paint(e, t, values) {
    const s = stepAt(t, values), r = t.w / 2; put(e, '.fill', 'd', arc(r, notch(t, 0), notch(t, s))); put(e, '.knob', 'transform', move(at(r, notch(t, s)))); write(e, '.val', stepValue(num(values.Value, t.min), t));
    e.querySelectorAll('.tick').forEach((o, i) => o.classList.toggle('on', i <= s + 0.01));
  },
  // A tap goes to the notch; a finger that slides takes the knob along, and it catches at each one.
  down(g) {
    const { t } = g, { steps } = more<StepsMore>(t), { channel } = t, first = g.part;
    if (channel === undefined) return null;
    const to = (i: number) => g.set(channel, t.min! + clamp(i, 0, steps - 1) / (steps - 1) * (t.max! - t.min!)), { from, to: end } = more<StepsMore>(t), near = (p: Point) => Math.round(((near0(angleOf(p) - (from + end) / 2)) / (end - from) + 0.5) * (steps - 1));
    let gone = 0, sent = -1;
    return { keeps: true, move: (now, was) => { gone += Math.abs(turned(was, now)); if (gone > 5) { const i = clamp(near(now), 0, steps - 1); if (i !== sent) to(sent = i); } }, up: () => { if (gone <= 5 && first !== '') to(Number(first)); }, cancel: () => {} };
  },
};

function Toggle(p: DrawProps) {
  const { t } = p, m = more<ToggleMore>(t), on = m.on, x = -t.w / 2, h = m.high, r = h / 2 - 2.2;
  return <Skin p={p} name="toggle"><g className={`sw ${on ? 'on' : ''}`}><Face_ d={rounded(x, -h / 2, m.track, h, h / 2)} /><circle className="thumb" cx={x + h / 2} cy={0} r={r} style={{ transform: `translateX(${on ? m.track - h : 0}px)` }} /></g>
    <Plate x={x + (t.w + m.track + 3) / 2} y={0} w={t.w - m.track - 3} h={high({ lines: t.lines, size: t.letters })} /><Words className="own" l={{ lines: t.lines, size: t.letters }} x={x + (t.w + m.track + 3) / 2} /><rect className="hit" x={x} y={-t.h / 2} width={t.w} height={t.h} /></Skin>;
}
const toggleFace: Face = { Draw: Toggle, down: g => (g.t.channel === undefined ? null : { up: (_, now) => { if (now !== null) g.set(g.t.channel!, !more<ToggleMore>(g.t).on); } }) };

const PAD_AIR = 7;
const padAt = (t: Thing, v: Values | undefined): Point => { const s = more<PadMore>(t).side - 2 * PAD_AIR; return { x: (clamp(num(v?.X), 0, 1) - 0.5) * s, y: -t.h / 2 + PAD_AIR + (1 - clamp(num(v?.Y), 0, 1)) * s }; };
function Pad(p: DrawProps) {
  const { t } = p, { side } = more<PadMore>(t), x = -side / 2, y = -t.h / 2, q = padAt(t, p.values), third = [1, 2, 3].map(i => i * side / 4);
  return <Skin p={p} name="pad"><Face_ d={rounded(x, y, side, side, 5)} /><path className="grid" d={third.map(d => `M${x + d} ${y + 3}v${side - 6}M${x + 3} ${y + d}h${side - 6}`).join('')} />
    <path className="cross" d={`M${f(q.x)} ${y + 2}v${side - 4}M${x + 2} ${f(q.y)}h${side - 4}`} /><Knob p={q} /><Tagged l={{ lines: t.lines, size: t.letters }} x={0} y={t.h / 2 - high({ lines: t.lines, size: t.letters }) / 2} /><rect className="hit" x={x} y={y} width={side} height={side} rx={5} /></Skin>;
}
const padFace: Face = {
  Draw: Pad,
  paint(e, t, values) { const q = padAt(t, values), { side } = more<PadMore>(t), y = -t.h / 2; put(e, '.knob', 'transform', move(q)); put(e, '.cross', 'd', `M${f(q.x)} ${y + 2}v${side - 4}M${-side / 2 + 2} ${f(q.y)}h${side - 4}`); },
  // A field is a place and not an amount: the point is where the finger is, from the first touch on.
  down(g) { const { t } = g, { side } = more<PadMore>(t), s = side - 2 * PAD_AIR; if (t.channel === undefined) return null; const to = (p: Point) => g.set(t.channel!, { x: round(clamp(p.x / s + 0.5, 0, 1)), y: round(clamp(1 - (p.y + t.h / 2 - PAD_AIR) / s, 0, 1)) }); to(g.at); return { keeps: true, move: to, up: () => {}, cancel: () => {} }; },
};
const round = (v: number) => Math.round(v * 1000) / 1000;

// ── Show ────────────────────────────────────────────────────────────
/** From where to where its line goes, and on which radius. Around the puck it is open where its number stands. */
const meterArc = (t: Thing) => { const m = more<MeterMore>(t); return m.round ? { r: (t.h - m.below) / 2 - 3.4, from: -135, to: 135 } : { r: t.w / 2, from: m.from, to: m.to }; };
const Meter = ({ p, name, u, text }: { p: DrawProps; name: string; u: number; text: string }) => {
  const { t } = p, m = more<MeterMore>(t), a = meterArc(t), size = m.round ? a.r * 0.62 : t.lines.length ? 13 : 15, up = -m.below / 2, name_ = { lines: t.lines, size: t.letters }, box = Math.max(wide(name_), textWidth(widestOf(t, name), size) + 2 * PLATE.x), q = m.round ? { x: 0, y: up } : inOpening(box, 27, m.words, a.r);
  return <Skin p={p} name={`meter ${name} ${m.round ? 'round' : ''}`}>{m.round ? <path className="tag" d={disc(0, up, a.r - 2)} /> : <Plate x={q.x} y={q.y + (t.lines.length ? 1 : 0)} w={box} h={t.lines.length ? 27 : 18} />}<g transform={m.round ? `translate(0 ${f(up)})` : undefined}><Rail d={arc(a.r, a.from, a.to)} /><path className="fill" d={meterPath(t, name, u)} /></g>
    <text className="words own val" textAnchor="middle" x={q.x} y={q.y + size * 0.36 - (m.round || !t.lines.length ? 0 : 6)} fontSize={size}>{text}</text>{m.round ? <Tagged l={name_} x={0} y={t.h / 2 - high(name_) / 2} /> : <Words className="own" l={name_} x={q.x} y={q.y + 7} />}</Skin>;
};
/** The widest it can show: its plate keeps its width while the number runs. */
const widestOf = (t: Thing, name: string) => (name === 'gauge' ? (t.max === 1 && t.min === 0 ? '100 %' : [t.min!, t.max!].map(v => shownValue(v, t)).sort((a, b) => b.length - a.length)[0]!) : more<MeterMore>(t).seconds >= 60 ? '00:00' : '00');
/** A gauge fills from its beginning; a countdown empties towards its end, as a clock runs. */
const meterPath = (t: Thing, name: string, u: number) => { const a = meterArc(t), k = clamp(u, 0, 1) * (a.to - a.from); return k < 0.2 ? '' : name === 'gauge' ? arc(a.r, a.from, a.from + k) : arc(a.r, a.to - k, a.to); };
const gauge = (t: Thing, v: Values | undefined): [number, string] => { const x = num(v?.Value); return [part(x, t), t.max === 1 && t.min === 0 ? `${Math.round(clamp(x, 0, 1) * 100)} %` : shownValue(x, t)]; };
/** The last second is still a second: 0 only when it is over. */
const left = (t: Thing, v: Values | undefined): [number, string] => { const u = 1 - clamp(num(v?.Done), 0, 1), s = Math.ceil(more<MeterMore>(t).seconds * u - 1e-6); return [u, more<MeterMore>(t).seconds <= 0 ? '' : more<MeterMore>(t).seconds >= 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : `${s}`]; };
const meterFace = (name: string, read: typeof gauge): Face => ({
  Draw: p => { const [u, text] = read(p.t, p.values); return <Meter p={p} name={name} u={u} text={text} />; },
  paint(e, t, values) { const [u, text] = read(t, values); put(e, '.fill', 'd', meterPath(t, name, u)); write(e, '.val', text); },
});
const CHECK = 'M5 12.6l4.700 4.700L19 7.500';
const Badges: Face = {
  Draw: p => { const { t } = p, m = more<BadgesMore>(t), n = Math.floor(num(p.values?.Done) + 1e-6), x0 = -(m.of * (m.d + m.gap) - m.gap) / 2 + m.d / 2, y = -t.h / 2 + m.d / 2;
    return <Skin p={p} name="badges">{Array.from({ length: m.of }, (_, i) => <g key={i} className={`badge ${i < n ? 'on' : ''}`} transform={move({ x: x0 + i * (m.d + m.gap), y })}><Face_ d={disc(0, 0, m.d / 2)} /><path className="check" d={CHECK} transform={`scale(${m.d * 0.72 / 24}) translate(-12 -12.4)`} /></g>)}<Tagged l={{ lines: t.lines, size: t.letters }} x={0} y={t.h / 2 - high({ lines: t.lines, size: t.letters }) / 2} /></Skin>; },
  paint(e, _, values) { const n = Math.floor(num(values.Done) + 1e-6); e.querySelectorAll('.badge').forEach((g, i) => g.classList.toggle('on', i < n)); },
};
const imageOf = (url: Url | undefined, file: string | null | undefined) => (file ? url?.(file) ?? null : null);
function Card(p: DrawProps) {
  const { t } = p, m = more<CardMore>(t), y = -t.h / 2, x0 = -t.w / 2, x = x0 + m.picture, src = imageOf(p.url, t.file), top = y + m.pad * 0.9, high = m.title.lines.length * m.title.size * LINE, side = m.centre ? { x: x + (t.w - m.picture) / 2 } : { anchor: 'start' as const, x: x + m.pad };
  return <Skin p={p} name="card"><Face_ d={rounded(x0, y, t.w, t.h, 5)} />
    {m.picture > 0 && (src ? <image href={src} x={x0 + 2} y={y + 2} width={m.picture - 2} height={t.h - 4} preserveAspectRatio="xMidYMid slice" clipPath="inset(0 round 3.4px)" /> : <path className="empty" d={rounded(x0 + 2, y + 2, m.picture - 2, t.h - 4, 3.4)} />)}
    <Words {...side} l={m.title} y={top + high / 2} />{m.body && <Words {...side} className="quiet read" line={1.3} l={m.body} y={top + high + 2.5 + m.body.lines.length * m.body.size * 1.3 / 2} />}</Skin>;
}
function ArcLabel(p: DrawProps) {
  const { t } = p, { back } = more<ArcTextMore>(t), a = t.arc!, r = t.w / 2 + (back ? 0.355 : -0.355) * t.letters, half = (textWidth(t.lines[0]!, t.letters) / 2 + 1) / (t.w / 2) * 180 / Math.PI, id = `arcl-${t.node}-${Math.round(t.w)}-${Math.round(a.mid)}`;
  return <Skin p={p} name="arclabel"><path className="tagline outer" strokeWidth={t.letters * 1.24 + 1.2} d={arc(t.w / 2, a.mid - half, a.mid + half)} /><path className="tagline" strokeWidth={t.letters * 1.24} d={arc(t.w / 2, a.mid - half, a.mid + half)} /><path id={id} fill="none" d={(back ? arcBack : arc)(r, a.mid - a.span / 2 - 6, a.mid + a.span / 2 + 6)} /><text className="words own tinted" fontSize={t.letters} textAnchor="middle"><textPath href={`#${id}`} startOffset="50%">{t.lines[0]}</textPath></text></Skin>;
}

export const WIDGET_FACES: Record<string, Face> = {
  radial: { Draw: Radial, paint: lit, down: choose }, buttons: { Draw: Buttons, paint: lit, down: choose }, carousel: carouselFace,
  arc: arcFace, steps: stepFace, toggle: toggleFace, pad: padFace,
  gauge: meterFace('gauge', gauge), countdown: meterFace('countdown', left), badges: Badges, card: { Draw: Card }, arclabel: { Draw: ArcLabel },
};
