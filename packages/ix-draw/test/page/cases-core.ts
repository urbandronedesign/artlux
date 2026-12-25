// How pictures go from one part to another.
import { n, rgb, wire, type Case } from './kit.ts';
const red = () => n('renderer-2d', { Layers: [n('circle', { Radius: 300, Paint: [n('fill-paint', { Colour: rgb('#ff0000') })] })], Width: 640, Height: 360 });
export const cases: Case[] = [
  { name: 'core: 2D', of: red() },
  { name: 'core: 2D in 2D', of: n('renderer-2d', { Layers: [n('draw-picture', { Picture: red() })], Background: rgb('#204060'), Transparent: false }) },
  { name: 'core: 2D, filter', of: n('kaleidoscope-fx', { Picture: red() }) },
  (() => { const a = red(), f = n('colour-fx', {}); f.with.push(a); f.in.Picture = { kind: 'mix', a: { kind: 'fill', colour: rgb('#00ff00') }, b: wire(a) as never, amount: 0.5 }; return { name: 'core: a mix, filter', of: f }; })(),
  (() => { const a = red(), f = n('colour-fx', {}); f.with.push(a); f.in.Picture = { kind: 'placed', picture: wire(a) as never, transform: { kind: 'transform', m: [0.5, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0.25, 0, 300, 0, -300, 1] } }; return { name: 'core: placed, filter', of: f }; })(),
];
