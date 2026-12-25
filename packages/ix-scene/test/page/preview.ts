// The live preview for authors: preview.cjs serves it. One scene, as the app draws it, with a control for each input.
import type { PuckPose, TableEvent, Value } from '@artlux/ix-contracts';
import type * as THREE from 'three';
import { SceneHost, type SceneIn, type SceneOut } from '../../src/index.ts';
import { readAbout } from '../../src/file.ts';
import { serverFiles } from './files.ts';

const $ = <T extends HTMLElement = HTMLInputElement>(id: string) => document.getElementById(id) as T;
const folder = new URLSearchParams(location.search).get('scene')!, table = { width: 1660, height: 934 }, files = serverFiles();
const canvas = document.createElement('canvas'), host = new SceneHost(canvas, files, { strict: true }), stage = $<HTMLDivElement>('stage'), box = $<HTMLDivElement>('table');
box.prepend(canvas);
function fit(): void {
  const k = Math.min(stage.clientWidth / table.width, stage.clientHeight / table.height), w = Math.floor(table.width * k), h = Math.floor(table.height * k);
  box.style.width = `${w}px`; box.style.height = `${h}px`;
  if (w && h) host.resize(Math.round(w * devicePixelRatio), Math.round(h * devicePixelRatio));
}
new ResizeObserver(fit).observe(stage); fit();

// ── Inputs ──
const values: Record<string, Value> = {};
const hex = (v: Value): string => { const c = v as { r: number; g: number; b: number }; return `#${[c.r, c.g, c.b].map(x => Math.round(Math.min(1, Math.max(0, x)) * 255).toString(16).padStart(2, '0')).join('')}`; };
/** Built again at each save: what was set stays, if the input is still there and of the same kind. */
let kinds = '';
async function controls(): Promise<void> {
  const { about } = readAbout(new TextDecoder().decode(await files.read(`${folder}/scene.json`)));
  if (!about) return;
  $('name').textContent = document.title = about.name || folder;
  const now = JSON.stringify(about.inputs);
  if (now === kinds) return;
  kinds = now;
  const all = $('inputs'), old = { ...values };
  all.replaceChildren(); for (const k of Object.keys(values)) delete values[k];
  for (const i of about.inputs) {
    const label = document.createElement('label'), line = document.createElement('span'), say = document.createElement('output');
    line.append(i.name, say); label.append(line);
    const start = typeof old[i.name] === typeof i.value && old[i.name] !== undefined ? old[i.name]! : i.value!, set = (v: Value) => { values[i.name] = v; say.textContent = typeof v === 'object' ? '' : `${v}${i.unit ? ` ${i.unit}` : ''}`; };
    const field = (type: string, at: string, read: (e: HTMLInputElement) => Value, more = {}) => { const e = Object.assign(document.createElement('input'), { type, name: i.name, ...more }); if (type === 'checkbox') e.checked = start === true; else e.value = at; e.oninput = () => set(read(e)); label.append(e); };
    if (i.kind === 'number') { const min = i.min ?? 0, max = i.max ?? Math.max(1, Number(i.value) * 2); field('range', String(start), e => Number(e.value), { min: String(min), max: String(max), step: 'any' }); }
    else if (i.kind === 'switch') field('checkbox', '', e => e.checked);
    else if (i.kind === 'colour') field('color', hex(start), e => { const n = parseInt(e.value.slice(1), 16); return { r: (n >> 16) / 255, g: (n >> 8 & 255) / 255, b: (n & 255) / 255 }; });
    else if (i.kind === 'choice') { const e = document.createElement('select'); e.name = i.name; for (const c of i.choices ?? []) e.append(new Option(c, c, false, c === start)); e.oninput = () => set(e.value); label.append(e); }
    else if (i.kind === 'text') field('text', String(start), e => e.value);
    else field('text', JSON.stringify(start), e => { try { return JSON.parse(e.value) as Value; } catch { return values[i.name] ?? i.value!; } }); // A point or a list, as JSON.
    set(start); all.append(label);
  }
}

// ── Pucks and fingers ──
const pucks = ([1, 2] as const).map(n => {
  const e = document.createElement('div'), p: PuckPose = { puck: n, at: { x: table.width * (n === 1 ? 0.35 : 0.65), y: table.height / 2 }, angle: 0, turned: 0, state: 'here' }, on = $(`puck${n}`);
  e.className = 'puck off'; e.id = `ring${n}`; e.textContent = String(n);
  const show = () => { e.classList.toggle('off', !on.checked); e.style.left = `${p.at.x / table.width * 100}%`; e.style.top = `${p.at.y / table.height * 100}%`; e.style.rotate = `${p.angle}deg`; };
  on.onchange = show;
  e.onpointerdown = d => { d.stopPropagation(); e.setPointerCapture(d.pointerId); };
  e.onpointermove = d => { if (!e.hasPointerCapture(d.pointerId)) return; const at = place(d); p.at = { x: Math.min(table.width, Math.max(0, at.x)), y: Math.min(table.height, Math.max(0, at.y)) }; show(); };
  e.addEventListener('wheel', w => { w.preventDefault(); const d = Math.sign(w.deltaY) * 5; p.turned += d; p.angle = (p.angle + d + 360) % 360; show(); }, { passive: false });
  box.append(e); show();
  return { p, on };
});
const place = (e: PointerEvent) => { const r = box.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * table.width, y: (e.clientY - r.top) / r.height * table.height }; };
let touches: TableEvent[] = [];
const finger = (phase: 'down' | 'move' | 'up' | 'cancel') => (e: PointerEvent) => { if (phase === 'move' && !e.buttons) return; if (phase === 'down') canvas.setPointerCapture(e.pointerId); touches.push({ kind: 'finger', id: e.pointerId, phase, at: place(e) }); };
canvas.onpointerdown = finger('down'); canvas.onpointermove = finger('move'); canvas.onpointerup = finger('up'); canvas.onpointercancel = finger('cancel');

// ── Time and pictures ──
let t = 0, since = 0, before = performance.now(), run = 1, out: SceneOut | null = null, told = '', wait = 0;
$<HTMLButtonElement>('again').onclick = () => { since = t; run++; };
$('fade').oninput = () => { $('fadeOut').textContent = $('fade').value; };
const costs: number[] = [];
function image(now: number): void {
  // A page that was hidden goes on where it stood.
  if (!$('stop').checked) t += Math.min(100, now - before);
  before = now;
  const p = { kind: 'scene' as const, run, node: 'layer' }, k = Number($('fade').value), pic = k >= 1 ? p : { kind: 'mix' as const, a: null, b: p, amount: k }, back = $('back').checked;
  const i: SceneIn = { t, seed: 1, table, background: back ? pic : null, scene: back ? null : pic, layers: [{ run, node: 'layer', file: folder, since, inputs: { ...values } }], pucks: pucks.filter(x => x.on.checked).map(x => x.p), touches };
  touches = [];
  out = host.draw(i);
  for (const e of out.events) { const line = document.createElement('div'); line.textContent = `${e.pin}${e.data === undefined ? '' : `: ${JSON.stringify(e.data)}`}`; $('events').prepend(line); while ($('events').children.length > 8) $('events').lastChild!.remove(); }
  const all = out.problems.map(q => `${q.level}\t${q.text.replace(`${folder}: `, '')}`), text = [...new Set(all)].join('\n');
  // Written only when it changes, so that it can be read and copied.
  if (text !== told) { told = text; $('problems').replaceChildren(...(text ? text.split('\n') : []).map(l => { const [level = '', ...words] = l.split('\t'), d = document.createElement('div'); d.className = level; d.textContent = words.join('\t'); return d; })); }
  costs.push(out.measure.update);
  if (++wait % 30 === 0) { const s = costs.splice(0).sort((a, b) => a - b); $('cost').textContent = `update: ${s[s.length >> 1]!.toFixed(1)} ms · graphics card: ${out.measure.gpu?.toFixed(1) ?? '?'} ms · ${out.measure.triangles} triangles`; }
}
const loop = (now: number) => { image(now); requestAnimationFrame(loop); };

await controls().catch(() => {});
await host.load([folder], table);
// Its lights only shine as a background.
image(performance.now());
for (const { layer } of (host as unknown as { live: Map<string, { layer: { group: THREE.Object3D } }> }).live.values()) layer.group.traverse(o => { if ((o as THREE.Light).isLight) $('back').checked = true; });
new EventSource('/changes').onmessage = async () => { await controls().catch(() => {}); await host.reload(folder); saves++; };
let saves = 0;
// Not Object.assign: it would read `saves` once, now.
Object.defineProperties(window, Object.getOwnPropertyDescriptors({ ready: true, values, get saves() { return saves; } }));
requestAnimationFrame(loop);
