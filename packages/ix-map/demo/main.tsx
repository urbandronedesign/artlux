// One projector with a moving picture. `?only`: without the wall. `?w=360&h=260`: a window of that size. `?page`: as the page Mapping. Nothing is saved.
import '@fontsource/ibm-plex-sans/latin-400.css';
import '@fontsource/ibm-plex-sans/latin-600.css';
import '@fontsource/ibm-plex-mono/latin-400.css';
import '../../../src/renderer/styles/tokens.css';
import '../src/map.css';
import './demo.css';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { Mapping } from '@artlux/ix-contracts';
import { libraryPins } from '@artlux/ix-contracts';
import { autumn } from '@artlux/ix-contracts/fixtures';
import { applyEdits, createHistory, did, undo } from '@artlux/ix-project';
import type { History } from '@artlux/ix-project';
import { MapEditor } from '../src/index.ts';
import type { Change, Lay, Projected, Screen } from '../src/index.ts';
import { SpreadDialog, drawTest, editsFor, flat, mesh } from '../src/index.ts';
import { Stack } from '../src/stack.ts';
import type { Sheet } from '../src/stack.ts';
import { ProjectorGL } from '../src/show-view.js';

const q = new URLSearchParams(location.search), film = document.createElement('canvas'), c = film.getContext('2d')!, still = q.has('still');
film.width = 1280; film.height = 720;
/** Something with straight lines, a round thing and a movement. */
function picture() {
  const t = still ? 2 : performance.now() / 1000, g = c.createLinearGradient(0, 0, 1280, 720); g.addColorStop(0, '#16324a'); g.addColorStop(1, '#b8643a'); c.fillStyle = g; c.fillRect(0, 0, 1280, 720);
  c.fillStyle = '#f4d9a8'; c.beginPath(); c.arc(640 + 380 * Math.sin(t / 2), 300, 90, 0, 7); c.fill();
  c.fillStyle = '#0d1a24'; for (let i = 0; i < 9; i++) c.fillRect(40 + i * 140, 420 + (i % 3) * 50, 80, 300);
  c.fillStyle = '#fff'; c.font = '600 64px "IBM Plex Sans"'; c.fillText('Screen', 60, 110);
  return film;
}
const second = document.createElement('canvas'); second.width = 640; second.height = 640;
{ const d = second.getContext('2d')!; d.fillStyle = '#2f6b5a'; d.fillRect(0, 0, 640, 640); d.fillStyle = '#e9e2c8'; for (let i = 0; i < 5; i++) d.fillRect(i * 128 + 30, 0, 50, 640); d.fillStyle = '#b8643a'; d.beginPath(); d.arc(320, 320, 150, 0, 7); d.fill(); }
const demo = { mapping: undefined as Mapping | undefined, pieces: undefined as Lay['pieces'], size: undefined as Lay['picture'], asks: 0, wires: [] as string[], outputs: {} as Record<string, unknown>, /** The objects that have a picture. */ wired: ['Picture'], steps: [] as unknown[], blinks: 0, gestures: [] as string[], calls: 0, test: null as Projected | null, tests: 0, wants: [] as string[], keys: [] as string[] };
Object.assign(window, { demo }); addEventListener('keydown', e => demo.keys.push(e.key));
/** For the comparison with the engine: a picture through Show's own drawing, and a test picture. As PNG addresses. */
async function through(url: string, m: Mapping, w: number, h: number) {
  const i = new Image(); i.src = url; await i.decode(); const e = document.createElement('canvas'), gl = new ProjectorGL(e); gl.setSize(w, h, 1);
  gl.draw(i, { cornerPin: m.cornerPin, warp: mesh(m), softEdge: m.softEdge, gamma: m.gamma, colorGain: m.colorGain, blackLift: m.blackLift, aa: 4 }); const out = e.toDataURL(); gl.dispose(); return out;
}
/** The same for several objects. */
async function stacked(list: { url: string; m: Sheet['m'] }[], light: Partial<Mapping>, width: number, height: number) {
  const sheets = await Promise.all(list.map(async ({ url, m }) => { const picture = new Image(); picture.src = url; await picture.decode(); return { picture, m }; })), s = new Stack(), e = document.createElement('canvas'), gl = new ProjectorGL(e); gl.setSize(width, height, 1);
  gl.draw(s.draw(sheets, { width, height }, light), { cornerPin: flat().cornerPin, gamma: light.gamma, colorGain: light.colorGain, blackLift: light.blackLift }); const out = e.toDataURL(); gl.dispose(); s.dispose(); return out;
}
Object.assign(demo, { through, stacked, test1: async (...a: Parameters<typeof drawTest>) => (await drawTest(...a))?.toDataURL() });
/** The undo of the app: a real project, real edits, its history, and its rule for an input (renderer/app.tsx). */
const typing = () => document.activeElement instanceof HTMLElement && document.activeElement.matches('input:not([data-undo=document]),textarea');
const screenOf = (h: History) => h.now.room.outputs.wall as Screen;
function Demo() {
  const [h, setH] = useState(() => createHistory(autumn())), newest = useRef(h), [test, setTest] = useState<Projected | null>(null), [file, setFile] = useState<string | null>(null), [here, setHere] = useState(true), [lock, setLock] = useState(q.has('read')), [wide, setWide] = useState(false);
  const put = (n: History) => { newest.current = n; const o = screenOf(n); demo.mapping = o.mapping; demo.pieces = o.pieces; demo.size = o.picture; demo.outputs = n.now.room.outputs; demo.wires = n.now.root.wires.filter(w => w.to[0] === 'wall').map(w => w.to[1]); demo.steps = n.past; setH(n); };
  useEffect(() => {
    Object.assign(demo, { close: () => setHere(false), open: () => setHere(true), lock: setLock, set: (mapping?: Mapping, pieces?: Lay['pieces'], picture?: Lay['picture']) => { const p = autumn(), { width, height, name } = p.room.outputs.wall as Screen; put(createHistory({ ...p, room: { ...p.room, outputs: { ...p.room.outputs, wall: { kind: 'screen', name, width, height, ...mapping && { mapping }, ...pieces && { pieces }, ...picture && { picture } } } } })); } });
    const keys = (e: KeyboardEvent) => { if (e.key !== 'z' || !e.ctrlKey || typing()) return; e.preventDefault(); put(undo(newest.current)); }; addEventListener('keydown', keys); return () => removeEventListener('keydown', keys);
  }, []);
  const { mapping, pieces, picture: size, width, height } = screenOf(h), url = useMemo(() => test && URL.createObjectURL(new Blob([test.png as Uint8Array<ArrayBuffer>], { type: 'image/png' })), [test]);
  const change = (next: Change, gesture: string) => {
    demo.calls++; if (demo.gestures.at(-1) !== gesture) demo.gestures.push(gesture);
    const r = applyEdits(newest.current.now, editsFor('wall', screenOf(newest.current), next), libraryPins); if (!r.ok) { console.error(r.reason); return; }
    if (next.renamed) demo.wired = demo.wired.map(w => (w === next.renamed![0] ? next.renamed![1] : w));
    put(did(newest.current, r.project, gesture));
  };
  return <div className={`demo${q.has('only') ? ' only' : ''}`}>
    <div className="win" style={q.has('w') ? { width: +q.get('w')!, height: +q.get('h')! } : {}}>{here && <MapEditor id="wall" {...q.has('page') && { page: { screens: [{ id: 'wall', name: 'Left wall' }, { id: 'other', name: 'Right wall', parts: 3 }], choose: id => { demo.wants.push(id); }, details: <p>About this screen</p> } }} name="Left wall" raster={{ width: +(q.get('rw') ?? 1920), height: +(q.get('rh') ?? 1080) }} own={{ width, height }} pictureSize={size} onSpread={() => setWide(true)} picture={p => !p || p === 'Picture' ? picture() : demo.wired.includes(p) ? second : null} mapping={mapping} pieces={pieces} readOnly={lock} index={+(q.get('i') ?? 0)}
      onChange={change} onIdentify={() => { demo.blinks++; }}
      onTest={t => { demo.test = t; demo.tests++; setTest(t); }} calibration={file} onCalibration={w => { demo.wants.push(w); setFile(w === 'choose' ? 'Hall north.mpcdi' : null); }} />}</div>
    {wide && <SpreadDialog first="wall" beams={Object.entries(h.now.room.outputs).flatMap(([id, o]) => o.kind === 'screen' ? [{ id, output: o, raster: { width: 1920, height: 1080 } }] : [])} onClose={() => setWide(false)} onDone={edits => { setWide(false); const r = applyEdits(newest.current.now, edits, libraryPins); if (!r.ok) { console.error(r.reason); return; } put(did(newest.current, r.project, 'spread')); }} />}
    <div className="wall">{url ? <img src={url} alt="" /> : 'No test picture'}<pre>{JSON.stringify(pieces ? { mapping, picture: size, pieces } : mapping, (_, v) => typeof v === 'number' ? +v.toFixed(4) : v, 1)}</pre></div>
  </div>;
}
createRoot(document.getElementById('root')!).render(<Demo />);
