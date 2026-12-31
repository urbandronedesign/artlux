// The page of the table: on the real one, a window that covers it; inside the simulated one, a frame. It knows nothing when it opens, says HELLO, and is told everything.
import './timers.ts';
import { stand } from '../shared-page.ts';
import '@fontsource/ibm-plex-sans/latin-400.css';
import '@fontsource/ibm-plex-sans/latin-600.css';
import '@artlux/ix-puck/puck.css';
import './page.css';
import type { SceneFiles } from '../assets.ts';
import type { TableSize } from '../camera.ts';
import { openGlass } from './glass.ts';
import type { Glass } from './glass.ts';
import { HELLO, PORT } from './messages.ts';
import type { FromPage, ToPage } from './messages.ts';
import { openStage } from './stage.tsx';
import type { Stage } from './stage.tsx';

const inFrame = parent !== window, room = document.getElementById('table')!, over = document.getElementById('glass')!;
let port: MessagePort | null = null, stage: Stage | null = null, before: Stage | null = null, glass: Glass | null = null, size: TableSize = { width: 1660, height: 930 }, session = 0, asks = 0;
const waiting = new Map<number, { yes: (v: never) => void; no: (e: Error) => void }>();

const send = (m: FromPage) => { port?.postMessage(m); };
const ask = <T>(what: { kind: 'read'; file: string } | { kind: 'list'; folder: string }): Promise<T> => new Promise<T>((yes, no) => { waiting.set(++asks, { yes, no }); send({ ...what, session, ask: asks }); });
const files: SceneFiles = { list: folder => ask<string[]>({ kind: 'list', folder }), read: async file => new Uint8Array(await ask<ArrayBuffer>({ kind: 'read', file })) };
const answered = (n: number, v: unknown, why?: string) => { const w = waiting.get(n); waiting.delete(n); if (v === null) w?.no(new Error(why ?? 'It is not there.')); else w?.yes(v as never); };

function start(m: Extract<ToPage, { kind: 'start' }>): void {
  session = m.session;
  for (const w of waiting.values()) w.no(new Error('The project was closed.'));
  waiting.clear();
  // The one before stays in sight, without hands, until the new one is whole. One that never became whole is of no use.
  if (stage) { if (before) stage.close(); else { before = stage; stage.freeze(); } }
  const mine = stage = openStage(m, room, files, send, () => { if (stage === mine) { before?.close(); before = null; } });
  over.hidden = m.points !== 'glass'; stand(over);
  // One glass for the life of the page: what lies on it stays there when the app begins again, and Windows says only once that it came down.
  if (m.points === 'glass') { glass ??= openGlass(over, () => size, (at, points) => send({ kind: 'touch', session, at, points, ...(navigator.maxTouchPoints > 0 && { sees: navigator.maxTouchPoints }) })); glass.again(); }
}
function hear(m: ToPage): void {
  if (m.kind === 'start') start(m);
  else if (m.kind === 'project') { size = m.table; stage?.project(m); }
  else if (m.kind === 'image') stage?.image(m);
  else if (m.kind === 'changed') stage?.changed(m.files);
  else if (m.kind === 'aside') stage?.let(m.aside);
  else if (m.kind === 'live') { if (stage) stage.live(m); else m.image?.close(); }
  else if (m.kind === 'tell') stage?.tell();
  else if (m.kind === 'probe') { stage?.probe(m.on); }
  else if (m.kind === 'things') stage?.things();
  else if (m.kind === 'file') answered(m.ask, m.bytes, m.why);
  else answered(m.ask, m.names, m.why);
}
addEventListener('message', e => {
  // Only from who has opened this page (messages.ts, PORT).
  const from = e.source === (inFrame ? parent : window), holder = location.ancestorOrigins?.[0];
  if (e.data !== PORT || !from || (inFrame && holder !== undefined && e.origin !== holder) || !e.ports[0] || (inFrame && port)) return;
  port?.close();
  port = e.ports[0];
  port.onmessage = x => hear(x.data as ToPage);
});
(inFrame ? parent : window).postMessage(HELLO, '*');
