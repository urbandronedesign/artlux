// The signatures of show-lights.js. test/light.test.ts holds the values to Show.
import type { LightChannel, LightMode, LightProfile, LightRange } from './light.ts';
/** The little that Show's packer reads of a fixture: `dmx` holds 0 to 1 by the key of a channel. */
interface Held { id: string; profileMode?: string; dmx?: Record<string, number> }
export function modeOf(profile: LightProfile, key?: string): LightMode | undefined;
export function modeChannels(profile: LightProfile, mode: LightMode): { channel: LightChannel; offset: number }[];
export function packProfiled(f: Held, profile: LightProfile, mode: LightMode, write: (byte: number) => void): void;
export function physicalValue(channel: LightChannel, value: number): number | null;
export function valueFromPhysical(channel: LightChannel, physical: number): number | null;
export function selectedRange(channel: LightChannel, value: number): LightRange | null;
export function valueForRange(range: { from: number; to: number }): number;
export function colorCapability(profile: LightProfile, mode: LightMode): { control: 'mix' | 'temperature' | 'wheel' | 'none'; emitters: { role: string; channel: LightChannel }[]; subtractive: boolean; cct?: LightChannel; wheel?: LightChannel };
export function realiseColor(profile: LightProfile, mode: LightMode, value: { kind: 'rgb'; rgb: [number, number, number] }): Record<string, number>;
export function resolveFixture(f: Held, profile: LightProfile): { intensity: number; r: number; g: number; b: number; pan: number; tilt: number; zoomDeg?: number; blackout: boolean };
