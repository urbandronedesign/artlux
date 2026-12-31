// What every part of the canvas may use. One object that never changes, so nothing is drawn again because of it.
import { createContext, useContext, useSyncExternalStore } from 'react';
import type { Edit, Hand, Id, LibraryKind, MachinePath, PinsOf, Project } from '@artlux/ix-contracts';
import type { Docked, Library, Place } from './model.ts';
import type { Painter } from './live.ts';
import type { Waiting } from './search.ts';
import type { Cam, XY } from './geometry.ts';
import type { Desk } from './desk.ts';
import type { FilesSide } from './files.tsx';
import type { OutputsSide } from './room.ts';
import type { Looked } from './region.ts';
import type { Viewer } from './viewers.tsx';
import type { DesignView } from '@artlux/ix-puck';
import type { ContentView } from '@artlux/ix-content';
import type { Thing } from '@artlux/ix-content/uses';
export { endStep, gesture, stepOf } from './gesture.ts';

/** `trail`: from which copy of a part it was chosen, so the inspector shows the values of that one. */
export type Selection =
  | { is: 'nodes'; path: string; trail: Id[]; ids: Id[] }
  | { is: 'wire'; path: string; trail: Id[]; wire: string }
  | { is: 'state'; at: MachinePath; trail: Id[]; id: Id }
  | { is: 'arrow'; at: MachinePath; trail: Id[]; id: Id }
  | { is: 'channel'; id: Id }
  | { is: 'output'; id: Id }
  /** Clips, keys, marks or tracks of a Timeline. */
  | { is: 'things'; path: string; trail: Id[]; node: Id; ids: Id[] };
export type Side = 'bottom' | 'left' | 'right';
/** How one looks at a project. Never saved in it, never undone (build.md §3). Plain JSON, so the host can keep it on this PC. */
export interface View {
  panes: Place[]; active: number; split: number;
  dock: Side | null; lastDock: Side; /** What is in the dock. */ docked: Docked; dockSize: { bottom: number; side: number };
  tree: boolean; open: string[]; inspector: boolean;
  /** Which page of which puck UI the designer shows, and how large. */
  design: DesignView;
  /** Which kind the page *Controls* shows; at first the pucks. */
  control?: 'pucks' | 'touch' | 'people';
  /** Where the windows of the outputs stand, on their page and in the dock. */
  desk?: { page?: Desk | undefined; dock?: Desk | undefined };
  /** Which screen the page *Mapping* showed last. */
  mapped?: Id;
  /** Which Timeline the editor shows, and through which copy of its block. */
  line?: { path: string; node: Id; trail: Id[] };
  /** Whose code the page Code shows, and through which copy of its block. */
  code?: { path: string; node: Id; trail: Id[] };
  /** How each was looked at last: pixels for a millisecond, and the time at the left. */
  zooms?: Record<string, [number, number]>;
  /** How the page Content is looked at. */
  content?: ContentView;
  /** The windows with a live picture, the one in front last. */
  viewers?: Viewer[];
  /** Where a picture on a node was opened or folded by hand: `<path> <node>`; and the groups of pins that are open: `groupKey`. */
  folds?: Record<string, boolean>;
  /** What was added last, the newest first: `use`, or *new block*. */
  recent?: string[];
  /** The two halves one over the other: only in the help. */
  stack?: boolean;
  /** Which project this is, for what is copied from it. Made once, by chance. */
  origin?: string;
  /** The Library beside the canvas: open, and which source it shows. Absent: open. */
  lib?: { on: boolean; from: LibraryKind };
  /** The version of a block that the author does not want: *Keep mine*. By `block:<id>`. */
  mine?: Record<string, number>;
  /** Where each place was left, once the author moved its view. */
  cams?: Record<string, Cam>;
}
/** The host's canvas adds `design`: what the designer keeps is its own affair, and only its package knows how that begins. */
export const startView = (): Omit<View, 'design'> => ({ panes: [{ at: 'graph', trail: [] }], active: 0, split: 0.5, dock: null, lastDock: 'bottom', docked: 'channels', dockSize: { bottom: 176, side: 264 }, tree: false, open: ['root'], inspector: true });
export interface Adding { pane: number; path: string; trail: Id[]; x: number; y: number; at: XY; /** Of the view, for a node that is dragged out of the browser. */ zoom: number; waiting?: Waiting & { node: Id; pin: string } }
/** A wire that was begun beside the canvas: the graph takes it into the hand. */
export interface Begun { path: string; side: 'in' | 'out'; node: Id; pin: string; x: number; y: number }
/** The menu of a pin, or of a group. In pixels of the window. */
export interface PinMenu { path: string; node: Id; side: 'in' | 'out'; pin?: string; group?: string; x: number; y: number }
export interface Now { sel: Selection | null; /** The times of the nodes are shown, asked for by this wire. */ timing?: { path: string; id: string } | null; menu?: PinMenu | null; /** The group whose name is written now: its `groupKey`. */ naming?: string | null; wire: { path: string; id: string; trail?: Id[] } | null; channel: Id | null; adding: Adding | null; begun: Begun | null; /** A Note that is written now. */ write: Id | null; toast: { text: string; n: number } | null; /** What of a pasted scene could not be done: there until it is closed. */ notes?: { title: string; lines: string[] } | null; /** The block that is being kept in a library: `block:<id>`. */ keep?: string | null; /** Details is to ask about the new version of this one: *Update first* of *Keep*. */ update?: string | null }

export interface Store<T> { get: () => T; set: (change: Partial<T>) => void; subscribe: (fn: () => void) => () => void }
export function createStore<T extends object>(first: T): Store<T> {
  let v = first;
  const fns = new Set<() => void>();
  return { get: () => v, set: c => { if (Object.entries(c).every(([k, x]) => Object.is(v[k as keyof T], x))) return; v = { ...v, ...c }; for (const f of [...fns]) f(); }, subscribe: f => { fns.add(f); return () => { fns.delete(f); }; } };
}

/** A first thing to put in an empty project. */
export interface Start { name: string; edits: Edit[] }
/** The Timeline editor that is open: keys that belong to it reach it wherever the hand was last. */
export interface LineHandle { key: (e: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'shiftKey' | 'altKey' | 'preventDefault' | 'stopPropagation'>) => void; copy: () => object | null; paste: (what: unknown) => void; remove: () => void }
export interface CanvasApi {
  readonly project: Project;
  readonly pins: PinsOf;
  readonly lib: Library;
  readonly painter: Painter;
  readonly starts: readonly Start[];
  /** Which run of each frame is shown. */
  readonly looked: Looked;
  /** The project is only looked at: `send` refuses. */
  readonly readOnly: boolean;
  /** The real outputs and the files, as they are now: asked, not followed. */
  readonly outputs: OutputsSide | undefined;
  readonly files: FilesSide | undefined;
  /** Absent while one only looks. */
  readonly history: { undo: () => void; redo: () => void } | undefined;
  /** Like `send`, but the reason comes back instead of being shown, and what a hand is trying is left alone. Null: done. */
  write: (edits: Edit[], merge?: string) => string | null;
  readonly line: { current: LineHandle | null };
  /** The help: everything stays in view when a panel opens. */
  readonly small: boolean;
  /** Kept by the host. */
  readonly view: Store<View>;
  /** Forgotten with the window. */
  readonly now: Store<Now>;
  /** These become nodes in the middle of the canvas that is open. */
  put: (things: Thing[]) => void;
  /** False: refused, and the reason was said. `merge`: the gesture, so a drag is one step to undo. */
  send: (edits: Edit[] | { reason: string }, merge?: string) => boolean;
  /** From now to `release`, `send` only shows: the last edits stay beside the project, so a drag is one step whatever others do meanwhile, and giving it up leaves nothing. */
  hold: () => void;
  release: (keep: boolean) => void;
  hand: (h: DistributiveOmit<Hand, 't'>) => void;
  say: (text: string) => void;
  select: (s: Selection | null) => void;
  go: (place: Place, pane?: number) => void;
  /** One level up, with what one was in selected. */
  leave: (pane?: number) => void;
  beside: (place: Place) => void;
  /** Goes to a thing wherever it is, and selects it. False: no node uses that part, and it was said. */
  show: (path: string, node: Id | null, more?: { machine?: Id[]; state?: Id; arrow?: Id }) => boolean;
  /** A wire from this pin is in the hand, wherever one was: the next click ends it. */
  wire: (from: Begun) => void;
}
type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
export const Api = createContext<CanvasApi | null>(null);
export const useApi = (): CanvasApi => useContext(Api)!;
export function useStore<T extends object, R>(s: Store<T>, pick: (v: T) => R): R {
  return useSyncExternalStore(s.subscribe, () => pick(s.get()));
}

let seen: { x: number; y: number; all: Element[] } | null = null;
/** What lies at a point, the first on top. Asked once for each event: in a large graph the browser needs long for it. */
export function pile(x: number, y: number): Element[] {
  if (seen?.x !== x || seen.y !== y) { seen = { x, y, all: document.elementsFromPoint(x, y) }; queueMicrotask(() => { seen = null; }); }
  return seen!.all;
}
export const under = (x: number, y: number, css: string): HTMLElement | null => { for (const e of pile(x, y)) { const t = e.closest<HTMLElement>(css); if (t) return t; } return null; };
