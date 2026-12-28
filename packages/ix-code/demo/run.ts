// A stand-in for the page that really runs the code (ix-scene): enough to see a starter move. The old code plays on until the new one is ready, and stays when that one is wrong.
import * as THREE from 'three';
import { layerPins } from '@artlux/ix-contracts';
import { taught, tinted } from '../../ix-scene/src/colour.ts';
import { plainly } from '../../ix-scene/src/plainly.ts';
import type { CodeProblem, CodeSettings, LiveValues } from '../src/index.tsx';

interface Layer { group: THREE.Object3D; camera?: THREE.Camera; update?(now: object): void; tap?(hit: object, emit: (name: string) => void): void }
interface Playing { set: CodeSettings; layer: Layer; scene: THREE.Scene; camera: THREE.Camera; since: number; inputs: Record<string, unknown> }
const seeded = (n: number) => () => { n = (n + 0x6d2b79f5) | 0; let t = Math.imul(n ^ (n >>> 15), 1 | n); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const TABLE = { width: 1660, height: 934 };

taught();
export class Runner {
  readonly renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  playing: Playing | null = null; problems: CodeProblem[] = []; made = 0; images = 0;
  /** For the tests: a time that stands still. */
  at: number | null = null;
  live: LiveValues = { inputs: {}, outputs: {}, fired: {} };
  picture: THREE.Texture | null = null;
  private asked = 0; private bad = '';
  onProblems: () => void = () => {};
  private say(list: CodeProblem[]) { const s = JSON.stringify(list); if (s === JSON.stringify(this.problems)) return; this.problems = list; this.onProblems(); }

  async load(set: CodeSettings): Promise<void> {
    const n = ++this.asked, lines = set.Code.split('\n').length;
    if (this.playing && this.playing.set.Code === set.Code && this.playing.set.Space === set.Space && this.playing.set.Width === set.Width && this.playing.set.Height === set.Height) { this.playing.set = set; this.pins(set.Pins); return; }
    const url = URL.createObjectURL(new Blob([set.Code], { type: 'text/javascript' }));
    try {
      const m = await import(/* @vite-ignore */ url) as { default?: (given: object) => unknown };
      if (n !== this.asked) return;
      if (typeof m.default !== 'function') throw new Error('It gives out no function make.');
      const stage = { width: set.Width, height: set.Height, space: set.Space, paper: (width = set.Width, height = set.Height) => { const c = document.createElement('canvas'); c.width = width; c.height = height; const texture = new THREE.CanvasTexture(c); texture.colorSpace = THREE.SRGBColorSpace; return { ctx: c.getContext('2d'), width, height, texture, mesh: new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: texture, transparent: true })), changed: () => { texture.needsUpdate = true; } }; } };
      const made = await m.default({ THREE, table: TABLE, stage, assets: {} }) as { layer(run: object): Layer };
      const layer = made.layer({ seed: 1, random: seeded(1) }), scene = new THREE.Scene();
      let camera = layer.camera;
      if (!(layer.group instanceof THREE.Object3D)) throw new Error('layer() gives no group.');
      scene.add(layer.group);
      if (!camera && set.Space === '2D') { const c = new THREE.OrthographicCamera(-set.Width / 2, set.Width / 2, set.Height / 2, -set.Height / 2, 0.1, 2000); c.position.z = 1000; camera = c; }
      if (!camera && set.Space === 'Table') { const c = new THREE.PerspectiveCamera(30, TABLE.width / TABLE.height, 1, 9000); c.position.set(TABLE.width / 2, 1743, TABLE.height / 2); c.up.set(0, 0, -1); c.lookAt(TABLE.width / 2, 0, TABLE.height / 2); camera = c; scene.add(new THREE.HemisphereLight(0xffffff, 0x445566, 2)); }
      if (!camera) { camera = new THREE.PerspectiveCamera(45, set.Width / set.Height, 0.1, 100); camera.position.z = 5; }
      this.playing = { set, layer, scene, camera, since: performance.now(), inputs: {} }; this.bad = ''; this.made++; this.live = { inputs: {}, outputs: {}, fired: {} }; this.pins(set.Pins); this.say([]);
    } catch (e) { if (n === this.asked) this.say([this.words(e, url, lines)]); } finally { URL.revokeObjectURL(url); }
  }
  private pins(text: string) { if (this.playing) this.playing.inputs = Object.fromEntries(layerPins(text).in.map(p => [p.name, p.kind === 'picture' ? this.picture : tinted(p.value)])); }
  private words(e: unknown, url: string, lines: number): CodeProblem { const x = e as Error, at = new RegExp(`${url.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}:(\\d+):(\\d+)`).exec(x.stack ?? ''), l = Number(at?.[1]); return { message: plainly(x.message ?? String(e)), ...(l > 0 && l <= lines && { line: l, column: Number(at![2]) }) }; }
  /** For each image that is seen. */
  draw(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    const p = this.playing;
    ctx.clearRect(0, 0, w, h);
    if (!p) return;
    const t = this.at === null ? performance.now() : p.since + this.at, known = layerPins(p.set.Pins);
    try {
      p.layer.update?.({ t, since: p.since, dt: 16, inputs: p.inputs, pucks: [], out: (name: string, v: unknown) => { if (!known.out.some(o => o.name === name)) throw new Error(`"${name}" is no output of this node.`); this.live.outputs![name] = v; }, emit: (name: string) => this.fire(name) });
      if (this.bad) { this.bad = ''; this.say([]); }
    } catch (e) { const x = e as Error, m = /blob:[^)\s]*:(\d+):(\d+)/.exec(x.stack ?? ''); if (this.bad !== x.message) { this.bad = x.message; this.say([{ message: plainly(x.message), ...(m && { line: Number(m[1]), column: Number(m[2]) }) }]); } }
    this.live.inputs = p.inputs;
    this.renderer.setSize(w, h, false); this.renderer.render(p.scene, p.camera); ctx.drawImage(this.renderer.domElement, 0, 0, w, h); this.images++;
  }
  fire(name: string) { this.live.fired![name] = performance.now(); }
}
