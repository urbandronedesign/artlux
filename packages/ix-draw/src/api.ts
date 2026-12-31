// What the parts of ix-draw say to each other. 3D, 2D and shaders are written apart and meet only here.
//
//   core    keeps the nodes, asks each part to make, update and free what a node needs, joins them by their names (`Ref`), and draws pictures in the right order
//   three-d / two-d / shaders   one `Maker` for each `use` of the contract (ix-contracts draw.ts)
import type * as THREE from 'three';
import type { Colour, Drawn, Id, Picture, Point, RunId, Transform, Value } from '@artlux/ix-contracts';

/** `<run>/<node>`. */
export type Key = string;
/** For one image. `t - since` is the time since the block started. Never another clock, and never Math.random. */
export interface Now { t: number; dt: number; seed: number }

/**
 * A picture that a node can read: made by another node of ours, or by a film, an image, a feed. It may not be there yet.
 * PIXELS, the same everywhere: what a canvas and the engine hold. Colours as on a screen (sRGB-coded), PREMULTIPLIED by alpha, v up.
 * A sampler gives exactly these numbers (`colorSpace` is NoColorSpace), and a colour of a pin goes into a shader as it is. So red stays red through
 * everything. Who computes light (3D, a good blur) decodes and encodes by itself.
 */
export interface Texture { texture: THREE.Texture; width: number; height: number; /** Nothing in it is transparent: a film, a renderer with a whole background. */ opaque?: true; /** Its numbers are light and not coded for a screen: a .hdr file. */ light?: true; /** Drawn by us, so it is on the card and stays there. */ ours?: true; /** Goes up when its pixels are others. For who makes something of it that costs. */ readonly version?: number }

export interface Ctx {
  three: typeof THREE; renderer: THREE.WebGLRenderer;
  /** So many units of a picture are one millimetre of the hand that touches it. */ readonly hand: number;
  key: Key; run: RunId; node: Id; now: Now; /** When the run of this node started. */ since: number;
  /** Its settings alone. `input` of a Maker has both together, for a node whose pins are all ours; where the author names the pins (Shader, ShaderMaterial, ThreeJS) `input` has only theirs, and Width, Height, Code are read here. */
  set: Record<string, Value>;
  /** What another node made, from the name on a wire: an Object3D for an entity, a Material, a Camera, a Paint… Null: nothing there, or another kind. */
  get<T>(ref: Value | undefined): T | null;
  /** All of a `many` pin, in the order of the wires, without the empty ones. */
  all<T>(refs: Value | undefined): T[];
  /** The picture on a pin, as it is at `now`. It is drawn before whoever reads it. In a ring of pictures (a Feedback) one gets that of the image before. */
  picture(p: Value | undefined, o?: { /** It is seen small or at an angle (3D): with mipmaps. */ mips?: true }): Texture | null;
  /** A finger on a picture that this node shows, in units from the middle of that picture. True at `down`: something in it can be touched. It keeps what it came down on. */
  tap?(p: Value | undefined, at: Point, kind: Finger, finger: number): boolean;
  /** In `update`: a file or an image that was asked for is still being opened. The node is not ready, and `update` runs again. */ readonly coming: boolean;
  /** The same picture for a Canvas 2D: `g.drawImage(i.image, i.x, i.y, i.width, i.height, …)`. Use it at once: the next call may paint over it. */
  image(p: Value | undefined): { image: CanvasImageSource; x: number; y: number; width: number; height: number } | null;
  /** Draws a rectangle over the whole target with this material (uv 0 to 1, v up; `position` is already in clip space). No depth, no blending unless the material asks. */
  pass(material: THREE.Material, into: THREE.WebGLRenderTarget | null): void;
  /** Can `pass` draw with all of these without waiting for the driver? It begins to make those that are not there. */
  passes(all: readonly THREE.Material[]): boolean;
  /** Are these large textures on the card? A piece of them is sent in each image: until then `wait`. */
  sent(all: Iterable<THREE.Texture>): boolean;
  /** Copies a texture, pixel by pixel as it is, into a target. For a canvas: a CanvasTexture with `premultiplyAlpha = true` and NoColorSpace. */
  copy(from: THREE.Texture, into: THREE.WebGLRenderTarget): void;
  /** Draws a whole three.js scene of somebody else as on a canvas: antialiased, coded for the screen. */
  render(scene: THREE.Object3D, camera: THREE.Camera, into: THREE.WebGLRenderTarget): void;
  /** A target for a step in between, from the shared pool; `half`: half float, linear or not as you like. It keeps its picture until `update` runs again only if you `own` one yourself; this one is taken back after this image. */
  step(width: number, height: number, o?: { half?: boolean }): THREE.WebGLRenderTarget;
  /** The picture of a step was read for the last time: the next step may be drawn into it. Without it, a step comes back when the picture of the node is drawn. */
  done(step: THREE.Texture): void;
  /** A file of the project, read once and shared. Null while it loads; the node is updated again when it is there. */
  file<T>(path: Value | undefined, as: 'gltf' | /** An HdrSky (core/hdr.ts). */ 'sky' | /** An SvgArt (ix-contracts svg.ts). */ 'svg' | 'text' | 'bytes' | /** A FontFace, ready for Canvas 2D; without a path our own (family "ix Plex", 600 and 700). */ 'font' | /** A Font of three.js; without a path our own. */ 'letters'): T | null;
  /** Everything for the graphics card that this node makes. Freed with it, or when `fresh()` is called. */
  own<T extends { dispose(): void }>(thing: T): T;
  /** Frees all that was owned until now. */
  fresh(): void;
  /** One of them is not needed any more: freed now. */
  drop(thing: { dispose(): void }): void;
  /** Not ready yet (a shader that the driver still makes): the last picture stays, and `draw` is asked again. Say it instead of drawing. In `update`: that runs again for the next image. */
  wait(): void;
  /** In `update`: something still moves by itself, so that runs again for the next image. Unlike `wait`, the picture is ready as it is. */
  goOn(): void;
  /** How many copies it draws, for the numbers in the window. */
  copies(n: number): void;
  /** How large to draw now, 1 down to 0.5 of each side, so that a small card keeps up (core/fit.ts): for a 3D picture, which enlarges the result itself to the size of `into`. `why`: this one has to stay whole, in a few words for its author. Null: this page draws everything whole. */
  readonly smaller: ((why: string | null) => number) | null;
  /** In `draw`: the author's own view that is drawn now, instead of the camera of the patch. */
  view: View | null; /** Its author still has a picture of it as they turned it. */ readonly viewed: boolean;
  /** What is wrong with this node, in plain words, with the line of its code when there is one. It is forgotten before each update (or draw, when said there), so say it again as long as it is so. `of`: what another node gave, when that one is wrong: then it stands there. */
  problem(text: string, line?: number, of?: object): void;
  /** An output or an event of this node, as `out` and `emit` of a scene. */
  out(pin: string, value: Value): void; emit(pin: string, data?: Value): void;
}

/** Without `camera`: that of the patch, with the helpers on it. */
export interface View { camera?: Transform; angle?: number; helpers: boolean; /** Only this part of the picture, drawn as large as the whole one: `x`, `y` its middle in the units of the picture, `scale` how many times larger. */ part?: { x: number; y: number; scale: number };
  /** From another place than its Camera, without a change of the piece. A side: flat like a plan, and as far away that everything fits. */ from?: Side | { at: Point3; to: Point3 }; /** As far away as in the last picture, also when things were left out since. */ held?: boolean }
export type Side = 'front' | 'back' | 'left' | 'right' | 'top' | 'corner';
export type Point3 = readonly [number, number, number];
export type Finger = 'down' | 'move' | 'up' | 'cancel';
/** What a material node gives. `material` keeps its identity while its settings change. */
export interface Surface {
  material: THREE.Material;
  /** For its shadow, when it moves points or has holes: MeshDepthMaterial for a sun or a spot, MeshDistanceMaterial for a lamp. */
  depth?: THREE.Material; distance?: THREE.Material;
  /** Lists on its pins: one value for each copy. */
  each?: { colour?: Colour[]; opacity?: number[]; metalness?: number[]; roughness?: number[]; glow?: Colour[] };
  /** Glass, or nearly nothing: it throws no shadow. */
  clear?: boolean;
  /** One of its lists is empty: what is made of it is not drawn, and no finger finds it. */
  none?: boolean;
}
/** What a part gives to the core. `look`: how a thing of this kind is shown alone, for the pointer on a wire. */
export interface Part { makers: Maker<any>[]; look?: Partial<Record<string, (ctx: Ctx, thing: unknown, into: THREE.WebGLRenderTarget, now: Now) => void>>;
  /** For the table: these entities as Object3D's of its scene. `say`: what is wrong with one of them, or with one that lies in them. */ hang?(things: unknown[], key: string, now: Now, say: (thing: unknown, text: string) => void): THREE.Object3D[]; touch?(object: THREE.Object3D, instance: number | undefined, kind: Finger, finger: number, now: Now, at?: Point): boolean;
  /** After each image, also when nothing of this part was drawn: what is kept beside the nodes and was not used may go. `keep`: only what no node needs any more. */ end?(keep: boolean): void;
  /** Also when the graphics card was lost: what is kept beside the nodes. The part is used again afterwards. */ dispose?(): void }

/** How one `use` is drawn. `make` once; `update` when an input changed, a file or a node it reads changed, or for each image if `moves`. */
export interface Maker<S = unknown> {
  use: string;
  make(ctx: Ctx, input: Record<string, Value>): S;
  update(ctx: Ctx, state: S, input: Record<string, Value>): void;
  /** `update` computes on the graphics card: its time there counts for this node too (see `times`). */
  computes?: true;
  /** Its pins with pictures, for a node that is not in DRAW: a finger goes on to them, and it takes their size. */
  pictures?: string[];
  /** `Enabled` off: by itself nothing is given, and a picture is empty. With this the node looks at `Enabled` itself. */
  offToo?: true;
  /** A finger on its picture, in units from its middle, y down. True: something was touched. Without this it goes on to the pictures on its pins, as the filter moves them (core/picture.ts); a touch on a glow is a touch on what glows. */
  tap?(ctx: Ctx, state: S, input: Record<string, Value>, at: Point, kind: Finger, finger: number): boolean;
  /** No picture names it: it looks at things that a picture has, and tells the graph of them. It is updated after them, in each image in which one of them was. */
  watches?: true;
  /** What others get from its name. Stable as long as it can be: a new one updates all that hold it. */
  gives(state: S): unknown;
  /** For a node with a picture: draws it into this target, which has the size of the node (or of its input, for a filter without a size). */
  draw?(ctx: Ctx, state: S, input: Record<string, Value>, into: THREE.WebGLRenderTarget): void;
  /** It keeps a copy of what a wire gave it (*Soft*). Most things are changed in their place, and who only holds them sees it when they draw. A copy does not: so it is updated each time that one of them changed, not only when it gets another one. */
  copies?: true;
  moves?: true | ((input: Record<string, Value>, set: Record<string, Value>) => boolean);
  free?(state: S): void;
  /** For a node that draws things: brings `things` (null: its whole own picture), which it does not show yet, to the card without showing them, a step in each image. `send`: their pictures; false: not all are there, or some were sent just now, and the rest is for the next image. True: ready. `wait`: the driver still makes a shader. */
  ahead?(ctx: Ctx, state: S, input: Record<string, Value>, things: unknown[] | null, name: string, send: Send): boolean | 'wait';
  /** What it made for that name is not needed any more. */
  forget?(state: S, name: string): void;
}
export interface Send { (all: Iterable<THREE.Texture>): boolean }

// ── Copies: the one rule for lists ──
/** How many copies these pins ask for: the longest list; 1 without a list; 0 when a list is empty. Never more than MAX_COPIES. */
export type Count = (input: Record<string, Value>, pins: string[]) => number;
/** The value of a pin for copy `i`: a shorter list starts again from its first. */
export type Slice = <T extends Value>(v: T | T[] | undefined, i: number, or: T) => T;

/** The whole of it, as the studio page and the page of the table use it. */
export interface Drawer {
  /** So many units of a picture are one millimetre of the hand on it: a tap that moved further than a hand shakes is a pull. */ hand: number;
  /** Only what is new or changed, and the keys that are gone. */
  tell(changed: Drawn[], gone: Key[]): void;
  /** Draws these pictures and all they need, each once. The author's own view (see `view`) is a second picture: ask for `<key>#view`. A key that is not known (yet) is left out. */
  pictures(keys: Key[], now: Now): Map<Key, Texture>;
  /** The entities of the table's own scene: what these names stand for, updated for this image. */
  entities(refs: Value, now: Now): THREE.Object3D[];
  /** A picture of anything, for the pointer on a wire: an entity on a plain ground, a paint on a disc, a material on a ball. */
  look(ref: Value, size: number, now: Now): Texture | null;
  /** The author's own view in the window of a renderer; null: the camera of the patch. Never for a picture that goes to an output. */
  view(key: Key, view: View | null): void;
  /** `at`: in units, from the middle of the picture, y down. In the author's own view: `<key>#view`. */
  tap(key: Key, at: Point, kind: Finger, finger: number): boolean;
  /** On the table: a finger on one of the things that `entities` gave (those with `userData.touch`). `at`: in mm, from the left upper corner of the table, as things are placed there. */
  touch(object: THREE.Object3D, instance: number | undefined, kind: Finger, finger: number, at?: Point): boolean;
  /** Copies a picture onto the canvas of the renderer, y from the top, its alpha as it is, over nothing. The rest of the canvas is not touched. */
  show(picture: Texture | THREE.Texture, x: number, y: number, width: number, height: number): void;
  /** These files were saved again. */
  changed(files: readonly string[]): void;
  /** What is not as it should be yet: a file that is read, a shader that is made. */
  waiting(): Key[];
  said(): { problems: { key: Key; text: string; line?: number }[]; outs: { key: Key; pin: string; value: Value }[]; events: { key: Key; pin: string; data?: Value }[] };
  stats(): { nodes: number; copies: number; calls: number; triangles: number; ms: number; gpu: number | null; textures: number; geometries: number; /** On the graphics card, all together. */ bytes: number; /** Something that is not seen yet is still made ready. */ preparing: boolean;
    /** 3D pictures that are not drawn as usual: how large, of each side, or why this one stays whole while the card is too slow. */ sizes: Record<Key, number | string> };
  /** From now on, or no longer, what each node takes the graphics card is kept, for `times`. It measures nothing that is not measured anyway. */
  timing(on: boolean): void;
  /** Of the nodes that draw: one drawing of it, in ms, the mean of the last second; null: it was not drawn again. The author's own view counts only while nothing else of the node is drawn. `card` false: this card cannot say. Null when not asked (`timing`). */
  times(): DrawTimes | null;
  dispose(): void;
}
export interface DrawTimes { card: boolean; nodes: [Key, number | null][] }

/** What the page gives. */
export interface DrawerIn {
  /** Of the page. We draw only into targets of our own (and with `show`), and leave its settings as they were. */
  renderer: THREE.WebGLRenderer;
  /** The parts, and makers of the page itself. */
  makers?: Maker<any>[];
  /** A film on its moment, an image, a live feed, a scene that is not ours: a texture as three.js wants it (sRGB, straight alpha; `needsUpdate` for each new image). Null while it opens. */
  leaf?(p: Picture, now: Now, say?: (text: string) => void): Texture | null;
  /** A file of the project. It throws in plain words. */
  read?(path: string): Promise<Uint8Array>;
  /** Before each make, update and draw of a node: so the page can say who never ended. */
  busy?(key: Key): void;
  /** A reason not to run this node: asked before each update and each draw. Its last picture stays, and the text is said, until this gives null again. */
  aside?(key: Key, input: Record<string, Value>): string | null;
  /** For who plays a piece: what is wired and switched off is made ready beforehand, and stays, as long as no more than so many bytes lie on the card; what is begun by then is finished, up to a sixth more. Without this it goes some seconds after it was seen. */
  prepare?: { bytes: number };
  /** For who shows a piece live: on a card that is too slow the 3D pictures are drawn smaller and enlarged (core/fit.ts). Without this everything is drawn whole, as for a saved picture or a test. A function says the size itself, for who measures; null leaves it to us. */
  fit?: true | (() => number | null);
  /** The canvas of the renderer is seen by nobody: it may be made larger to hand a picture to Canvas 2D. */
  ownCanvas?: boolean;
  /** What one picture of this node cost the graphics card, in ms, some images later, for each drawing: with the author's own view open that is twice. The core itself stops what is too heavy (never for its first picture alone). A number given back counts instead: so a test can pretend. */
  cost?(key: Key, ms: number): number | void;
}
/** Names for an output. One that is no name any more would keep all others from the graph (ix-graph, given.ts). */
export const forWire = (names: readonly string[]): string[] => names.filter(n => n.length <= 200).slice(0, 500);
/** What *WorldToScreen* tells the graph on `#places`: at most so many places of each cloud of points, and so many clouds. ix-scene lets no more through. */
export const MOST_TOLD = 64, MOST_CLOUDS = 64;
/** After the key of a renderer: as the author sees it in the window. */
export const VIEW = '#view';
