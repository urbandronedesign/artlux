// How each widget looks and what a finger does to it, by its kind. In mm; for what stands around the puck the middle is that of the puck.
// The colours are variables of the skin, so what changes while the piece runs is only a class or a transform.
import type { CSSProperties, ReactNode } from 'react';
import { itemValue, mayTap } from '@artlux/ix-contracts';
import type { Point, Value } from '@artlux/ix-contracts';
import { LETTERS, PUCK_MM, RING_HALF, SMALLEST } from '../arrange.ts';
import { TURN } from '../element.ts';
import type { Thing } from '../element.ts';
import type { DrawProps, Face, Finger, Hold, Url, Values } from '../face.tsx';
import { LINE, textWidth, wrap } from '../text.ts';
import type { Lines } from '../text.ts';
import { Icon } from './icons.tsx';
import { badgeAt, cardAt, cardInner, dotsAt, cardLetters, cardWords, caught, CORNER, iconAt, inRound, INNER, more, namesOf, PLATE, shiftOf, SLICE_GAP, slicesOf, spotsOf } from './items.ts';
import type { Common, Label, MenuMore } from './items.ts';
import { ARC_VALUE, arcTrack, arcWords, inOpening, shownValue, SIGN_MM, timeWords } from './measure.ts';
import type { ArcMore, ArcTextMore, BadgesMore, CardMore, MeterMore, PadMore, StepsMore, TimeMore, ToggleMore } from './measure.ts';
import { angleOf, arc, arcBack, at, clamp, near0, sector } from './round.ts';
import { skinOf } from './skin.ts';

const num = (v: Value | undefined, or = 0) => (typeof v === 'number' ? v : or);
/** Paper, and black glass. Neither takes a colour: it is there to be read. */
const LOOKS = { Light: { '--face': '#f7f5f0', '--ink': '#16181c', '--quiet': '#33363c', '--edge': 'rgb(22 24 28 / 0.28)', '--edge-w': '0.5' }, Dark: { '--face': '#0d0f12', '--ink': '#fff', '--quiet': 'rgb(255 255 255 / 0.86)', '--edge': 'rgb(255 255 255 / 0.3)', '--edge-w': '0.5' } };
/** Around all of a widget. The light of *Glass* comes from above, the same for all. */
function Skin({ p, name, children, look }: { p: DrawProps; name: string; children: ReactNode; /** Light or dark, whatever the page is. */ look?: 'Light' | 'Dark' | undefined }) {
  const m = more<Common>(p.t);
  return <g className={`w ${name} ${m.off ? 'off' : ''}`} style={(look ? { ...skinOf(m.tint ?? p.colour, look === 'Light' ? 'Soft' : 'Solid'), ...LOOKS[look] } : skinOf(m.tint ?? p.colour, p.style, m)) as CSSProperties}>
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
/** A tap on an item: its event, and the item into the channel. The app lights it when it comes back from there: never before. The same rules for Claude's visitor: `handsOf` in ix-play. */
const choose = (g: Finger): Hold | null => { const s = g.part; return s && free(g, s) ? { up: (_, now) => {
  if (now !== s || !free(g, s)) return;
  if (more<MenuMore>(g.t).tap === 'Choose or let go' && (g.now?.Chosen ?? more<MenuMore>(g.t).chosen) === s) return send(g, '');
  g.press(more<MenuMore>(g.t).listed ? 'Tapped' : s); send(g, s);
} } : null; };
/** A faint one is dead under the finger. */
const free = (g: Finger, item: string): boolean => { const m = more<MenuMore>(g.t); return mayTap(m.all ?? m.items, item, g.now); };
const faint = (t: Thing, item: string) => (more<MenuMore>(t).may?.includes(item) ?? true ? '' : 'faint');
/** '' = none. */
const send = (g: Finger, item: string) => { const { channel } = g.t, m = more<MenuMore>(g.t); if (channel !== undefined) g.set(channel, item ? itemValue(m.all ?? m.items, item, m.number ? 'number' : 'text') : m.number ? 0 : ''); else if (m.tap || m.listed) g.keep(item); };
const lit = (e: SVGGElement, t: Thing, values: Values) => { const now = typeof values.Chosen === 'string' ? values.Chosen : ''; for (const g of e.querySelectorAll('[data-part]')) g.classList.toggle('chosen', now !== '' && (g as SVGElement).dataset.part === now); };
const chosen = (p: DrawProps, item: string) => ((p.values?.Chosen ?? more<MenuMore>(p.t).chosen) === item ? 'chosen' : '');

const Radial = (p: DrawProps) => <Skin p={p} name="radial">{slicesOf(p.t).map(s => { const d = sector(s, SLICE_GAP, CORNER); return <g key={s.item} data-part={s.item} className={`item ${chosen(p, s.item)} ${faint(p.t, s.item)}`}><Face_ d={d} /><Named label={s.label} /><path className="hit" d={sector(s, 0, 0.2)} /></g>; })}</Skin>;
/** Those that go round with the puck: only their places move, the words stay upright. */
const turnRing = (e: SVGGElement, t: Thing, values: Values) => { lit(e, t, values); if (!t.turns) { if (e.dataset.turned) { delete e.dataset.turned; for (const g of e.querySelectorAll('[data-part]')) g.removeAttribute('transform'); } return; } e.dataset.turned = '1'; const by = num(values[TURN]); e.querySelectorAll('[data-part]').forEach((g, i) => { const to = move(shiftOf(t, i, by)); if (g.getAttribute('transform') !== to) g.setAttribute('transform', to); }); };
/** It says: not now, at another time. */
const Badge = ({ at: { x, y, r }, name, url }: { at: { x: number; y: number; r: number }; name: string; url: DrawProps['url'] }) => <g className="badgesign"><Face_ d={disc(x, y, r)} /><g className="ink" transform={move({ x, y })}><Icon name={name} size={r * 1.45} url={url} /></g></g>;
const Buttons = (p: DrawProps) => <Skin p={p} name="buttons">{spotsOf(p.t).map(s => <g key={s.item} data-part={s.item} className={`item ${chosen(p, s.item)} ${faint(p.t, s.item)}`}>
  <Face_ d={disc(s.cx, s.cy, s.d / 2)} />{s.icon === 'None' ? <Named label={s.label} /> : <><g className="ink" transform={move({ x: s.cx, y: s.cy - iconAt(s).up })}><Icon name={s.icon} size={iconAt(s).size} url={p.url} /></g>{s.within ? <Named label={s.label} /> : s.label.lines.length > 0 && <Tagged l={s.label} x={s.label.x} y={s.label.y} />}</>}
  {more<MenuMore>(p.t).later?.includes(s.item) && <Badge at={badgeAt(s)} name={more<MenuMore>(p.t).laterSign!} url={p.url} />}
  <rect className="hit" x={s.x - s.w / 2} y={s.y - s.h / 2} width={s.w} height={s.h} rx={2} /></g>)}</Skin>;

/** Where the cards are drawn now. Only for the eye: they glide to where they belong, also when somebody else chose another one. Lost, they are there at once. */
const glides = new WeakMap<Element, { at: number; items: string }>();
const wrapped = (d: number, n: number) => (n < 3 ? d : ((d + n / 2) % n + n) % n - n / 2);
function layCards(e: Element, t: Thing, pos: number) {
  const m = more<MenuMore>(t), n = m.items.length, mid = t.arc?.mid ?? 0, inner = cardInner(t), cards = [...e.querySelectorAll<SVGGElement>('[data-part]')], order: [number, SVGGElement][] = [];
  cards.forEach((g, i) => {
    const d = wrapped(i - pos, n), c = cardAt(m.card!, inner, mid, d, m.sides!, n < 3 ? Infinity : n / 2), show = c.opacity > 0.02;
    g.setAttribute('transform', `${move(c)} scale(${f(c.scale)})`); g.style.opacity = f(c.opacity); g.style.display = show ? '' : 'none';
    // A picture is loaded when its card is seen, or is the next to be: of sixty things only a few cost anything.
    if (Math.abs(d) < Math.max(...m.sides!) + 2) { const p = g.querySelector('image[data-src]'); if (p) { p.setAttribute('href', p.getAttribute('data-src')!); p.removeAttribute('data-src'); } } order.push([Math.abs(d), g]);
    g.classList.toggle('front', Math.abs(d) < 0.5);
  });
  e.querySelectorAll('.dot').forEach((o, i) => { const on = i === ((Math.round(pos) % n) + n) % n; o.classList.toggle('on', on); });
}
const pos = (t: Thing, values: Values | undefined) => Math.max(0, more<MenuMore>(t).items.indexOf(typeof values?.Chosen === 'string' ? values.Chosen : more<MenuMore>(t).chosen)) + caught(num(values?.Between));
/** Of a list, only the pictures near the front are loaded; `layCards` does the next ones. */
const picture = (src: string, d: number, m: MenuMore) => (m.listed && Math.abs(d) >= Math.max(...m.sides!) + 2 ? { 'data-src': src } : { href: src });
/** Between the puck and the cards, on the side of the front one: under the puck nobody would see it. */
const TURN_R = PUCK_MM + 11, TURN_HALF = 34;
function TurnSign({ mid }: { mid: number }) {
  const ends = ([-1, 1] as const).map(s => { const a = mid + s * TURN_HALF, p = at(TURN_R, a); return <path key={s} d="M-3.6 -3.4L1.6 0L-3.6 3.4" transform={`${move(p)} rotate(${f(a + (s < 0 ? 180 : 0))})`} />; });
  return <g className="turnsign"><path d={arc(TURN_R, mid - TURN_HALF, mid + TURN_HALF)} />{ends}</g>;
}
/** More of them would reach around the puck, and nobody counts them. */
const MOST_DOTS = 12;
function Carousel(p: DrawProps) {
  const { t } = p, m = more<MenuMore>(t), at0 = pos(t, p.values), n = m.items.length, mid = t.arc?.mid ?? 0, inner = cardInner(t), dots = dotsAt(t), card = m.card!, pictures = !!m.pictures?.some(Boolean), names = namesOf(m), big = cardLetters(names, card), rows = pictures ? Math.max(...names.map(s => cardWords(s, card, true).lines.length)) : 1, x = -card.w / 2, y = -card.h / 2;
  return <Skin p={p} name={`carousel ${m.pick ? 'lifted' : ''}`}>
    {m.sign && <TurnSign mid={mid} />}
    {m.items.map((s, i) => { const d = wrapped(i - at0, n), c = cardAt(card, inner, mid, d, m.sides!, n < 3 ? Infinity : n / 2), file = m.pictures?.[i], src = file ? p.url?.(file) : null, l = cardWords(names[i]!, card, pictures, big), deep = card.h - 13 - (rows - 1) * 9;
      return <g key={s} data-part={s} className={`item ${Math.abs(d) < 0.5 ? 'front' : ''}`} transform={`${move(c)} scale(${f(c.scale)})`} style={{ opacity: c.opacity, display: c.opacity > 0.02 ? undefined : 'none' }}>
        {card.round ? <g className="inner portrait"><Face_ d={disc(0, 0, card.w / 2)} />{src ? <image {...picture(src, d, m)} x={x + 1.5} y={y + 1.5} width={card.w - 3} height={card.h - 3} preserveAspectRatio="xMidYMid slice" clipPath="circle()" /> : <Words l={inRound(names[i]!, card.w, 12)} />}<circle className="rim" r={card.w / 2 - (m.front ?? 1.6) / 2} {...(m.front && { style: { '--front-w': `${m.front}px`, opacity: 1 } as CSSProperties })} /></g> : <g className="inner"><Face_ d={rounded(x, y, card.w, card.h, 4)} />
          {pictures && (src ? <image {...picture(src, d, m)} x={x + 2} y={y + 2} width={card.w - 4} height={deep} preserveAspectRatio="xMidYMid slice" clipPath="inset(0 round 2.6px)" /> : <path className="empty" d={rounded(x + 2, y + 2, card.w - 4, deep, 2.6)} />)}
          <Words l={l} y={pictures ? card.h / 2 - 6 - (rows - 1) * 4.5 : 0} /></g>}<rect className="hit" {...(card.round && { rx: card.w / 2 })} x={x} y={y} width={card.w} height={card.h} /></g>; })}
    {n > 1 && n <= MOST_DOTS && !card.round && m.items.map((s, i) => <circle key={s} className={`dot ${i === Math.round(at0) % n ? 'on' : ''}`} r={1.25} {...(({ x, y }) => ({ cx: x, cy: y }))(at(dots, mid + (i - (n - 1) / 2) * 5 * INNER / dots))} />)}
  </Skin>;
}
const carouselFace: Face = {
  Draw: Carousel,
  paint(e, t, values) {
    const to = pos(t, values), all = more<MenuMore>(t).items, n = all.length, items = all.join('\n'), had = glides.get(e), /* Another list: the card in front stays where it is, and does not travel to its new number. */ was = had?.items === items ? had.at : to, d = wrapped(to - was, n), now = Math.abs(d) < 0.002 ? to : was + d * 0.3;
    // At rest nothing is written: a page that stands still costs nothing.
    if (had && now === was && e.dataset.laid === f(now)) return;
    glides.set(e, { at: now, items }); e.dataset.laid = f(now); layCards(e, t, now);
  },
  // The card in front is chosen by a tap; one beside it comes to the front.
  down: g => { const s = g.part; if (s && more<MenuMore>(g.t).listed && free(g, s)) return { up: (_, now) => { if (now !== s) return; if (s === frontOf(g)) g.press('Tapped'); else if (g.t.channel !== undefined) send(g, s); else g.keep(s); } }; const front = g.t.channel === undefined || s === frontOf(g); return s ? { up: (_, now) => { if (now !== s) return; if (front) g.press(s); else send(g, s); } } : null; },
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
const stepAt = (t: Thing, values: Values | undefined) => clamp(part(num(values?.Value, t.min), t) * (more<StepsMore>(t).steps - 1) + caught(num(values?.Between)), 0, more<StepsMore>(t).steps - 1);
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

/** At an end it gives way under the hand by a few degrees: nobody turns on and thinks it is broken. */
const SOFT = 7;
const timeAt = (t: Thing, v: number, over = 0) => { const m = more<TimeMore>(t); return m.from + part(v, t) * (m.to - m.from) + over * SOFT; };
const timeRead = (t: Thing, values: Values | undefined) => (typeof values?.Reads === 'string' && values.Reads.trim() ? values.Reads : shownValue(num(values?.Value, t.min), t));
const PLAY = 'M-3.4 -4.6v9.2l8 -4.6z', PAUSE = 'M-4 -4.4h2.8v8.8h-2.8zM1.2 -4.4h2.8v8.8h-2.8z';
/** The words of a mark light up when the line stands on it. */
const onMark = (t: Thing, i: number, v: number) => Math.abs(more<TimeMore>(t).marks[i]!.at - v) < 1e-6 * (t.max! - t.min!);
function TimeRing(p: DrawProps) {
  const { t } = p, m = more<TimeMore>(t), r = arcTrack(t), v = num(p.values?.Value, t.min), a = timeAt(t, v), { plate, labels } = timeWords(m, r), { x, y } = plate, off = m.plays ? (SIGN_MM + 3) / 2 : 0;
  return <Skin p={p} name="time"><path className="hit ring" d={arc(r, m.from - 7, m.to + 7)} strokeWidth={RING_HALF * 2} /><Rail d={arc(r, m.from, m.to)} /><path className="fill" d={arc(r, m.from, a)} />
    {m.marks.map((k, i) => { const q = at(r, timeAt(t, k.at)), l = labels.find(l => l.i === i); return <g key={i} data-part={`${i}`} className={`item mark ${onMark(t, i, v) ? 'chosen' : ''}`}><circle className={`tick ${k.at <= v ? 'on' : ''}`} cx={q.x} cy={q.y} r={2.7} />
      {l && <><path className="plate" d={rounded(l.box.x - l.box.w / 2, l.box.y - l.box.h / 2, l.box.w, l.box.h, 3)} /><Words l={k} x={l.box.x} y={l.box.y} /><rect className="hit" x={l.box.x - l.box.w / 2} y={l.box.y - l.box.h / 2} width={l.box.w} height={l.box.h} /></>}<circle className="hit" cx={q.x} cy={q.y} r={RING_HALF} /></g>; })}
    <Knob p={at(r, a)} />
    <g {...(m.plays && { 'data-part': 'Play', className: 'item' })}><path className="tag" d={rounded(x - plate.w / 2, y - plate.h / 2, plate.w, plate.h, 3)} /><Words className="own" l={{ lines: t.lines, size: t.letters }} x={x} y={y - 7} />
      {m.plays && <g transform={move({ x: x - plate.w / 2 + PLATE.x + 1 + SIGN_MM / 2, y: y + 6 })}><path className="playsign" d={p.values?.Playing === true ? PAUSE : PLAY} /></g>}
      <text className="words own val" textAnchor="middle" x={x + off} y={y + 6 + 0.355 * ARC_VALUE} fontSize={ARC_VALUE}>{timeRead(t, p.values)}</text>{m.plays && <rect className="hit" x={x - plate.w / 2} y={y - plate.h / 2} width={plate.w} height={plate.h} />}</g></Skin>;
}
const timeFace: Face = {
  Draw: TimeRing,
  paint(e, t, values) {
    const m = more<TimeMore>(t), r = arcTrack(t), v = num(values.Value, t.min), a = timeAt(t, v, num(values.Between)); put(e, '.fill', 'd', arc(r, m.from, a)); put(e, '.knob', 'transform', move(at(r, a))); put(e, '.playsign', 'd', values.Playing === true ? PAUSE : PLAY); write(e, '.val', timeRead(t, values));
    e.querySelectorAll('.mark').forEach((g, i) => { if (!m.marks[i]) return; g.classList.toggle('chosen', onMark(t, i, v)); g.querySelector('.tick')?.classList.toggle('on', m.marks[i]!.at <= v); });
  },
  // A tap on the plate lets it run or stops it, a tap on a mark goes there, a finger that slides takes the knob along.
  down(g) {
    const { t, part: first } = g, { from, to, marks } = more<TimeMore>(t), { channel } = t;
    if (first === 'Play') return { up: (_, now) => { if (now === 'Play') g.keep('Play'); } };
    if (channel === undefined) return null;
    const hold = g.grip(channel, t.min!, t.max!); let gone = 0;
    return { keeps: true, move: (now, was) => { const by = turned(was, now); gone += Math.abs(by); if (gone > 5) hold.turn(by / (to - from)); }, up: () => { const to = first === '' || gone > 5 ? undefined : marks[Number(first)]; if (to) { hold.leave(); g.set(channel, to.at); } else hold.drop(); }, cancel: hold.drop };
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
  return <Skin p={p} name="card" look={m.look}><Face_ d={rounded(x0, y, t.w, t.h, 5)} />
    {m.picture > 0 && (src ? <image href={src} x={x0 + 2} y={y + 2} width={m.picture - 2} height={t.h - 4} preserveAspectRatio="xMidYMid slice" clipPath="inset(0 round 3.4px)" /> : <path className="empty" d={rounded(x0 + 2, y + 2, m.picture - 2, t.h - 4, 3.4)} />)}
    <Words {...side} l={m.title} y={top + high / 2} />{m.body && <Words {...side} className="quiet read" line={1.3} l={m.body} y={top + high + 2.5 + m.body.lines.length * m.body.size * 1.3 / 2} />}</Skin>;
}
function ArcLabel(p: DrawProps) {
  const { t } = p, { back } = more<ArcTextMore>(t), a = t.arc!, r = t.w / 2 + (back ? 0.355 : -0.355) * t.letters, half = (textWidth(t.lines[0]!, t.letters) / 2 + 1) / (t.w / 2) * 180 / Math.PI, id = `arcl-${t.node}-${Math.round(t.w)}-${Math.round(a.mid)}`;
  return <Skin p={p} name="arclabel"><path className="tagline outer" strokeWidth={t.letters * 1.24 + 1.2} d={arc(t.w / 2, a.mid - half, a.mid + half)} /><path className="tagline" strokeWidth={t.letters * 1.24} d={arc(t.w / 2, a.mid - half, a.mid + half)} /><path id={id} fill="none" d={(back ? arcBack : arc)(r, a.mid - a.span / 2 - 6, a.mid + a.span / 2 + 6)} /><text className="words own tinted" fontSize={t.letters} textAnchor="middle"><textPath href={`#${id}`} startOffset="50%">{t.lines[0]}</textPath></text></Skin>;
}

export const WIDGET_FACES: Record<string, Face> = {
  radial: { Draw: Radial, paint: lit, down: choose }, buttons: { Draw: Buttons, paint: turnRing, down: choose }, carousel: carouselFace,
  arc: arcFace, steps: stepFace, time: timeFace, toggle: toggleFace, pad: padFace,
  gauge: meterFace('gauge', gauge), countdown: meterFace('countdown', left), badges: Badges, card: { Draw: Card }, arclabel: { Draw: ArcLabel },
};
