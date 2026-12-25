// Where shaders are made ready before a visitor sees what needs them. A shader takes 20 to 200 ms, and a project can have hundreds: all
// at once the page stood still for 5 to 10 s, and the app took it for dead. So: a scene of its own, with the same number of lights as the
// table (a shader is written for a number of lights); the driver makes the shaders beside us; and what remains is done in small steps.
import { after } from './table-page/timers.ts';
import * as THREE from 'three';
import type { Drawn } from './inspect.ts';

/** For which lights shaders are written: how many of each kind, and whether glass may stand on the table. `key`: the same in one word. */
export interface Goal { key: string; budget: ReadonlyMap<string, number>; glass: boolean }
export const NO_GOAL: Goal = { key: 'not yet', budget: new Map(), glass: false };
export const isGlass = (m: unknown): boolean => ((m as THREE.MeshPhysicalMaterial | undefined)?.transmission ?? 0) > 0;

/** Of our work at a time. Then the page may draw an image, and answer. */
const SLICE_MS = 8, READY_MS = 20_000;
interface Switch { on(): void; off(): void }

export class Kiln {
  private readonly scene = new THREE.Scene();
  private readonly lights = new THREE.Group();
  /** Beside glass every other thing is drawn twice, the second time into a picture with other colours: that is another shader. */
  private readonly glass = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshPhysicalMaterial({ transmission: 1 }));
  /** Never on the canvas: this happens between two images, and would be seen. For three.js it must look like the canvas, or it writes other shaders. */
  private readonly small = new THREE.WebGLRenderTarget(64, 64, { samples: 4, colorSpace: THREE.SRGBColorSpace, internalFormat: 'RGBA8' });
  private readonly behind = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
  /** Not the camera of the table: three.js keeps the picture behind glass by camera, and would make it small and large again each time. */
  private readonly eye = new THREE.PerspectiveCamera();
  private readonly renderer: THREE.WebGLRenderer;
  private readonly door = new MessageChannel();
  private readonly waits: (() => void)[] = [];
  private until = 0;
  private many = 1;
  private readonly gl: WebGL2RenderingContext;
  private readonly parallel: { COMPLETION_STATUS_KHR: number } | null;
  private readonly drop: (p: WebGLProgram | null) => void;
  /** Ordered, and not known to be ready. */
  private readonly asked = new Set<WebGLProgram>();
  private readonly late = new Set<WebGLProgram>();
  private lit = '';
  closed = false;

  constructor(renderer: THREE.WebGLRenderer) {
    this.renderer = renderer;
    const gl = this.gl = renderer.getContext() as WebGL2RenderingContext, drop = this.drop = gl.deleteProgram.bind(gl), link = gl.linkProgram.bind(gl);
    this.parallel = gl.getExtension('KHR_parallel_shader_compile');
    const later = () => { this.ask(); if (this.late.size) after(later, 50); };
    // Nothing of a lost card may be asked about: there would never be an answer.
    renderer.domElement.addEventListener('webglcontextlost', () => { this.asked.clear(); this.late.clear(); });
    gl.linkProgram = p => { this.asked.add(p); link(p); };
    gl.deleteProgram = p => { if (!p || !this.asked.has(p)) { drop(p); return; } this.late.add(p); if (this.late.size === 1) after(later, 50); };
    (this.small as unknown as { isXRRenderTarget: boolean }).isXRRenderTarget = true;
    this.glass.frustumCulled = false;
    this.scene.add(this.lights, this.glass);
    this.door.port1.onmessage = () => { this.until = performance.now() + SLICE_MS; for (const f of this.waits.splice(0)) f(); };
  }
  /** Goes on when there is time. Not a timer: a page in the background gets one of those in a second. */
  readonly pace = (): Promise<void> => performance.now() < this.until ? Promise.resolve() : new Promise(q => { this.waits.push(q); this.door.port2.postMessage(0); });
  take(frame: THREE.Object3D): void { frame.visible = false; this.scene.add(frame); }
  light(goal: Goal, pads: (budget: ReadonlyMap<string, number>) => THREE.Light[]): void {
    if (this.lit === goal.key) return;
    this.lit = goal.key;
    for (const l of [...this.lights.children]) { l.removeFromParent(); (l as THREE.Light).dispose(); }
    this.lights.add(...pads(goal.budget));
  }

  /** Asks for the shaders of these things. The driver begins, and nobody waits. */
  async begin(things: Drawn[], camera: THREE.PerspectiveCamera, glass: boolean, fading: Switch, off: () => boolean, mend: () => void): Promise<void> {
    if (glass) things = [this.glass as Drawn, ...things]; // Ours is drawn beside them.
    for (let k = 0; k < things.length;) {
      await this.pace();
      if (off()) return;
      try {
        fading.on(); this.look(camera);
        while (k < things.length && performance.now() < this.until) {
          const o = things[k++]!, one = { traverse: (f: (o: THREE.Object3D) => void) => f(o), traverseVisible: () => {} } as unknown as THREE.Object3D;
          this.renderer.setRenderTarget(this.small); this.renderer.compile(one, this.eye, this.scene);
          if (glass && ![o.material].flat().some(isGlass)) { this.renderer.setRenderTarget(this.behind); this.renderer.compile(one, this.eye, this.scene); }
        }
      } catch { mend(); /* It is said when it is drawn. */ } finally { this.renderer.setRenderTarget(null); fading.off(); }
    }
  }
  /** Until the driver has made them all. */
  async ready(off: () => boolean): Promise<void> {
    const end = performance.now() + READY_MS;
    while (!off() && performance.now() < end) {
      this.ask();
      if (!this.asked.size) return;
      await new Promise(q => setTimeout(q, 10));
    }
  }
  /** From the moment a shader is ordered Chrome asks the driver by itself, and complains when it is gone by then. So one is deleted only after the answer. */
  private ask(): void {
    const gl = this.gl;
    for (const p of this.asked) if (!this.parallel || gl.isContextLost() || gl.getProgramParameter(p, this.parallel.COMPLETION_STATUS_KHR)) { this.asked.delete(p); if (this.late.delete(p)) this.drop(p); }
  }
  /** Uses each once: only then are its shapes, pictures and shadows on the card too. As many at a time as the card takes easily. */
  async draw(frame: THREE.Object3D, group: THREE.Object3D, things: Drawn[], camera: THREE.PerspectiveCamera, glass: boolean, fading: Switch, off: () => boolean, mend: () => void): Promise<void> {
    for (let k = 0; k < things.length;) {
      await this.pace();
      if (off()) return;
      const undo: (() => void)[] = [], some = new Set(things.slice(k, k + this.many)), began = performance.now();
      k += some.size;
      try {
        fading.on(); this.look(camera);
        group.traverse(o => {
          const light = (o as THREE.Light).isLight === true, t = o as Drawn;
          if (o.visible === light) { o.visible = !light; undo.push(() => { o.visible = light; }); }
          if (o.frustumCulled) { o.frustumCulled = false; undo.push(() => { o.frustumCulled = true; }); }
          if ((t.isMesh || t.isLine || t.isPoints || t.isSprite) && !some.has(t)) { const m = o.layers.mask; o.layers.mask = 0; undo.push(() => { o.layers.mask = m; }); }
        });
        frame.visible = true; this.glass.visible = glass;
        this.renderer.setRenderTarget(this.small);
        this.renderer.render(this.scene, this.eye);
      } catch { mend(); } finally { this.renderer.setRenderTarget(null); frame.visible = false; for (const u of undo) u(); fading.off(); }
      await this.done();
      const ms = performance.now() - began;
      this.many = ms < 6 ? this.many * 2 : ms > 16 ? Math.max(1, this.many >> 1) : this.many;
    }
  }
  /** Until the card has done what it was given. Otherwise the next image of the table would wait for all of it. */
  private async done(): Promise<void> {
    const gl = this.gl, f = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0), end = performance.now() + 2000;
    if (!f) return;
    gl.flush();
    while (!this.closed && !gl.isContextLost() && performance.now() < end && gl.getSyncParameter(f, gl.SYNC_STATUS) !== gl.SIGNALED) { this.until = 0; await this.pace(); }
    gl.deleteSync(f);
  }
  private look(camera: THREE.PerspectiveCamera): void { this.eye.copy(camera, false); this.eye.updateMatrixWorld(); }
  dispose(): void {
    this.closed = true;
    for (const l of this.lights.children) (l as THREE.Light).dispose();
    this.glass.geometry.dispose(); this.glass.material.dispose(); this.small.dispose(); this.behind.dispose();
  }
}
