// Every node of the shelf 2D, as it comes, with lists, and with others. Then three small patches that are something.
import type { Value } from '@artlux/ix-contracts';
import { n, range, rgb, type Case, type Node } from './kit.ts';

export const p = (x: number, y: number) => ({ x, y });
/** A Transform (SRT) of the plane, as the graph gives it: turned clockwise, in degrees. */
export const srt = (x = 0, y = 0, turn = 0, sx = 1, sy = sx) => { const a = turn * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); return { kind: 'transform' as const, m: [c * sx, 0, s * sx, 0, 0, 1, 0, 0, -s * sy, 0, c * sy, 0, x, 0, y, 1] }; };
export const sheet = (layers: Node | Node[], more: Record<string, Value> = {}) => n('renderer-2d', { Layers: Array.isArray(layers) ? layers : [layers], Width: 960, Height: 540, Background: rgb('#101318'), Transparent: false, ...more });
export const fill = (c: string | string[], o: Value = 1) => n('fill-paint', { Colour: Array.isArray(c) ? c.map(rgb) : rgb(c), Opacity: o });
export const stroke = (c: string | string[], w: Value = 6, more: Record<string, Value> = {}) => n('stroke', { Colour: Array.isArray(c) ? c.map(rgb) : rgb(c), Width: w, ...more });
export const hue = (i: number, many: number, l = 0.62) => { const f = (k: number) => { const x = (k + i / many * 12) % 12; return l - 0.75 * Math.min(l, 1 - l) * Math.max(-1, Math.min(x - 3, 9 - x, 1)); }; return { r: f(0), g: f(8), b: f(4) }; };
const rainbow = (many: number) => n('fill-paint', { Colour: Array.from({ length: many }, (_, i) => hue(i, many)) }), row = (many: number, wide = 1400, y = 0) => range(many, -wide / 2, wide / 2).map(x => p(x, y));
const card = (c: string, t: string) => sheet([n('circle', { Radius: 420, Paint: [fill(c)] }), n('text-2d', { Text: t, Size: 200 })], { Background: rgb('#e8e2d4') });
const heart = 'M0 90 C-160 -20 -90 -130 0 -50 C90 -130 160 -20 0 90 Z';

export const poster = (t = 0): Node => {
  const sun = n('gradient-paint', { From: rgb('#ffd27a'), To: rgb('#f2542d'), Angle: 90 }), far = range(9, 0, 8);
  return n('renderer-2d', { Width: 864, Height: 1080, Transparent: false, Background: rgb('#12263a'), Layers: [
    n('circle', { At: p(0, -120), Radius: 250, Paint: [n('soft', { Paint: sun, Glow: 40 })] }),
    n('mask-2d', { Layers: [n('rectangle', { At: far.map(i => p(0, -20 + i * 28)), Width: 700, Height: far.map(i => 3 + i * 2.4), Paint: [fill('#12263a')] })], Mask: n('circle', { At: p(0, -120), Radius: 252 }) }),
    n('path', { 'SVG Path': 'M-420 170 C-260 90 -160 220 0 160 S260 90 420 170 V520 H-420 Z', Paint: [fill('#0b1826')] }),
    n('text-2d', { Text: 'LONG\nSUMMER', At: p(-345, 265), Size: 84, Align: 'Left', Bold: true, Paint: [fill('#fff4e0')] }),
    n('text-2d', { Text: 'Música, été, Straße, žízeň: words from everywhere, on a line that breaks by itself.', At: p(-342, 430), Size: 16, Break: 440, Align: 'Left', Paint: [fill('#ffd27a')] }),
    n('star', { At: p(290, 410), Radius: 74, Inside: 0.8, Spikes: 14, Paint: [fill('#f2542d')] }), n('text-2d', { Text: 'FREE', Transform: srt(290, 410, -12 + t / 50), Size: 27, Bold: true }),
  ] });
};
export const dial = (hours = 10.15, seconds = 37): Node => {
  const ticks = Array.from({ length: 60 }, (_, i) => srt(0, 0, i * 6)), twelve = Array.from({ length: 12 }, (_, i) => i + 1), at = (i: number, r: number) => p(Math.sin(i / 12 * Math.PI * 2) * r, -Math.cos(i / 12 * Math.PI * 2) * r);
  return sheet([
    n('circle', { Radius: 440, Paint: [n('soft', { Paint: fill('#f7f3ea'), Shadow: 25, 'Shadow At': p(0, 18) }), stroke('#24303c', 14)] }),
    n('line', { Transform: ticks, From: p(0, -415), To: ticks.map((_, i) => p(0, i % 5 ? -398 : -375)), Paint: [stroke('#24303c', ticks.map((_, i) => i % 5 ? 3 : 8), { Ends: 'Flat' })] }),
    n('text-2d', { Text: twelve.map(String), At: twelve.map(i => at(i, 318)), Size: 50, Paint: [fill('#24303c')] }),
    n('arc', { Radius: 210, Inside: 196, From: 0, To: seconds / 60, Paint: [fill('#e4572e')] }),
    n('line', { From: p(0, 40), To: [p(0, -220), p(0, -340)], Transform: [srt(0, 0, hours * 30), srt(0, 0, hours % 1 * 360)], Paint: [stroke('#24303c', [20, 12])] }),
    n('line', { From: p(0, 70), To: p(0, -370), Transform: srt(0, 0, seconds * 6), Paint: [stroke('#e4572e', 5)] }), n('circle', { Radius: 16, Paint: [fill('#e4572e')] }),
  ], { Background: rgb('#3b6ea5') });
};
/** Two thousand dots on a spiral that turns: the numbers that a LinearSpread, an LFO and some maths nodes would give. */
export const swarm = (t = 0, many = 2000): Node => sheet([n('points', { Points: Array.from({ length: many }, (_, i) => { const a = i * 2.399963 + t / 4000, r = 11 * Math.sqrt(i) * (1 + 0.08 * Math.sin(t / 700 + i / 90)); return p(r * Math.cos(a) * 1.6, r * Math.sin(a)); }), Size: Array.from({ length: many }, (_, i) => 6 + 9 * (0.5 + 0.5 * Math.sin(t / 500 + i / 40))), Paint: [n('fill-paint', { Colour: Array.from({ length: 300 }, (_, i) => hue(i, 300)), Opacity: 0.9 })] })]);

export const cases = (): Case[] => [
  ...(['rectangle', 'circle', 'arc', 'line', 'polygon', 'star', 'points', 'path', 'text-2d'] as const).map(u => ({ name: `2D ${u}: as it comes`, of: sheet(n(u)) })),
  { name: 'Rectangle: lists', of: sheet(n('rectangle', { At: row(8), Width: range(8, 60, 170), Height: range(8, 400, 80), Round: range(8, 0, 60), Paint: [rainbow(8), stroke('#ffffff', 5)] })) },
  { name: 'Circle: lists', of: sheet(n('circle', { At: row(9), Radius: range(9, 20, 150), Paint: [fill(['#ff5964', '#ffe74c', '#35a7ff'], range(9, 0.3, 1)), stroke('#ffffff', range(9, 1, 14))] })) },
  { name: 'Arc: gauge, pie, slices', of: sheet([n('arc', { At: p(-500, 0), To: 0.72, Paint: [n('gradient-paint', { From: rgb('#35a7ff'), To: rgb('#ff5964'), Kind: 'Around' })] }), n('arc', { Inside: 0, From: [0, 0.3, 0.5], To: [0.29, 0.49, 0.99], Paint: [fill(['#ff5964', '#ffe74c', '#35a7ff'])] }), n('arc', { At: p(500, 0), Radius: range(6, 80, 240), Inside: range(6, 62, 222), From: range(6, 0, 0.5), To: range(6, 0.6, 1.3), Paint: [rainbow(6)] })]) },
  { name: 'Line: ends, dash, widths', of: sheet([n('line', { From: range(7, -380, -80).map(y => p(-700, y)), To: range(7, -380, -80).map(y => p(700, y)), Paint: [stroke('#ffffff', range(7, 1, 30))] }), n('line', { From: p(-700, 60), To: p(700, 60), Paint: [stroke('#ffe74c', 24, { Dash: 60 })] }), n('line', { From: p(-700, 140), To: p(700, 140), Paint: [stroke('#35a7ff', 24, { Dash: 60, Ends: 'Flat' })] }), n('line', { From: p(-700, 220), To: p(700, 220), Paint: [stroke('#ff5964', 24, { Dash: 24 })] }), n('line', { From: p(-700, 340), To: p(700, 340), Paint: [stroke('#ffffff', 40)] }), n('line', { From: p(-700, 340), To: p(700, 340), Paint: [stroke('#101318', 4)] })]) },
  { name: 'Polygon: smooth, open', of: sheet([...[0, 0.5, 1].map((s, i) => n('polygon', { Points: [p(-160, 120), p(-80, -140), p(60, 40), p(160, -120), p(130, 160)], Smooth: s, Transform: srt(-520 + i * 520, -200), Paint: [fill('#2f6690'), stroke('#ffffff', 6)] })), n('polygon', { Points: range(60, -760, 760).map(x => p(x, 260 + 90 * Math.sin(x / 60) * Math.cos(x / 300))), Closed: false, Smooth: 1, Paint: [stroke('#ffe74c', 8)] })]) },
  { name: 'Star: Inside, a list', of: sheet(n('star', { At: row(5), Radius: 130, Inside: [1, 0.3, 0.5, 0.7, 0.9], Spikes: 6, Paint: [rainbow(5), stroke('#ffffff', 5)] })) },
  { name: 'Star: 3 spikes, Flat', of: sheet([n('star', { At: p(-400, 40), Radius: 300, Inside: 1, Spikes: 3 }), n('star', { At: p(300, 0), Radius: 300, Paint: [stroke('#ffe74c', 24, { Ends: 'Flat' })] })]) },
  { name: 'Points: square, stroke', of: sheet(n('points', { Points: range(9, -4, 4).flatMap(y => range(15, -7, 7).map(x => p(x * 100, y * 100))), Size: range(135, 10, 80), Shape: 'Square', Paint: [rainbow(30), stroke('#ffffff', 2)] })) },
  { name: 'Path: Part, SVG arcs', of: sheet([n('path', { 'SVG Path': heart, Transform: srt(-500, 0, 0, 2.4), Paint: [fill('#ff5964')] }), n('path', { 'SVG Path': heart, Part: 0.6, Transform: srt(0, 0, 0, 2.4), Paint: [stroke('#ff5964', 8)] }), n('path', { 'SVG Path': 'M-100,0a100 100 0 1 1 200 0 100,100 0 01-200 0zm50-10h100v20h-100z', Transform: srt(500, 0, 0, 2), Paint: [stroke('#35a7ff', 6)] })]) },
  { name: 'Path: bad', of: sheet(n('path', { 'SVG Path': 'M0 0 L10' })) },
  { name: 'Text: align, break, accents', of: sheet([n('line', { From: p(-780, -500), To: p(-780, 500), Paint: [stroke('#555555', 2)] }), n('text-2d', { Text: 'Où êtes-vous, Ángström?\nÇa va, žluťoučký kůň.', At: p(-780, -330), Size: 56, Align: 'Left' }), n('text-2d', { Text: 'Long words break at the width that Break says, and an extraordinarilylongoneiscutwhereithastobe.', At: p(-780, 100), Size: 40, Break: 700, Align: 'Left', Paint: [fill('#ffe74c')] }), n('text-2d', { Text: 'to the\nright', At: p(800, 50), Size: 64, Align: 'Right', Italic: true }), n('text-2d', { Text: 'middle', At: p(400, 330), Size: 120, Bold: true, Paint: [n('gradient-paint', { From: rgb('#ffe74c'), To: rgb('#ff5964'), Angle: 90 }), stroke('#ffffff', 3)] })]) },
  { name: 'QRCode: black, blue, small, turned', of: sheet([n('qr-code', { At: p(-500, 0), Size: 700 }), n('qr-code', { Text: 'https://example.org/visite?salle=3', At: p(300, -200), Size: 400, Paint: [fill('#14306e')] }), n('qr-code', { Text: ['A', 'B'], At: [p(150, 300), p(300, 300)], Size: 120 }), n('qr-code', { At: p(600, 250), Size: 300, Transform: srt(0, 0, 10) })]) },
  { name: 'Text: lists', of: sheet(n('text-2d', { Text: ['one', 'two', 'three', 'four', 'five'], Size: range(5, 28, 90), Transform: range(5, -30, 30).map((a, i) => srt(-600 + i * 300, 0, a)), Paint: [rainbow(5)] })) },
  { name: 'Text: small, sharp', of: sheet(range(9, 0, 8).map(i => n('text-2d', { Text: 'Hamburgefonstiv 0123456789, small letters stay sharp', At: p(-800, -440 + i * 20 + i * i * 10), Size: 11 + i * 3, Align: 'Left' }))) },
  { name: 'Text: a font that is not there', of: sheet(n('text-2d', { Text: 'another font', Font: 'No Such Font' })) },
  { name: 'Text: Georgia', of: sheet(n('text-2d', { Text: 'Georgia', Font: 'Georgia', Size: 180 })) },
  { name: 'DrawPicture', of: sheet([n('draw-picture', { Picture: card('#2f6690', 'Aa'), Height: 900 })]) },
  { name: 'DrawPicture: 40, words over', of: sheet((() => { const a = card('#2f6690', 'Aa'), at = range(5, -380, 380).flatMap(y => range(8, -760, 760).map(x => p(x, y))); return [n('draw-picture', { Picture: a, At: at, Height: range(40, 40, 170), Opacity: range(40, 0.3, 1), Transform: srt(0, 0, -4) }), n('text-2d', { Text: 'OVER', Size: 220, Bold: true, Paint: [n('soft', { Paint: fill('#ffe74c'), Shadow: 14 })] }), n('draw-picture', { Picture: a, At: p(500, 200), Height: 300, Transform: srt(0, 0, 20) })]; })()) },
  { name: 'Group: cards, a list', of: sheet(n('group-2d', { Transform: range(7, -3, 3).map(i => srt(i * 220, Math.abs(i) * 40, i * 9)), Layers: [n('rectangle', { Width: 260, Height: 380, Round: 24, Paint: [n('soft', { Paint: rainbow(7), Shadow: 16 })] }), n('draw-picture', { Picture: card('#e4572e', '7'), Height: 130, At: p(0, -80) }), n('text-2d', { Text: 'card', At: p(0, 90), Size: 40 })] })) },
  { name: 'Group: opacity as one', of: sheet([n('rectangle', { Width: 1500, Height: 60 }), ...[false, true].map((one, i) => n('group-2d', { Transform: srt(-400 + i * 800), Opacity: one ? 0.5 : 1, Layers: [n('circle', { At: [p(-90, 0), p(90, 0)], Radius: 180, Paint: [fill(['#ff5964', '#35a7ff'], one ? 1 : 0.5)] })] }))]) },
  { name: 'Group: mixes', of: sheet(['Over', 'Add', 'Multiply', 'Screen', 'Difference'].flatMap((m, i) => [n('circle', { At: p(-700 + i * 350, -60), Radius: 130, Paint: [fill('#e0903a')] }), n('group-2d', { Mix: m, Transform: srt(-700 + i * 350, 60), Layers: [n('circle', { Radius: 130, Paint: [fill('#3a7de0')] })] }), n('text-2d', { Text: m, At: p(-700 + i * 350, 330), Size: 40 })])) },
  { name: 'Mask, Invert', of: sheet([false, true].map((v, i) => n('group-2d', { Transform: srt(-430 + i * 860), Layers: [n('mask-2d', { Invert: v, Mask: n('text-2d', { Text: 'MASK', Size: 190, Bold: true }), Layers: [n('rectangle', { At: range(12, -370, 370).map(x => p(x, 0)), Width: 64, Height: 420, Paint: [rainbow(12)] })] })] }))) },
  { name: 'Gradients', of: sheet((['Linear', 'Radial', 'Around'] as const).flatMap((k, i) => [n('rectangle', { At: p(-560 + i * 560, -220), Width: 460, Height: 340, Paint: [n('gradient-paint', { From: rgb('#ffe74c'), To: rgb('#6a1b9a'), Kind: k, Angle: 30 })] }), n('circle', { At: p(-560 + i * 560, 230), Radius: 180, Paint: [n('gradient-paint', { From: rgb('#ffe74c'), To: rgb('#6a1b9a'), Kind: k })] })])) },
  { name: 'Soft: blur, glow, shadow, all', of: sheet([n('star', { At: p(-630, 0), Radius: 160, Paint: [n('soft', { Paint: fill('#ffe74c'), Blur: 12 })] }), n('text-2d', { Text: 'neon', At: p(-190, 0), Size: 130, Paint: [n('soft', { Paint: stroke('#ff4fd8', 6), Glow: 24 })] }), n('rectangle', { At: p(270, 0), Paint: [n('soft', { Paint: fill('#35a7ff'), Shadow: 16, 'Shadow At': p(24, 24) })] }), n('circle', { At: p(680, 0), Paint: [n('soft', { Paint: n('gradient-paint', { From: rgb('#ffffff'), To: rgb('#ff5964'), Kind: 'Radial' }), Blur: 4, Glow: 30, Shadow: 20, 'Shadow At': p(0, 60) })] })], { Background: rgb('#46525e') }) },
  { name: 'Scale makes lines wider', of: sheet(n('circle', { Radius: 60, Transform: [srt(-600, 0, 0, 1), srt(-250, 0, 0, 2.5), srt(350, 0, 20, 5, 2)], Paint: [stroke('#ffffff', 8)] })) },
  { name: 'Touchable, transparent', of: sheet(n('touch-2d', { Layers: [n('rectangle', { At: row(5, 1200), Paint: [rainbow(5)] })] }), { Transparent: true }) },
  { name: 'Patch: poster', of: poster(0) }, { name: 'Patch: dial', of: dial() }, { name: 'Patch: 2,000 dots', of: swarm(900) },
];
