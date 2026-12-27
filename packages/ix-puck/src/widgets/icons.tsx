// The signs of a round button, drawn on a field of 24 with one thickness of line. Our own drawings.
import { useId } from 'react';
import type { ICONS } from '@artlux/ix-contracts';
import { flatten, svg } from '@artlux/ix-contracts/path';
import type { Url } from '../face.tsx';

const PATHS: Record<Exclude<(typeof ICONS)[number], 'None'>, string> = {
  Play: 'M8 5.2v13.6L19 12z', Pause: 'M8 5.5v13M16 5.5v13', Film: 'M3.5 5.5h17v13h-17zM8 5.5v13M16 5.5v13M3.5 9.8H8M3.5 14.2H8M16 9.8h4.500M16 14.2h4.500', Picture: 'M3.500 5h17v14h-17zM4 17.500l5-6 3.500 3.800 2.500-2.600 5 5M15.800 8.900a1.300 1.300 0 1 0 .01 0',
  Music: 'M9 17.500V6l10-2v11.500M9 17.500a2.600 2.200 0 1 1-5.200 0a2.600 2.200 0 1 1 5.200 0M19 15.500a2.600 2.200 0 1 1-5.200 0a2.600 2.200 0 1 1 5.200 0', Question: 'M8 8.600a4 4 0 1 1 5.800 3.600c-1.200.700-1.800 1.300-1.800 2.900M12 19v.1', Info: 'M12 10.500v8M12 6v.1',
  Map: 'M12 20.500c-4-4.600-6-7.700-6-10.400a6 6 0 0 1 12 0c0 2.700-2 5.800-6 10.400zM12 7.900a2.200 2.200 0 1 0 .01 0', Clock: 'M12 3.500a8.500 8.500 0 1 0 .01 0M12 7.500V12l3.200 2.200', Star: 'M12 3.800l2.500 5.200 5.700.8-4.100 4 1 5.700-5.100-2.700-5.100 2.700 1-5.700-4.100-4 5.700-.8z',
  Heart: 'M12 19.500C6.500 15.600 4 12.700 4 9.500a4.200 4.200 0 0 1 8-1.900 4.200 4.200 0 0 1 8 1.900c0 3.200-2.500 6.100-8 10z', Home: 'M4 11.500l8-7 8 7M6.500 9.800V19h11V9.800M10.300 19v-5h3.400v5', Back: 'M14.500 5.500L8 12l6.500 6.500', Next: 'M9.500 5.500L16 12l-6.500 6.500', Check: 'M5 12.600l4.700 4.700L19 7.500', Close: 'M6.500 6.500l11 11M17.500 6.500l-11 11',
  Book: 'M12 6.800C10 5.300 7.200 4.900 4 5.200v13c3.200-.3 6 .100 8 1.600 2-1.500 4.800-1.900 8-1.600v-13c-3.200-.3-6 .100-8 1.600zM12 6.800v13', Globe: 'M12 3.500a8.500 8.500 0 1 0 .01 0M3.800 12h16.400M12 3.500c-5 5-5 12 0 17M12 3.500c5 5 5 12 0 17', Light: 'M9.300 17.500c0-2-3-3.600-3-7.300a5.700 5.700 0 0 1 11.400 0c0 3.700-3 5.300-3 7.300zM10 20.500h4', Speech: 'M4 5.500h16v10.500h-9L7 19.800V16H4z', Person: 'M12 4a3.600 3.600 0 1 0 .01 0M4.800 20c.5-4.600 3.200-6.500 7.200-6.500s6.700 1.900 7.200 6.500',
};
const FULL = ['Play', 'Star', 'Heart'];
/** The path of a drawing program, in the middle of a field of 24 and as large as it. Null: it is no path. */
const paths = new Map<string, { shut: string; open: string; k: number; x: number; y: number } | null>();
function pathOf(d: string) {
  const known = paths.get(d); if (known !== undefined) return known;
  const { outline, wrong } = svg(d), all = outline.map(flatten);
  let l = Infinity, r = -Infinity, t = Infinity, b = -Infinity; for (const p of all) for (let i = 0; i < p.length; i += 2) { l = Math.min(l, p[i]!); r = Math.max(r, p[i]!); t = Math.min(t, p[i + 1]!); b = Math.max(b, p[i + 1]!); }
  // What the author has closed is a surface, the rest is a line: a clock beside a full moon keeps its hands. A drawing of one kind stays as it was written.
  const some = (closed: boolean) => outline.flatMap((r, i) => (r.closed === closed ? [all[i]!] : [])).map(p => `M${p.reduce((s, v, i) => s + (i ? i % 2 ? ' ' : 'L' : '') + +v.toFixed(4), '')}${closed ? 'z' : ''}`).join(''), both = outline.some(r => r.closed) && outline.some(r => !r.closed), full = !both && /z/i.test(d);
  const size = Math.max(r - l, b - t), now = wrong || !(size > 0) ? null : { ...(both ? { shut: some(true), open: some(false) } : full ? { shut: d, open: '' } : { shut: '', open: d }), k: (full ? 23 : 21) / size, x: (l + r) / 2, y: (t + b) / 2 };
  if (paths.size > 500) paths.clear();
  paths.set(d, now); return now;
}
/** A drawing is only its shape: the colour is that of the button, so it is seen on every one, also when that is chosen. */
function Drawing({ file, size, url }: { file: string; size: number; url: Url | undefined }) {
  const id = `ixi${useId().replace(/[^\w-]/g, '')}`, src = url?.(file), a = -size / 2;
  return src ? <><mask id={id} style={{ maskType: 'alpha' }} maskUnits="userSpaceOnUse" x={a} y={a} width={size} height={size}><image href={src} x={a} y={a} width={size} height={size} preserveAspectRatio="xMidYMid meet" /></mask><rect className="shape" x={a} y={a} width={size} height={size} mask={`url(#${id})`} /></> : <Sign name="Picture" size={size} />;
}
export function Icon({ name, size, url }: { name: string; size: number; url?: Url | undefined }) {
  if (name.startsWith('file:')) return <Drawing file={name.slice(5)} size={size * 1.08} url={url} />;
  if (!name.startsWith('path:')) return <Sign name={name} size={size} />;
  const p = pathOf(name.slice(5));
  return p ? <g transform={`scale(${size / 24 * p.k}) translate(${-p.x} ${-p.y})`}>{p.shut && <path className="sign solid" d={p.shut} />}{p.open && <path className="sign" d={p.open} style={{ strokeWidth: 1.9 / p.k }} />}</g> : <Sign name="Close" size={size} />;
}
const Sign = ({ name, size }: { name: string; size: number }) => { const d = PATHS[name as keyof typeof PATHS]; return d ? <path className={`sign ${FULL.includes(name) ? 'full' : ''}`} d={d} transform={`scale(${size / 24}) translate(-12 -12)`} /> : null; };
