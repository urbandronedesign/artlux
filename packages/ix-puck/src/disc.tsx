// The puck as one sees it on the table: a printed disc of 70 mm, its arrow, its number. And the few signs of the buttons.
import type { PuckId } from '@artlux/ix-contracts';
import { PRINTED_PUCKS } from '@artlux/ix-play';
import { PUCK_MM } from './layout.ts';

/** The colour printed on the disc with this number. */
export const printedColour = (n: number): string => PRINTED_PUCKS.find(p => p.number === n)?.colour ?? '#888';
/** In mm around its middle. `who`: Puck 1 or Puck 2 of the piece; absent in the designer, where it may be either. */
export const Disc = ({ who, number }: { who?: PuckId | undefined; number?: number | undefined }) => <g className="disc">
  <circle className="body" r={PUCK_MM - 0.5} />
  {number !== undefined && <circle className="printed" r={PUCK_MM - 3} stroke={printedColour(number)} />}
  <path className="arrow" d="M0 -27 L9 -13 L3.2 -13 L3.2 -8 L-3.2 -8 L-3.2 -13 L-9 -13 Z" />
  {who !== undefined && <text textAnchor="middle" y={15} fontSize={21}>{who}</text>}
</g>;

const SIGNS = {
  record: 'M8 4a4 4 0 1 0 0 8a4 4 0 1 0 0-8z', stop: 'M4.5 4.5h7v7h-7z', replay: 'M5 3.5l7.5 4.5L5 12.5z', visit: 'M12.6 6.2A5 5 0 1 0 13 8.6M13 3v3.4H9.6', lose: 'M2.5 8a5.5 5.5 0 0 1 9.6-3.6M13.5 8a5.5 5.5 0 0 1-9.6 3.6M3 13L13 3',
  tremble: 'M1.5 8h2l1.5-4 2.5 8 2.5-8 1.5 4h3', person: 'M8 7.2a2.4 2.4 0 1 0 0-4.8a2.4 2.4 0 0 0 0 4.8zM3.4 13.6c0-3 2-4.6 4.6-4.6s4.6 1.6 4.6 4.6z',
  whole: 'M1.5 4h13v8h-13zM4 6.5v-.5h.6M12 9.5v.5h-.6', follow: 'M8 1.5v3M8 11.5v3M1.5 8h3M11.5 8h3M8 5.5a2.5 2.5 0 1 0 0 5a2.5 2.5 0 1 0 0-5z',
  ring: 'M8 3a5 5 0 1 0 0 10a5 5 0 1 0 0-10zM8 1.6v2.8M8 11.6v2.8M1.6 8h2.8M11.6 8h2.8', arc: 'M2.5 11a6 6 0 0 1 11 0M8 6.8v3', row: 'M1.5 5.5h3.4v5h-3.4zM6.3 5.5h3.4v5h-3.4zM11.1 5.5h3.4v5h-3.4z', stack: 'M4 1.8h8v3.2h-8zM4 6.4h8v3.2h-8zM4 11h8v3.2h-8z', free: 'M2 2.5h5v4h-5zM9 9.5h5v4h-5zM10 3.5h3v3h-3z', widget: 'M8 2.5l5 3v5l-5 3-5-3v-5z',
  eye: 'M1.5 8c2-3 4-4.4 6.5-4.4s4.5 1.4 6.5 4.4c-2 3-4 4.4-6.5 4.4s-4.5-1.4-6.5-4.4zM8 6.2a1.8 1.8 0 1 0 0 3.6a1.8 1.8 0 1 0 0-3.6z', shut: 'M1.5 7c2 2.6 4 3.8 6.5 3.8s4.5-1.2 6.5-3.8M8 10.8v2.2M4 9.8l-1.2 1.8M12 9.8l1.2 1.8', lock: 'M4 7.5h8v6h-8zM5.5 7.5v-2a2.5 2.5 0 0 1 5 0v2', open: 'M4 7.5h8v6h-8zM5.5 7.5v-2.5a2.5 2.5 0 0 1 4.8-1',
  button: 'M4.5 4.5h7a3.5 3.5 0 0 1 0 7h-7a3.5 3.5 0 0 1 0-7z', dial: 'M4.2 12.4a5.6 5.6 0 1 1 7.6 0M8 8.4L11 5.4', slider: 'M1.5 8h13M10 5.4a2.6 2.6 0 1 1 0 5.2a2.6 2.6 0 1 1 0-5.2z', label: 'M3 4V3h10v1M8 3v10M6 13h4', picture: 'M2 3h12v10H2zM2.5 12l3.5-4 2.5 2.5L10.5 8l3 3.5',
} as const;
export const Sign = ({ of }: { of: keyof typeof SIGNS }) => <svg className="sign" viewBox="0 0 16 16" aria-hidden><path d={SIGNS[of]} /></svg>;
