import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MAX_SVG, partOf, readSvg, svgText, type SvgGroup, type SvgShape, type SvgThing } from '../src/svg.ts';
/** Processor time of this process, in ms: what others do on the PC does not count, slow code does. */
const cpu = () => { const u = process.cpuUsage(); return (u.user + u.system) / 1000; };

const doc = (inner: string, at = 'viewBox="0 0 100 100"') => `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" ${at}>${inner}</svg>`;
const flat = (g: SvgThing): SvgShape[] => (g.is === 'shape' ? [g] : g.kids.flatMap(flat));
const hex = (s: SvgShape, of: 'fill' | 'stroke' = 'fill') => { const p = s[of]; return p && 'colour' in p ? [p.colour.r, p.colour.g, p.colour.b].map(v => Math.round(v * 255).toString(16).padStart(2, '0')).join('') : p ? 'gradient' : 'none'; };
/** Where a point of a shape lies in the drawing. */
const put = (s: SvgShape, x: number, y: number) => [s.m[0] * x + s.m[2] * y + s.m[4], s.m[1] * x + s.m[3] * y + s.m[5]].map(v => Math.round(v * 1000) / 1000 + 0);

test('the middle of the drawing is 0, 0, and a viewBox is stretched to its size', () => {
  const a = readSvg(doc('<rect id="a" x="0" y="0" width="100" height="50"/>', 'viewBox="0 0 100 100" width="50mm" height="50mm"')), s = flat(a.root)[0]!;
  assert.equal(Math.round(a.width * 100) / 100, 188.98); assert.deepEqual(put(s, 50, 50), [0, 0]); assert.deepEqual(put(s, 0, 0).map(Math.round), [-94, -94]);
  assert.deepEqual([readSvg(doc('<path d="M0 0h10"/>', 'width="20" height="10"')).width, readSvg(doc('<path d="M0 0h10"/>', 'viewBox="0 0 30 40" width="60"')).height], [20, 80]);
  const free = readSvg(doc('<rect x="100" y="100" width="40" height="20"/>', '')); assert.deepEqual([free.width, free.height, ...put(flat(free.root)[0]!, 120, 110)], [40, 20, 0, 0]);
});
test('the ways of the drawing programs to say a colour', () => {
  const of = (inner: string, d = 'd="M0 0H10V10Z"') => flat(readSvg(doc(inner.replaceAll('@', d))).root).map(s => `${hex(s)}/${hex(s, 'stroke')}`);
  assert.deepEqual(of('<path @/><path @ fill="none" stroke="#f00"/><path @ style="fill:#0f0;stroke:none" fill="red"/>'), ['000000/none', 'none/ff0000', '00ff00/none']);
  // Illustrator: classes. Weight, order, the letter case of names.
  assert.deepEqual(of('<defs><style>.cls-1{fill:#123456;}.cls-1,.cls-2{stroke:rgb(255, 0, 0)}path.cls-2{fill:hsl(120 100% 50%)}#x{fill:Gold}/* no */ @media print{path{fill:red}} rect{fill:blue}</style></defs><path class="cls-1" @/><path class="cls-1 cls-2" @/><path id="x" class="cls-2" @ fill="red"/>'), ['123456/ff0000', '00ff00/ff0000', 'ffd700/ff0000']);
  assert.deepEqual(of('<g fill="red" color="#00f"><path @/><path @ fill="currentColor"/><g style="fill:inherit"><path @ stroke="currentColor"/></g></g>'), ['ff0000/none', '0000ff/none', 'ff0000/0000ff']);
  assert.deepEqual(of('<style><![CDATA[ .a{fill:rgba(255,255,255,.5)} ]]></style><path class="a" @/>'), ['ffffff/none']);
});
test('groups, moves, units, all the shapes', () => {
  const a = readSvg(doc('<g transform="translate(10,20) rotate(90)"><g transform="scale(2)"><circle cx="1" cy="0" r="3"/></g></g><ellipse rx="4" cx="5" cy="5" ry="2"/><rect width="10" height="10" rx="2"/><line x2="9" stroke="red"/><polyline points="0,0 5,5 9 0"/><polygon points="0,0 5,5 9 0"/><circle r="0"/><rect width="0" height="4"/>')), s = flat(a.root);
  assert.equal(s.length, 6); assert.deepEqual(put(s[0]!, 1, 0), [-40, -28]); assert.deepEqual([s[4]!.outline[0]!.closed, s[5]!.outline[0]!.closed, s[3]!.fill], [false, true, null]);
  assert.deepEqual(put(flat(readSvg(doc('<path transform="matrix(1 0 0 1 5 6),scale(2)" d="M1 1h1"/>')).root)[0]!, 1, 1), [-43, -42]);
});
test('use, symbol and things in things: but never without end', () => {
  const a = readSvg(doc('<defs><g id="leaf"><path d="M0 0h1v1z"/></g><symbol id="sign" viewBox="0 0 10 10"><rect width="10" height="10"/></symbol></defs><use href="#leaf" x="5"/><use xlink:href="#leaf" fill="red" transform="scale(3)"/><use href="#sign" x="10" width="20" height="20"/>')), s = flat(a.root);
  assert.deepEqual(s.map(x => hex(x)), ['000000', 'ff0000', '000000']); assert.deepEqual(put(s[0]!, 0, 0), [-45, -50]); assert.deepEqual(put(s[2]!, 10, 10), [-20, -30]);
  assert.equal(flat(readSvg(doc('<g id="a"><path d="M0 0h1"/><use href="#a"/></g>')).root).length, 1 + 1);
  const bomb = `<g id="l0"><path d="M0 0h1"/></g>${Array.from({ length: 19 }, (_, i) => `<g id="l${i + 1}">${`<use href="#l${i}"/>`.repeat(10)}</g>`).join('')}`, t = cpu();
  assert.throws(() => readSvg(doc(bomb)), /Make it simpler|too often/); assert.ok(cpu() - t < 3000);
});
test('an entity bomb does nothing, a link goes nowhere, a script is only named', () => {
  const lol = `<!DOCTYPE svg [<!ENTITY a "aaaaaaaaaa"><!ENTITY b "&a;&a;&a;&a;&a;&a;"><!ENTITY x SYSTEM "file:///c:/secret.txt">]>`;
  const a = readSvg(lol + doc('<title>&b;&x;</title><g id="A &amp; B&#x21;"><path d="M0 0h5"/></g><script>alert(1)</script><use href="other.svg#x"/><image id="photo" href="http://example.com/a.png"/><path d="M0 0h5" onclick="alert(1)"/>'));
  assert.deepEqual(a.names, ['A & B!']); assert.equal(flat(a.root).length, 2);
  assert.ok(a.cannot.some(c => c.startsWith('scripts')) && a.cannot.some(c => /things from other files/.test(c)) && a.cannot.some(c => c === 'pictures in the file: "photo", take ImageFile and DrawPicture for them'), a.cannot.join('\n'));
});
test('gradients: from one another, in shares of the shape or in units', () => {
  const a = readSvg(doc('<defs><linearGradient id="s"><stop offset="0" stop-color="red"/><stop offset="100%" style="stop-color:#00f;stop-opacity:.5"/></linearGradient><linearGradient id="g" xlink:href="#s" gradientUnits="userSpaceOnUse" x1="10" y1="0" x2="20" y2="0" gradientTransform="translate(1 2)"/><radialGradient id="r" href="#s" fx="2"/><linearGradient id="one"><stop stop-color="lime"/></linearGradient><linearGradient id="none"/><pattern id="p"/></defs><rect width="10" height="20" fill="url(#g)"/><rect width="10" height="20" fill="url(\'#r\')"/><rect width="10" height="20" fill="url(#one)"/><rect width="10" height="20" fill="url(#none)" stroke="red"/><rect id="cloth" width="10" height="20" fill="url(#p) blue"/>')), s = flat(a.root), g = s[0]!.fill as any, r = s[1]!.fill as any;
  assert.deepEqual([g.line, g.m, g.stops.map((x: any) => [x.at, x.opacity])], [[10, 0, 20, 0], [1, 0, 0, 1, 1, 2], [[0, 1], [1, 0.5]]]);
  assert.deepEqual(r.m, [10, 0, 0, 20, 0, 0]); assert.ok(r.ring[0] < 1 && r.ring[0] > 0.98); assert.deepEqual([hex(s[2]!), hex(s[3]!), hex(s[4]!)], ['00ff00', 'none', '0000ff']); assert.deepEqual(a.cannot, ['patterns: "cloth"']);
});
test('names: what a person wrote, not what the program counted', () => {
  const n = (inner: string) => readSvg(doc(inner.replaceAll('@', '<path d="M0 0h5"/>'))).names;
  assert.deepEqual(n('<g inkscape:label="The roof" id="g123">@</g><g id="path99">@</g><g id="big_x20_door">@</g><g serif:id="Left wall" id="Left-wall">@</g>'), ['The roof', 'big door', 'Left wall']);
  assert.deepEqual(n('<g id="g1">@</g><path id="path7" d="M0 0h5"/>'), ['g1', 'path7']);
  const a = readSvg(doc('<g transform="translate(5 0)" opacity=".5"><g id="Wheel">@</g><path id="Door" d="M0 0h5"/></g><g id="wheel"/>'.replace('@', '<path d="M0 0h5"/>'))), p = partOf(a.root, ' wheel ')!;
  assert.equal(flat(p).length, 1); assert.equal((p.kids[0] as SvgGroup).opacity, 0.5); assert.deepEqual(put(flat(p)[0]!, 0, 0), [-45, -50]); assert.equal(partOf(a.root, 'nothing'), null);
});
test('clips and masks', () => {
  const a = readSvg(doc('<defs><clipPath id="c"><rect width="5" height="5"/><use href="#k"/></clipPath><path id="k" d="M0 0h9v9z"/><mask id="m" style="mask-type:alpha"><rect id="secret" width="5" height="5" fill="#fff"/></mask></defs><g clip-path="url(#c)" id="Window"><path d="M0 0h50v50z"/></g><path mask="url(#m)" d="M0 0h50v50z"/>')), [g, m] = a.root.kids as SvgGroup[];
  assert.equal(g!.clip![0]!.length, 2); assert.equal(m!.mask!.by, 'alpha'); assert.equal(m!.mask!.group.kids.length, 1); assert.deepEqual(a.names, ['Window']); assert.deepEqual(a.cannot, []);
});
test('what is not drawn is said by its name', () => {
  const a = readSvg(doc('<text id="Title">Hi</text><text>there</text><g id="Glow" filter="url(#f)"><path d="M0 0h5" style="mix-blend-mode:multiply"/></g><foreignObject/><path id="bad" d="M0 0 L nonsense"/><path d="M0 0h5" stroke="red" marker-end="url(#a)"/><style>g path{fill:red}@import url(http://example.com/a.css);</style>'));
  assert.deepEqual(a.cannot.sort(), ['arrow heads and other marks on lines', 'filter effects: "Glow", the things are there, without the effect', 'parts of a web page', 'paths with a mistake: "bad"', 'styles for things inside of others', 'styles from another file', 'text (2 times): "Title", turn it into paths in the drawing program', 'ways to mix colours (blend modes)']);
});
test('no drawing, or only half of one', () => {
  for (const t of ['', 'hello', '<html><body/></html>', '{"a":1}', '<', '< >', '</svg>']) assert.throws(() => readSvg(t), /no SVG|not complete/, t);
  for (const t of ['<svg><g>', '<svg viewBox="0 0 1', '<svg><!-- ', '<svg><path d="M0 0"', '<svg><style>a{']) assert.throws(() => readSvg(t), /not complete/, t);
  assert.throws(() => readSvg(`<svg>${'<g>'.repeat(500)}`), /too many groups/); assert.throws(() => readSvg(' '.repeat(MAX_SVG + 1)), /too large/);
  assert.deepEqual(flat(readSvg('<svg/>').root), []);
  assert.deepEqual(readSvg(`<?xml version="1.0"?>\n<!-- a > b -->\n<s:svg xmlns:s="x" viewBox="0 0 9 9"><s:g id="In"><s:path d="M0 0h5"/></s:g></s:svg>`).names, ['In']);
  assert.equal(svgText(new Uint8Array([0xff, 0xfe, 60, 0, 115, 0])), '<s'); assert.equal(svgText(new Uint8Array([0xef, 0xbb, 0xbf, 60])), '<');
  for (const s of ['viewBox="0 0 0 0"', 'viewBox="a"', 'width="-5" height="NaN"', 'width="1e999" height="3"']) { const a = readSvg(doc('<path d="M0 0h5v5"/>', s)); assert.ok(Number.isFinite(a.width) && a.width > 0 && Number.isFinite(a.height), s); }
});
test('1 MB in good time, also with thousands of classes', () => {
  const one = (i: number) => `<path id="part${i}" class="c${i % 3000}" d="M${i} 0c1.234 5.678 9.012 3.456 7.89 1.23l4.5-6.7 8.9-1.2C10.5 20.25 30.75 40.125 50.5 60.25z"/>`, n = 7500, text = doc(`<style>${Array.from({ length: 3000 }, (_, i) => `.c${i}{fill:#${(i + 4096).toString(16).padStart(6, '0')}}`).join('')}</style>${Array.from({ length: n }, (_, i) => one(i)).join('')}`), t = cpu(), a = readSvg(text), ms = cpu() - t;
  console.log(`    ${(text.length / 1e6).toFixed(2)} MB, ${a.shapes} shapes: ${ms.toFixed(0)} ms`); assert.ok(text.length > 1e6 && ms < 2000 && a.shapes === n);
});
