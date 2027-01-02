// THE LIGHT VIEW of the 3D scene: lux in false colours instead of the picture. A way of looking, not part of the show, so it
// lives here like view3d's display mode and not in the project. No three in it: the toolbar, the legend and the scene share it.
import { useSyncExternalStore } from 'react';

/** What the light does under the pointer, all projectors together. */
export interface Probe {
  lux: number;
  /** One line per projector that reaches the point. `blur` and `pixel` in metres; blur null when the sheet cannot say. */
  beams: Array<{ name: string; lux: number; shaded: boolean; pixel: number; blur: number | null }>;
}
interface State {
  on: boolean;
  /** NIGHT VIEW: the scene's working light is off, so the projected pictures have the colours they have in a dark place. */
  night: boolean;
  /** The lux at the top of the colour scale. */
  max: number;
  /** Projectors whose maker gives no lumens: they are missing from every number here. */
  unknown: string[];
  /** Some surface is reached by more projectors than the view can add up. */
  capped: boolean;
}

// Black, because no light is black; then ever lighter, so the order reads without the legend and without seeing hues.
export const LIGHT_STOPS = ['#000004', '#420a68', '#932667', '#dd513a', '#fca50a', '#fcffa4'];

let state: State = { on: false, night: false, max: 500, unknown: [], capped: false };
const subs = new Set<() => void>();
export const getLightView = (): State => state;
export function setLightView(patch: Partial<State>): void {
  const next = { ...state, ...patch };
  if (next.on === state.on && next.night === state.night && next.max === state.max && next.capped === state.capped && next.unknown.join('|') === state.unknown.join('|')) return;
  state = next;
  subs.forEach((f) => f());
}
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export const useLightView = (): State => useSyncExternalStore(subscribe, getLightView);

// The probe changes at pointer rate, so it is a channel of its own: the legend writes its text without a render of anything else.
let probe: Probe | null = null;
const probeSubs = new Set<(p: Probe | null) => void>();
export function setProbe(p: Probe | null): void { if (!p && !probe) return; probe = p; probeSubs.forEach((f) => f(p)); }
export const subscribeProbe = (f: (p: Probe | null) => void): (() => void) => { probeSubs.add(f); return () => { probeSubs.delete(f); }; };

/** A round number at or above `lux`, for the top of the scale. */
export function scaleTop(lux: number): number {
  if (!(lux > 0)) return 100;
  const p = 10 ** Math.floor(Math.log10(lux));
  return [1, 1.5, 2, 3, 4, 5, 6, 8, 10].map((k) => k * p).find((v) => v >= lux - 1e-9) ?? 10 * p;
}
