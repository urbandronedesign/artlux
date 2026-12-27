// The little drawings of the palette, around a little puck. They move only while the mouse is on them: a palette that never stands still is in the way.
import type { ReactNode } from 'react';
import { angles, arc, arcBack, at, sector } from './round.ts';

const Puck = () => <circle className="p" r={5} />;
const slices = (n: number, i: number, o: number, span = 360) => angles(n, { mid: 0, span }).map((a, k) => <path key={k} className={`f s${k}`} d={sector({ inner: i, outer: o, from: a - span / n / 2, to: a + span / n / 2 }, 1.6, 1)} />);
const spots = (n: number, r: number, d: number) => angles(n, { mid: 0, span: 360 }).map((a, k) => { const p = at(r, a); return <circle key={k} className={`f s${k}`} cx={p.x} cy={p.y} r={d / 2} />; });
const lines = (x: number, y: number, ...w: number[]) => <path className="l" d={w.map((v, i) => `M${x} ${y + i * 3.6}h${v}`).join('')} />;
const box = (x: number, y: number, w: number, h: number, c = 'f') => <rect className={c} x={x} y={y} width={w} height={h} rx={1.6} />;
const ART: Record<string, ReactNode> = {
  button: <><rect className="f s0" x={-13} y={-5.5} width={26} height={11} rx={5.5} /><path className="d" d="M-6 0H6" /></>,
  'time-ring': <><Puck /><path className="r" d={arc(12, 225, 495)} />{[225, 315, 405, 495].map(a => <path key={a} className="d" d={`M${cxy(10, a).cx} ${cxy(10, a).cy}L${cxy(14.5, a).cx} ${cxy(14.5, a).cy}`} />)}<g className="turn"><circle className="h" {...cxy(12, 0)} r={3} /></g><path className="h" d="M-2 10v5l4.4 -2.5z" /></>,
  toggle: <><rect className="f" x={-10} y={-5.5} width={20} height={11} rx={5.5} /><circle className="h shift" cx={-4.5} r={3.4} /></>,
  slider: <><path className="r" d="M-13 0H13" /><path className="l" d="M-13 0H-2" /><circle className="h slide" cx={-2} r={3.4} /></>,
  'xy-pad': <>{box(-12, -12, 24, 24)}<path className="d" d="M-12 3H12M-3 -12V12" /><circle className="h around" cx={-3} cy={3} r={3} /></>,
  badges: <>{[-10.5, -3.5, 3.5, 10.5].map((x, i) => <circle key={i} className={i < 2 ? 'h' : i < 3 ? 'f s0' : 'f'} cx={x} r={2.9} />)}</>,
  'radial-menu': <><Puck />{slices(5, 8, 15.5)}</>, 'button-ring': <><Puck />{spots(6, 12, 6.4)}</>,
  carousel: <g transform="translate(0 5)"><Puck /><g className="rock">{box(-15.5, -13, 8, 6.5)}{box(-5.5, -19, 11, 9, 'h')}{box(7.5, -13, 8, 6.5)}</g></g>,
  dial: <><Puck /><path className="r" d={arc(12, 215, 505)} /><path className="l" d={arc(12, 215, 380)} /><g className="turn"><circle className="h" {...cxy(12, 20)} r={3} /></g></>,
  'arc-slider': <><Puck /><path className="r" d={arc(11.5, 25, 155)} /><path className="l" d={arc(11.5, 25, 80)} /><g className="turn"><circle className="h" {...cxy(11.5, 80)} r={3} /></g></>,
  'step-ring': <><Puck /><path className="r" d={arc(12, 215, 505)} />{[215, 287, 360, 432, 505].map(a => <circle key={a} className="h" {...cxy(12, a)} r={1.3} />)}<g className="notch"><circle className="h" {...cxy(12, 0)} r={3} /></g></>,
  gauge: <><Puck /><path className="r wide" d={arc(12, 30, 330)} /><path className="l wide" d={arc(12, 30, 215)} /></>, countdown: <><Puck /><path className="r wide" d={arc(12, 30, 330)} /><path className="l wide run" pathLength={100} strokeDasharray="100" d={arc(12, 30, 330)} /></>,
  label: <path className="l" d="M-7 -6V-9H7V-6M0 -9V9M-3 9H3" />, picture: <>{box(-13, -10, 26, 20)}<circle className="h" cx={-6} cy={-4} r={2} /><path className="l" d="M-11 7L-3 0L2 4L7 -2L11 3" /></>,
  card: <>{box(-15, -10, 30, 20)}{box(-13, -8, 10, 16, 'h')}{lines(0, -5, 12, 9, 12, 6)}</>, 'arc-label': <><Puck /><path className="l" strokeDasharray="3 1.6 5 1.6 4 1.6" d={arcBack(12, -62, 62)} /></>,
  Ring: <><Puck />{spots(5, 11.5, 5.6)}</>, Arc: <g transform="translate(0 5)"><Puck />{[-60, -20, 20, 60].map(a => <circle key={a} className="f" {...cxy(12.5, a)} r={2.9} />)}</g>,
  Row: <>{[-14, -4, 6].map(x => <g key={x}>{box(x, -4.5, 8, 9)}</g>)}</>, Stack: <>{[-13, -4, 5].map(y => <g key={y}>{box(-9, y, 18, 7)}</g>)}</>, Free: <>{box(-13, -11, 11, 8)}{box(2, -4, 10, 7)}{box(-8, 4, 9, 7)}</>,
  // Whole pages.
  menu: <><Puck />{slices(3, 8, 15.5)}</>, quiz: <><Puck />{slices(4, 8, 14)}<path className="l" transform="scale(0.36)" d="M-6 -4a6 6 0 1 1 8 6q-2 1-2 4M0 11v0.500" /></>, hour: <><Puck /><path className="r" d={arc(12, -90, 90)} /><g className="turn"><circle className="h" {...cxy(12, 40)} r={3.4} /></g><path className="d" d="M-14 6H14" /></>,
  timer: <><circle className="f" r={12} cy={1} /><path className="l" d="M0 1V-6M0 1L5 3M-3 -15H3" /></>, story: <>{box(-14, -9, 13, 17)}{box(-7, -11, 14, 20)}{box(1, -9, 13, 17, 'h')}</>, gallery: <>{box(-15, -5, 9, 9)}{box(6, -5, 9, 9)}{box(-7, -9, 14, 14, 'h')}<path className="d" d="M-6 11H6" /></>,
  widget: <path className="f" d="M0 -11L10 -5.500V5.500L0 11L-10 5.500V-5.500z" />,
};
function cxy(r: number, a: number) { const p = at(r, a); return { cx: p.x, cy: p.y }; }
export const Art = ({ of }: { of: string }) => <svg className="ixp-art" viewBox="-17 -17 34 34" aria-hidden>{ART[of] ?? ART.widget}</svg>;
/** `artlux/radial-menu@1` is drawn as `radial-menu`; a slider and a ring are both a Dial. */
export const artOf = (use: string, set?: Record<string, unknown>): string => (use === 'artlux/group@1' ? String(set?.Layout ?? 'Ring') : use === 'artlux/dial@1' && set?.Look === 'Slider' ? 'slider' : use.replace(/^artlux\/|@\d+$/g, ''));
