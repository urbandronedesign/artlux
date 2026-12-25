// A show without an app: the real rules (ix-show), and projects that are there at once. What the server and the page are tried with.
import { deflateSync } from 'node:zlib';
import { createPlayer, type ShowAnswer, type ShowAsk, type ShowDo, type ShowEvent, type ShowFile } from '@artlux/ix-show';

const crc = (b: Buffer) => { let c = ~0; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0); } return ~c >>> 0; };
/** A small PNG that goes from one colour to another. */
export function png(a: number[], z: number[], w = 160, h = 90): Buffer {
  const chunk = (t: string, d: Buffer) => { const n = Buffer.alloc(4), x = Buffer.concat([Buffer.from(t), d]), c = Buffer.alloc(4); n.writeUInt32BE(d.length); c.writeUInt32BE(crc(x)); return Buffer.concat([n, x, c]); }, head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 2;
  const raw = Buffer.alloc((w * 3 + 1) * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let k = 0; k < 3; k++) raw[y * (w * 3 + 1) + 1 + x * 3 + k] = a[k]! + (z[k]! - a[k]!) * y / h;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
export const FILE: ShowFile = {
  format: 1, name: 'Summer at the museum', after: 'again', polite: 5, fade: 1,
  rows: [{ id: 'sea', project: 'projects/Night by the sea', stays: { for: 'minutes', n: 20 } }, { id: 'autumn', project: 'projects/Autumn table', stays: { for: 'visits', n: 3 } }, { id: 'forest', project: 'projects/The forest quiz', stays: { for: 'signal' } }],
  hours: [{ id: 'open', time: '09:00', do: { start: 'sea' }, repeat: 'daily' }, { id: 'quiz', time: '14:00', do: { start: 'forest' }, repeat: 'weekly', days: [3, 6] }, { id: 'night', time: '18:00', do: { black: true }, repeat: 'daily' }],
};
const COLOURS: Record<string, [number[], number[]]> = { sea: [[10, 40, 70], [210, 160, 100]], autumn: [[100, 60, 30], [190, 120, 60]], forest: [[30, 70, 40], [90, 150, 90]] };

export function falseShow(file: ShowFile = structuredClone(FILE)) {
  // The rows are only due by order here: an hour of the real clock would change the picture of a test.
  const p = createPlayer({ file, at: Date.now() }), asked: ShowAsk[] = []; let heard = () => {};
  const work = (todo: ShowDo[]) => { for (const d of todo) if (d.do === 'change' || d.do === 'black') setTimeout(() => tell({ is: 'changed', id: d.id }), 20); else if (d.do === 'check') setTimeout(() => tell({ is: 'checked', row: d.row, reason: null }), 5); };
  function tell(e: ShowEvent) { const rev = p.now().rev; work(p.tell(e, Date.now())); if (p.now().rev !== rev) heard(); }
  function ask(a: ShowAsk): ShowAnswer { asked.push(a); const rev = p.now().rev, r = p.ask(a, Date.now()); work(r.todo); if (p.now().rev !== rev) heard(); return r.answer; }
  return { now: () => p.now(), ask, tell, asked, on: (f: () => void) => { heard = f; }, picture: (row: string) => COLOURS[row] ? { type: 'image/png', bytes: png(...COLOURS[row]) } : null };
}
