// The drawing of one page, in mm. It is the same for the designer, the small pictures, the simulated table and the real one.
import { memo } from 'react';
import type { Colour } from '@artlux/ix-contracts';
import { isRing, PUCK_MM, reach } from './arrange.ts';
import type { Thing } from './element.ts';
import { css, FACES } from './face.tsx';
import type { Url, Values } from './face.tsx';
import { skinOf } from './widgets/skin.ts';
export { css } from './face.tsx';
export type { Url } from './face.tsx';

export interface PageProps {
  things: readonly Thing[]; colour: Colour; style?: string | undefined;
  /** Pixels for one mm. */
  scale: number; url?: Url | undefined;
  /** What a dial shows when it is drawn; afterwards `paint` moves it. */
  values?: ((t: Thing) => Values | undefined) | undefined;
  /** A clear disc under all of it, at least so far from the middle, in mm. */
  glass?: number | undefined;
  /** The thin line around the disc: the table sees the puck. */
  rim?: boolean;
  /** Things jump to their place instead of gliding: while the author holds one of them. */
  still?: boolean;
}
/** Its own middle is the middle of the puck: put it at a point, and turn it there. */
export const Page = memo(function Page({ things, colour, style = 'Line', scale, url, values, rim, still, glass = 0 }: PageProps) {
  // What stands around the puck stays on it, also where the edge of the table has sent it further out. A card at the side does not count.
  const wide = glass && Math.max(glass, reach(things.filter(isRing)) + 4), far = Math.ceil(Math.max(reach(things), wide) + 4), skin = glass ? skinOf(colour, style) : null;
  return <svg className={`ixp-page ${still ? 'still' : ''}`} data-style={style} width={2 * far * scale} height={2 * far * scale} viewBox={`${-far} ${-far} ${2 * far} ${2 * far}`} style={{ left: -far * scale, top: -far * scale }}>
    {skin && <circle className="underglass" r={wide} style={{ fill: skin['--face'], stroke: skin['--line'] }} />}
    {rim && <circle className="rim" r={PUCK_MM + 2} stroke={css(colour)} />}
    {things.map(t => { const Draw = FACES[t.kind]?.Draw; return Draw && <g key={t.node} className={`thing ${t.kind} ${t.touch ? 'touch' : ''} ${t.lit ? 'lit' : ''} ${t.hidden ? 'hidden' : ''} ${t.pale ? 'pale' : ''}`} data-node={t.node} style={{ transform: `translate(${t.x}px, ${t.y}px)` }} {...(t.touch && { role: t.kind === 'button' ? 'button' : 'slider', 'aria-label': t.text })}>
      {/* Two groups: React writes the class of the first, a finger that of the second. */}
      <g className="in"><Draw t={t} colour={colour} style={style} values={values?.(t)} url={url} /></g></g>; })}
  </svg>;
});
