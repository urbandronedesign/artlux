// The page of the table inside the simulated one: the same page as on the real table (main/table.ts), in a frame. It draws the 3D scenes under the pages of the pucks, and decides who gets a finger.
// There is ONE frame for a visit. The table stands in the dock, on its page or in the outputs, and the frame moves there as it is: made again, every scene would load again.
import { memo, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { HELLO, PORT } from '@artlux/ix-scene/table-link';
import type { TableLink } from '@artlux/ix-scene/table-link';
import type { Running } from './visit.ts';

const PAGE = 'app://table/', ORIGIN = 'app://table';
/** Pixels of the glass from edge to edge, as on real tables. More only when one looks closely: each pixel is drawn 60 times a second. */
const FULL = 1920, CLOSE = 3840;
/** So long a page may need to say its first word. */
const FIRST_MS = 10_000;

interface Slot { box: HTMLElement; mine: (on: boolean) => void }
interface Frame { slots: Slot[]; e: HTMLIFrameElement | null; load: () => void; off: () => void }
const frames = new Map<TableLink, Frame>();
/** Where the frame waits while no table is in sight. */
const park = () => { let p = document.getElementById('park'); if (!p) { p = document.createElement('div'); p.id = 'park'; document.body.append(p); } return p; };
/** Unlike `append`, this keeps what is inside of a frame. */
const move = (to: HTMLElement, e: HTMLElement) => (to as HTMLElement & { moveBefore: (n: Node, before: Node | null) => void }).moveBefore(e, null);

function frameOf(link: TableLink): Frame {
  let f = frames.get(link);
  if (!f) {
    let late: ReturnType<typeof setTimeout> | undefined;
    const it: Frame = f = { slots: [], e: null, off: () => {}, load: () => {
      clearTimeout(late);
      if (!it.e) return;
      late = setTimeout(() => { link.lost(); void reload(link); }, FIRST_MS);
      it.e.src = PAGE;
    } };
    frames.set(link, f);
    HEARD.set(it, () => clearTimeout(late));
  }
  return f;
}
const HEARD = new WeakMap<Frame, () => void>();
function make(link: TableLink, f: Frame, box: HTMLElement): void {
  f.off(); f.e?.remove();
  const e = f.e = document.createElement('iframe');
  e.title = 'Table'; e.tabIndex = -1; e.setAttribute('sandbox', 'allow-scripts allow-same-origin');
  const hear = (m: MessageEvent) => {
    if (m.data !== HELLO || m.source !== e.contentWindow || m.origin !== ORIGIN) return;
    HEARD.get(f)!();
    const c = new MessageChannel();
    e.contentWindow!.postMessage(PORT, ORIGIN, [c.port2]);
    link.connect(c.port1);
  };
  addEventListener('message', hear);
  f.off = () => { HEARD.get(f)!(); removeEventListener('message', hear); };
  box.append(e);
  f.load();
}
/** The newest place has it. */
function settle(link: TableLink, f: Frame): void {
  const to = f.slots.at(-1);
  if (to) { if (!f.e?.isConnected) make(link, f, to.box); else if (f.e.parentElement !== to.box) move(to.box, f.e); } else if (f.e?.isConnected) move(park(), f.e); else { f.off(); f.e = null; }
  link.pause(!to);
  for (const s of f.slots) s.mine(s === to);
}
/** It does not answer. A new frame would get the same process, and that one is still in its endless loop: so it is ended first. A help patch over the piece has its table in there too: both begin again, or the other one would soon be found silent, and end this one. */
export const reload = async (link: TableLink) => { await window.ix.endTable(); for (const [l, f] of frames) { if (l !== link && f.e) l.lost(); f.load(); } };
/** The visit is over. */
export const forget = (link: TableLink) => { const f = frames.get(link); if (f) { f.off(); f.e?.remove(); f.e = null; frames.delete(link); } };

export const Glass = memo(function Glass({ running, scale }: { running: Running; scale: number }) {
  const { link, sim } = running, { w, h } = sim.table, ref = useRef<HTMLDivElement>(null), [close, setClose] = useState(false), [mine, setMine] = useState(false), near = scale * w > FULL * 1.3, wide = close ? CLOSE : FULL;
  // Not in the middle of a zoom: a frame of another size is drawn anew.
  useEffect(() => { const t = setTimeout(() => setClose(near), 250); return () => clearTimeout(t); }, [near]);
  // The end of a layout effect comes before React takes the box away: the frame has left it by then.
  useLayoutEffect(() => { const f = frameOf(link), me: Slot = { box: ref.current!, mine: setMine }; f.slots.push(me); settle(link, f); return () => { f.slots.splice(f.slots.indexOf(me), 1); if (frames.get(link) === f) settle(link, f); }; }, [link]);
  // A window that is covered keeps its table, and nothing is drawn for it.
  useEffect(() => { if (!mine) return; const e = ref.current!, o = new ResizeObserver(() => link.pause(!e.getClientRects().length)); o.observe(e); return () => o.disconnect(); }, [link, mine]);
  useLayoutEffect(() => { const e = mine && frames.get(link)?.e; if (e) e.style.cssText = `position:absolute;left:0;top:0;border:0;width:${wide}px;height:${Math.round((wide * h) / w)}px;transform:scale(${(scale * w) / wide});transform-origin:0 0`; }, [link, mine, wide, w, h, scale]);
  return <><div ref={ref} style={{ position: 'absolute', inset: 0 }} /><Says running={running} at={ref} mine={mine} /></>;
});
const ELSEWHERE = { bad: false, text: 'The table is shown in another place now.' };
/** Why the glass is black. Beside the glass and not on it: that one moves under the view. */
function Says({ running, at, mine }: { running: Running; at: { current: HTMLElement | null }; mine: boolean }) {
  const [now, set] = useState(running.says), [room, setRoom] = useState<Element | null>(null), says = mine ? now : ELSEWHERE;
  useEffect(() => { setRoom(at.current?.closest('.room') ?? null); return running.subscribe(() => set(running.says)); }, [running, at]);
  return room && says && createPortal(<p className={`glass-says ${says.bad ? 'bad' : ''}`} role={says.bad ? 'alert' : 'status'}>{says.text}</p>, room);
}
