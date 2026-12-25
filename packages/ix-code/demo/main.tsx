// The page with a host that is only pretended. `?w=480&h=260`: a dock of that size. `?start=Shader`, `?empty`, `?read`, `?glsl=shader`, `?glsl=material`, `?slow` (the project answers later). Nothing is saved but the drafts.
import '@fontsource/ibm-plex-sans/latin-400.css';
import '@fontsource/ibm-plex-sans/latin-600.css';
import '@fontsource/ibm-plex-mono/latin-400.css';
import '@fontsource/ibm-plex-mono/latin-600.css';
import '../../../src/renderer/styles/tokens.css';
import '../src/code.css';
import './demo.css';
import * as THREE from 'three';
import { useEffect, useMemo, useReducer, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { CodePage, flushCode, STARTS } from '../src/index.tsx';
import type { CodeHow, CodeSettings } from '../src/index.tsx';
import { SHADER_STARTERS } from '@artlux/ix-contracts';
import { LIBRARY } from '../../ix-draw/src/shaders/lib.ts';
import { Glsl } from './glsl.ts';
import { Runner } from './run.ts';

const q = new URLSearchParams(location.search), from = STARTS.find(s => s.name === (q.get('start') ?? '3D'))!;
const blank = (code = '', pins = ''): CodeSettings => ({ Code: code, Pins: pins, Space: '3D', Width: 1920, Height: 1080 });
const glsl = q.get('glsl') as 'shader' | 'material' | null, shader = new Glsl();
const first: Record<string, CodeSettings> = { a: glsl && !q.has('empty') ? blank(SHADER_STARTERS[glsl]) : q.has('empty') ? blank() : { ...blank(from.code, from.pins), Space: from.space }, b: blank(STARTS[0]!.code, STARTS[0]!.pins) };
// What a film would be: a test picture.
const card = document.createElement('canvas'); card.width = 640; card.height = 360; { const x = card.getContext('2d')!, g = x.createLinearGradient(0, 0, 640, 360); g.addColorStop(0, '#204060'); g.addColorStop(1, '#e0a040'); x.fillStyle = g; x.fillRect(0, 0, 640, 360); x.fillStyle = '#fff'; x.font = '600 90px IBM Plex Sans'; x.fillText('LEFT', 40, 210); }

interface Step { nodes: Record<string, CodeSettings>; merge?: string }
const demo = { past: [] as Step[], now: { nodes: first } as Step, future: [] as Step[], how: [] as CodeHow[], refuse: '', look: q.has('read'), wired: [] as string[], typed: {} as Record<string, unknown>, node: 'a', keys: [] as string[], runner: new Runner(), shader, flush: flushCode, undo: () => {}, redo: () => {}, go: (_: string) => {}, outside: (_: Partial<CodeSettings>) => {}, hide: (_: boolean) => {}, set: () => demo.now.nodes[demo.node]!, stage: null as unknown };
Object.assign(window, { demo }); addEventListener('keydown', e => { if (!e.defaultPrevented || e.ctrlKey) demo.keys.push(e.key); });
demo.runner.picture = Object.assign(new THREE.CanvasTexture(card), { colorSpace: THREE.SRGBColorSpace });

function Demo() {
  const [, again] = useReducer((n: number) => n + 1, 0), [shown, setShown] = useState(true), r = demo.runner, set = demo.set();
  const put = (id: string, s: CodeSettings, merge?: string) => { if (merge === undefined || demo.now.merge !== merge) demo.past.push(demo.now); demo.now = { nodes: { ...demo.now.nodes, [id]: s }, ...(merge !== undefined && { merge }) }; demo.future = []; const f = () => again(); if (q.has('slow')) setTimeout(f, 60); else f(); };
  demo.undo = () => { const x = demo.past.pop(); if (x) { demo.future.push({ nodes: demo.now.nodes }); demo.now = { nodes: x.nodes }; again(); } };
  demo.redo = () => { const x = demo.future.pop(); if (x) { demo.past.push({ nodes: demo.now.nodes }); demo.now = x; again(); } };
  demo.go = id => { demo.node = id; again(); }; demo.outside = c => put(demo.node, { ...demo.set(), ...c }); demo.hide = x => setShown(!x);
  useEffect(() => { r.onProblems = shader.onProblems = again; }, []);
  useEffect(() => { if (!glsl) void r.load(set); else if (glsl === 'shader' && set.Code.trim()) shader.load(set.Code); }, [set]);
  const draw = useMemo(() => (c: CanvasRenderingContext2D, w: number, h: number) => (glsl ? shader : r).draw(c, w, h), []), id = demo.node;
  return <div className="demo" style={{ width: q.has('w') ? +q.get('w')! : '100%', height: q.has('h') ? +q.get('h')! : '100%' }}>{shown && <CodePage id={`demo/${id}`} code={set.Code} pins={set.Pins} space={set.Space} width={set.Width} height={set.Height} problems={glsl ? shader.problems : r.problems} {...(glsl ? { language: glsl, words: LIBRARY } : { values: () => r.live })} picture={glsl === 'material' ? null : draw} wired={(side, name) => demo.wired.includes(`${side} ${name}`)} typed={name => demo.typed[name]} readOnly={demo.look} autoFocus={q.has('empty')} onUndo={() => demo.undo()} onRedo={() => demo.redo()}
    onChange={(s, how) => { if (demo.refuse) return { reason: demo.refuse }; demo.how.push(how); put(id, s, how.merge); }} />}</div>;
}
createRoot(document.getElementById('root')!).render(<Demo />);
