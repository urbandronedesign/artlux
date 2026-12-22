import { screen, type Display, type Rectangle } from 'electron';

// A display's rect in PHYSICAL desktop pixels, the space NVAPI works in. Electron's `bounds` are DIP, and on
// Windows a display's DIP origin depends on the scaling of the displays beside it, so `bounds.x * scaleFactor` is
// wrong as soon as two scalings differ: a 100 % projector right of a 4K screen at 150 % starts at 3840, not 2560.
export function physicalBounds(d: Display): Rectangle {
  if (process.platform === 'win32') return screen.dipToScreenRect(null, d.bounds);
  const { x, y, width, height } = d.bounds, s = d.scaleFactor || 1;
  return { x: Math.round(x * s), y: Math.round(y * s), width: Math.round(width * s), height: Math.round(height * s) };
}
