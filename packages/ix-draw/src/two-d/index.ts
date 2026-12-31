// The 2D part: one maker for each node of the category 2D.
import type { Part } from '../api.ts';
import { paints } from './paint.ts';
import { qrCode } from './qr.ts';
import { holders, shapes } from './shapes.ts';
import { forget, look, renderer } from './sheet.ts';
import { svgFile } from './svg.ts';
import { text } from './text.ts';

export const twoD: Part = { makers: [renderer, ...shapes, svgFile, text, qrCode, ...holders, ...paints], look: { layer: look, paint: look }, dispose: forget };
