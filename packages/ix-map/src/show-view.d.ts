import type { FC, Ref } from 'react';
import type { Mapping } from '@artlux/ix-contracts';
type Three = [number, number, number];
export interface DrawOpts { cornerPin: Mapping['cornerPin']; warp?: { cols: number; rows: number; points: [number, number][] } | null; softEdge?: Mapping['softEdge']; gamma?: number; brightness?: number; colorGain?: Three; blackLift?: Three; aa?: number; overlay?: { dim: number } | null }
export class ProjectorGL {
  constructor(canvas: HTMLCanvasElement);
  setSize(w: number, h: number, dpr: number): void;
  draw(src: TexImageSource | null, o: DrawOpts, gen?: number): void;
  setOverlay(src: TexImageSource | null): void;
  dispose(): void;
}
export interface AlignAidSpec { pattern: 'grid' | 'blend' | 'focus' | 'grey' | 'bars' | 'checker' | 'white' | 'black'; hue: number; label: string; soft: NonNullable<Mapping['softEdge']>; dim: number; warp?: boolean }
export const AlignAids: FC<{ aid: AlignAidSpec; size: { w: number; h: number }; warped: boolean; dpr: number; svgOut?: Ref<SVGSVGElement>; offscreenSvg?: boolean }>;
export function rasterizeAidSvg(svg: SVGSVGElement, w: number, h: number, dpr: number): Promise<HTMLImageElement | null>;
export function aidHue(index: number): number;
