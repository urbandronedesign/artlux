// Every node of the shelf Shader, with several settings, and the codes one can begin from.
import { SHADER_STARTERS, shaderPins } from '@artlux/ix-contracts';
import { SHADER_EXAMPLES } from '../../src/shaders/examples.ts';
import { n, range, rgb, type Case, type Node } from './kit.ts';

const size = { Width: 960, Height: 540 }, fill = (c: string, o = 1) => n('fill-paint', { Colour: rgb(c), Opacity: o });
/** A picture with thin lines, faces of colour, words, soft and empty parts: what filters must keep. */
export const poster = (clear = false): Node => n('renderer-2d', { ...size, Transparent: clear, Background: rgb('#12203a'), Layers: [
  n('circle', { At: { x: -420, y: -20 }, Radius: 260, Paint: [n('gradient-paint', { From: rgb('#ffd166'), To: rgb('#ef476f'), Angle: 60 })] }),
  n('rectangle', { At: range(7, 40, 760).map((x, i) => ({ x, y: 330 - i * 20 })), Width: 60, Height: range(7, 60, 260), Paint: [fill('#06d6a0')] }),
  n('star', { At: { x: 380, y: -190 }, Radius: 190, Spikes: 7, Paint: [fill('#ffffff', 0.9)] }),
  n('circle', { At: range(9, -800, 800).map(x => ({ x, y: -420 })), Radius: 14, Paint: [fill('#ffffff')] }),
  n('text-2d', { Text: 'Ocean', Size: 200, At: { x: -330, y: 210 }, Bold: true, Paint: [fill('#ffffff')] }) ] });
const code = (use: string, Code: string, more = {}): Node => n(use, { ...Object.fromEntries(shaderPins(Code).map(p => [p.name, p.value as never])), Code, ...more });
export const own = (Code: string, more = {}): Node => code('shader', Code, { ...size, ...more });
const cells = () => n('cells-fx', { ...size, Time: 3, 'Colour A': rgb('#02111b'), 'Colour B': rgb('#5bc0eb') });
const c = (name: string, of: Node, more: Partial<Case> = {}): Case => ({ name, of, ...more });
const f = (name: string, use: string, more = {}, m: Partial<Case> = {}, clear = false) => c(name, n(use, { Picture: poster(clear), ...more }), m);
const s = (name: string, use: string, more = {}) => c(name, n(use, { ...size, ...more }));
const room = (m: Node, shape: string, more = {}): Node => n('renderer-3d', { ...size, Background: rgb('#0b0d12'), Scene: [n(shape, { ...more, Material: m }), n('plane', { Width: 3000, Height: 3000, Transform: { kind: 'transform', m: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, -200, 0, 1] } as never, Material: n('pbr-material', { Colour: rgb('#40454f') }) }), n('directional-light', { Intensity: 2.5 }), n('ambient-light', {})], Camera: n('camera', { X: 250, Y: 260, Z: 850 }) });
export const cases = (): Case[] => [
  s('Noise', 'noise-fx', { Time: 1 }), s('Noise: 2, detail 1', 'noise-fx', { Time: 1, Scale: 2, Detail: 1 }), s('Noise: 12, 8, colours', 'noise-fx', { Time: 5, Scale: 12, Detail: 8, 'Colour A': rgb('#0b132b'), 'Colour B': rgb('#ffb703') }), s('Noise: tall', 'noise-fx', { Width: 300, Height: 540, Time: 1 }),
  s('Cells', 'cells-fx', { Time: 1 }), s('Cells: 4, no edge', 'cells-fx', { Scale: 4, Edge: 0, Time: 2, 'Colour B': rgb('#ff9f1c') }), s('Cells: 20, wide edge', 'cells-fx', { Scale: 20, Edge: 0.5, 'Colour A': rgb('#e8e0d0'), 'Colour B': rgb('#5c3d2e') }), c('Cells', cells()),
  s('Gradient', 'gradient-fx'), s('Gradient: 45', 'gradient-fx', { Angle: 45, From: rgb('#0b132b'), To: rgb('#ff7b54') }), s('Gradient: Radial', 'gradient-fx', { Kind: 'Radial', From: rgb('#fff3b0'), To: rgb('#9e2a2b') }), s('Gradient: Around', 'gradient-fx', { Kind: 'Around', From: rgb('#06d6a0'), To: rgb('#073b4c'), Angle: 30 }),
  s('Checkerboard', 'checkerboard-fx'), s('Checkerboard: 200', 'checkerboard-fx', { Count: 200 }), s('Stripes', 'stripes-fx', { Phase: 0.2 }), s('Stripes: 30°, soft', 'stripes-fx', { Angle: 30, Soft: 1, Count: 6, 'Colour A': rgb('#240046'), 'Colour B': rgb('#ff9e00') }),
  s('Plasma', 'plasma-fx', { Time: 2 }), s('Plasma: 8', 'plasma-fx', { Time: 40, Scale: 8 }), s('Water', 'water-fx', { Time: 2 }), s('Water: 8, bright', 'water-fx', { Time: 9, Scale: 8, Bright: 1.8, Colour: rgb('#0a6e8a') }),
  c('the picture', poster()), c('the picture, clear', poster(true)), f('Blur', 'blur-fx'), f('Blur: 0.7, clear', 'blur-fx', { Strength: 0.7 }, {}, true),
  f('Glow', 'glow-fx'), f('Glow: 0.8, clear', 'glow-fx', { Strength: 0.8, From: 0.5 }, {}, true), f('ColourAdjust: hue 1/3', 'colour-fx', { Hue: 1 / 3 }), f('ColourAdjust: contrast', 'colour-fx', { Contrast: 1.6, Saturation: 0.3, Brightness: 0.1 }),
  f('MapColour', 'map-colour-fx', { Dark: rgb('#2b061e'), Bright: rgb('#ffe8a3') }), f('Threshold', 'threshold-fx'), f('Edge', 'edge-fx', {}), f('Edge: 4, 0.7, clear', 'edge-fx', { Width: 4, Amount: 0.7 }, {}, true),
  f('Pixelate', 'pixelate-fx'), f('Pixelate: 12, clear', 'pixelate-fx', { Count: 12 }, {}, true), f('Kaleidoscope', 'kaleidoscope-fx'), f('Kaleidoscope: 12', 'kaleidoscope-fx', { Slices: 12, Turn: 0.1, Zoom: 1.6 }),
  f('Displace', 'displace-fx', { Map: n('noise-fx', { ...size }) }), f('ShiftRGB', 'shift-rgb-fx'), f('ShiftRGB: 0.05, 90°, clear', 'shift-rgb-fx', { Amount: 0.05, Angle: 90 }, {}, true), f('Key: green of the bars', 'key-fx', { Colour: rgb('#06d6a0'), Range: 0.2 }),
  f('Crop: 0.4', 'transform-fx', { Zoom: 0.4, Turn: 15 }), f('Crop: Repeat', 'transform-fx', { Zoom: 0.4, Outside: 'Repeat' }), f('Crop: Mirror', 'transform-fx', { Zoom: 0.4, Outside: 'Mirror', X: 100 }), f('Crop: 2.5 at the star', 'transform-fx', { Zoom: 2.5, X: 380, Y: -190 }),
  f('Feedback', 'feedback-fx', { Zoom: 1.02, Turn: 0.5 }, { before: 40, t: 1000 }, true), f('Blend: Normal', 'blend-fx', { 'Picture 2': cells() }), ...['Add', 'Multiply', 'Screen', 'Overlay', 'Difference'].map(Mode => f(`Blend: ${Mode}`, 'blend-fx', { 'Picture 2': cells(), Mode, Fader: 1 })), f('Dissolve', 'dissolve-fx', { 'Picture 2': cells() }),
  f('Mask', 'mask-fx', { Mask: n('gradient-fx', { ...size, Kind: 'Radial', From: rgb('#ffffff'), To: rgb('#000000') }) }),
  c('starter', own(SHADER_STARTERS.shader), { t: 2000 }),
  ...SHADER_EXAMPLES.filter(e => e.for === 'shader').map(e => c(e.name, own(e.code, { Film: poster(), From: poster(), To: cells() }), { t: 4000 })),
  c('material: starter', room(code('shader-material', SHADER_STARTERS.material), 'sphere', { Radius: 180, Detail: 128 }), { t: 2000 }),
  ...SHADER_EXAMPLES.filter(e => e.for === 'material').map(e => c(`material: ${e.name}`, room(code('shader-material', e.code), 'sphere', { Radius: 180, Detail: 128 }), { t: 4000 })),
  c('a fault', own('void main() {\n  fragColour = vec4(uw, 0.0, 1.0);\n}')),
];
