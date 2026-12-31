// On the table: what authors patch (a Group, a Box, a Touchable) stands in the scene beside the layers. ix-draw makes the things; the host keeps the light, the camera, the fades and the fingers.
// The code of a *ThreeJS* on the table goes through here too, so it may hang in a Group. The host runs it, as each layer.
import * as THREE from 'three';
import { codeScene, SHADER_MATERIAL, THREE_CODE } from '@artlux/ix-contracts';
import type { Drawn, Id, Picture, Point, Ref, RunId, Value } from '@artlux/ix-contracts';
import { createDrawer, noCard } from '@artlux/ix-draw';
import type { Drawer, Finger, Maker, Now, Texture } from '@artlux/ix-draw/api';
import type { SceneFiles } from './assets.ts';
import { codeHears } from './code.ts';
import { MOST_LIVE } from './link-parts.ts';
import type { CodeTap, SceneEvent, SceneGave, SceneProblem } from './host.ts';
import { freeCopies, holdsScene, Lender } from './lend.ts';
import type { Copies } from './lend.ts';
import type { LayerIn } from './life.ts';
import { flatIn } from './flat.ts';
import { layerKey } from './mix.ts';
import type { Pictures } from './pictures.ts';

/** So much may lie on the graphics card beside what is seen: a venue often has a card of 6 or 8 GB, and the next project of a show is loaded beside this one. */
const USUAL_BYTES = 2e9;
const LAYER = 'artlux/layer@1', TABLE = 'artlux/table@1';
/** The picture that lies flat under everything: for the drawer one more node, with it on its pin. No node of an author has such a name. */
const FLAT = { run: 0, node: '#background' }, FLAT_KEY = layerKey(FLAT.run, FLAT.node);
interface Node { key: string; holder: THREE.Group; at: number; copies: Copies; lent: Map<string, THREE.Texture | null> }
const splitKey = (key: string): { run: RunId; node: Id } => { const i = key.indexOf('/'); return { run: Number(key.slice(0, i)), node: key.slice(i + 1) }; };

/** A picture of its own, and nothing for the scene. The page of the studio draws it (link-parts.ts, `CodeLook`): in a process of its own, so a slow code stops neither the table nor the pages of the pucks. */
const draws = (d: Drawn | undefined): boolean => d?.use === THREE_CODE && codeScene(d.set).space !== 'Table';

export class Guests {
  /** Hangs in the scene of the table. */
  readonly root = new THREE.Group();
  private readonly drawer: Drawer;
  private readonly lender: Lender;
  private readonly nodes = new Map<string, Node>();
  private readonly drawn = new Map<string, Drawn>();
  /** *Layers* that show a picture of the patch: the drawer hears of them only because of it. */
  private layers = new Set<string>();
  private turn = 0;
  private swept = 0;
  private down: { id: number; key: string | null }[] = [];
  /** Fingers on code of the studio, and which such pictures were asked for in this image. */
  private taps: CodeTap[] = [];
  private hit: string | null = null;
  private readonly shown = new Set<string>();
  private under: Picture | null = null;
  private flat: Texture | null = null;

  constructor(renderer: THREE.WebGLRenderer, pictures: Pictures, files: SceneFiles, busy: (what: string) => void, memory = USUAL_BYTES, fit?: true) {
    this.lender = new Lender(pictures);
    const maker = (use: string): Maker<Node> => ({
      use, moves: true,
      make: ctx => { const n: Node = { key: ctx.key, holder: new THREE.Group(), at: 0, copies: new Map(), lent: new Map() }; this.nodes.set(ctx.key, n); return n; },
      draw: (ctx, n, _, into) => {
        const mine = draws(this.drawn.get(n.key));
        if (mine) { this.shown.add(n.key); if (this.shown.size > MOST_LIVE) ctx.problem(`The table shows ${MOST_LIVE} pictures of ThreeJS nodes at once, and there are more. Draw several things in one of them.`); }
        const t = mine ? ctx.picture({ kind: 'live', from: 'code', source: n.key } as unknown as Value) : null;
        if (t) { ctx.copy(t.texture, into); return; }
        if (mine && pictures.comes(n.key)) ctx.wait();
        renderer.setRenderTarget(into); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.setRenderTarget(null);
      },
      // Whether something lies under the finger is known only there, and later: so code that hears fingers takes it.
      tap: (_, n, __, at, tap, finger) => {
        const d = this.drawn.get(n.key);
        if (!draws(d) || tap === 'down' && !codeHears(d!)) return false;
        this.taps.push({ ...splitKey(n.key), at, tap, finger });
        if (tap === 'down') this.hit = n.key;
        return true;
      },
      update: (ctx, n, input) => {
        if (n.at === this.turn) return;
        n.at = this.turn; n.lent.clear();
        for (const [name, v] of Object.entries(input)) if (typeof v === 'object' && v !== null && holdsScene(v as Picture)) n.lent.set(name, this.lender.give(ctx, n.copies, name, v as Picture));
      },
      gives: n => n.holder,
      free: n => { freeCopies(n.copies); n.holder.removeFromParent(); n.holder.clear(); if (this.nodes.get(n.key) === n) this.nodes.delete(n.key); },
    });
    const flat: Maker<null> = { use: TABLE, pictures: ['Background'], moves: true, make: () => null, update: () => {}, gives: () => null, draw(ctx, _, input, into) { const t = ctx.picture(input.Background); if (t) ctx.copy(t.texture, into); else { renderer.setRenderTarget(into); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.setRenderTarget(null); } } };
    // Of a thousand boxes none can hang for ever: to say each one would cost more than to draw it.
    this.drawer = createDrawer({ renderer, makers: [maker(THREE_CODE), maker(LAYER), flat], leaf: (p, _, say) => pictures.single(p, say ?? (() => {}), true), read: f => files.read(f), prepare: { bytes: memory }, ...(fit ? { fit } : noCard(renderer) && { cost: () => 0 }), busy: key => { if (this.drawn.get(key)?.use === SHADER_MATERIAL) busy(key); } });
  }
  told(changed: readonly Drawn[], gone: readonly string[]): void {
    for (const k of gone) this.drawn.delete(k);
    for (const d of changed) this.drawn.set(layerKey(d.run, d.node), d);
    // The names of its inputs are the author's own: "Enabled" or "Width" would mean something there.
    this.drawer.tell(changed.map(d => { if (!draws(d)) return d; const { width, height } = codeScene(d.set); return { ...d, in: {}, set: { Width: width, Height: height } }; }), [...gone]);
  }
  /** Is it a picture that lies flat (a Renderer, a film, a mix of them), and no layer of the 3D scene? */
  isFlat(p: Picture | null): boolean { return flatIn(p, k => { const use = this.drawn.get(k)?.use; return use !== undefined && (use !== THREE_CODE || draws(this.drawn.get(k))); }); }
  /** The picture under everything, brought up to date. Null: none. */
  background(p: Picture | null, now: Now): void {
    if (p === null) { if (this.under) this.drawer.tell([], [FLAT_KEY]); this.under = this.flat = null; if (performance.now() - this.swept > 1000) { this.swept = performance.now(); this.drawer.pictures([], now); /* It gives back what is not used any more only when it is asked. */ } return; }
    if (JSON.stringify(p) !== JSON.stringify(this.under)) { this.under = p; this.drawer.tell([{ ...FLAT, use: TABLE, in: { Background: p as unknown as Value }, set: {}, since: 0 }], []); }
    this.flat = this.drawer.pictures([FLAT_KEY], now).get(FLAT_KEY) ?? null;
  }
  /** Onto the canvas, stretched over all of it, as a screen does. False: there is none. */
  paint(width: number, height: number, mm: number): boolean { this.drawer.hand = 1000 / mm; if (!this.flat) return false; this.drawer.show(this.flat, 0, 0, width, height); return true; }
  /** A finger that nothing in the scene wanted. `x`, `y`: 0 to 1 of the table. */
  tap(x: number, y: number, kind: Finger, id: number): void {
    if (!this.under) return;
    this.hit = null;
    const wide = this.flat ? this.flat.width / this.flat.height : 16 / 9, yes = this.drawer.tap(FLAT_KEY, { x: (x - 0.5) * 1000 * wide, y: (y - 0.5) * 1000 }, kind, id);
    if (yes && kind === 'down') this.down.push({ id, key: this.hit });
  }
  /** Brings everything up to date for this image. Gives the names of the code that hangs somewhere in it. */
  enter(now: Now, things: readonly Ref[], layers: readonly LayerIn[]): Set<string> {
    this.turn++; this.down = []; this.shown.clear();
    const mine = layers.filter(l => l.file !== null && !this.drawn.has(layerKey(l.run, l.node)) && Object.values(l.inputs).some(v => typeof v === 'object' && v !== null && holdsScene(v as Picture))), here = new Set(mine.map(l => layerKey(l.run, l.node)));
    const gone = [...this.layers].filter(k => !here.has(k));
    if (mine.length || gone.length) this.drawer.tell(mine.map(l => ({ run: l.run, node: l.node, use: LAYER, in: l.inputs, set: {}, since: l.since })), gone);
    this.layers = here;
    const all = things.length || mine.length ? this.drawer.entities([...things, ...mine.map((l): Ref => ({ kind: 'ref', of: 'entity', run: l.run, node: l.node }))] as unknown as Value, now) : [];
    for (const o of [...this.root.children]) if (!all.includes(o)) this.root.remove(o);
    for (const o of all) if (o.parent !== this.root) this.root.add(o);
    return new Set([...this.nodes.values()].flatMap(n => (this.hangs(n) && !here.has(n.key) ? [n.key] : [])));
  }
  /** Not by `at`: the same moment drawn once more brings no news, so nobody is updated, and all of it still hangs there. */
  private hangs(n: Node): boolean { for (let o: THREE.Object3D | null = n.holder; o; o = o.parent) if (o === this.root) return true; return false; }
  /** Where the code of this node hangs. Undefined: in the scene itself. */
  home(key: string): THREE.Object3D | undefined { const n = this.nodes.get(key); return n && this.hangs(n) && !this.layers.has(key) ? n.holder : undefined; }
  /** The picture on this input, when a node of the patch draws it. Undefined: it is another kind. */
  picture(key: string, name: string): THREE.Texture | null | undefined { const n = this.nodes.get(key); return n && this.hangs(n) ? n.lent.get(name) : undefined; }
  touch(o: THREE.Object3D, instance: number | undefined, kind: Finger, id: number, at: Point): void { const yes = this.drawer.touch(o, instance, kind, id, at); if (yes && kind === 'down') this.down.push({ id, key: null }); }
  /** What was said in this image. After it was drawn. */
  said(): { gave: SceneGave[]; events: SceneEvent[]; problems: SceneProblem[]; touched: { id: number; run: RunId; node: Id }[]; waiting: string[]; code: CodeTap[] } {
    const { outs, events, problems } = this.drawer.said(), all = new Map<string, SceneGave>();
    for (const { key, pin, value } of outs) { let g = all.get(key); if (!g) all.set(key, g = { ...splitKey(key), values: {} }); g.values[pin] = value; }
    const on = outs.find(x => x.pin === 'Down' && x.value === true)?.key ?? events[0]?.key;
    const code = this.taps; this.taps = [];
    return {
      code, gave: [...all.values()], events: events.map(({ key, pin, data }) => ({ ...splitKey(key), pin, ...(data !== undefined && { data }) })), problems: problems.map(({ key, text, line }) => ({ level: 'warning' as const, text, ...splitKey(key), ...(line !== undefined && { line }) })),
      touched: this.down.flatMap(d => { const k = d.key ?? on; return k === undefined ? [] : [{ id: d.id, ...splitKey(k) }]; }), waiting: this.drawer.waiting(),
    };
  }
  /** See `Drawer.times`. */
  timing(on: boolean): void { this.drawer.timing(on); }
  times() { return this.drawer.times(); }
  card(): { bytes: number; preparing: boolean; sizes: Record<string, number | string> } { const { bytes, preparing, sizes } = this.drawer.stats(); return { bytes, preparing, sizes }; }
  changed(files: readonly string[]): void { this.drawer.changed(files); }
  dispose(): void { this.drawer.dispose(); this.lender.dispose(); this.root.removeFromParent(); }
}
