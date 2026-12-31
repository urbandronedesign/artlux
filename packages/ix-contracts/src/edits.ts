// Every change to a document, whoever makes it: the canvas, the inspector, Claude through MCP. Same commands, same checks, one undo.
import type { Id, PuckId, Value } from './values.ts';
import type { Arrow, Channel, GraphNode, InputValue, Output, Part, PinRef, Project, SavedMapping, State, StateRef } from './document.ts';
import type { Origin, Sheet } from './blocks.ts';
import type { PinsOf } from './nodes.ts';
import type { Region } from './regions.ts';
import type { RoomDevice } from './talk.ts';
import type { TableThing } from './objects.ts';
import type { RoomArea } from './area.ts';

/** Which graph: 'root', 'block:<part>' or 'puck:<part>'. */
export type GraphPath = string;
/** Which machine: the automata node, then the states to go through. */
export interface MachinePath { graph: GraphPath; node: Id; inside?: Id[] }

export type Edit =
  | { do: 'addNode'; graph: GraphPath; id: Id; node: GraphNode }
  | { do: 'removeNode'; graph: GraphPath; id: Id }
  | { do: 'moveNode'; graph: GraphPath; id: Id; at: [number, number] }
  | { do: 'renameNode'; graph: GraphPath; id: Id; name: string }
  /** null: every puck. */
  | { do: 'setPuck'; graph: GraphPath; id: Id; puck: PuckId | null; /** The block with which it comes and goes. null: always there. Absent: as it was. */ during?: Id | null; /** The states with which it comes and goes, instead of a block. null: none. Absent: as it was. */ states?: StateRef[] | null }
  | { do: 'setSetting'; graph: GraphPath; id: Id; name: string; value: Value }
  /** null puts back the default. A wire on that input is removed. */
  | { do: 'setInput'; graph: GraphPath; id: Id; name: string; input: InputValue | null }
  /** On a value input that has a wire, the new one replaces it. */
  | { do: 'connect'; graph: GraphPath; from: PinRef; to: PinRef }
  | { do: 'disconnect'; graph: GraphPath; from: PinRef; to: PinRef }
  | { do: 'addState'; machine: MachinePath; id: Id; state: State }
  | { do: 'changeState'; machine: MachinePath; id: Id; change: Partial<Pick<State, 'name' | 'at'>> & { end?: true | null; play?: Id | null; inside?: State['inside'] | null; sets?: State['sets'] | null } }
  | { do: 'removeState'; machine: MachinePath; id: Id }
  | { do: 'setFirst'; machine: MachinePath; id: Id }
  | { do: 'addArrow'; machine: MachinePath; arrow: Arrow; before?: Id }
  | { do: 'changeArrow'; machine: MachinePath; id: Id; change: Partial<Pick<Arrow, 'from' | 'to' | 'when' | 'fade'>> & { if?: Arrow['if'] | null } }
  | { do: 'moveArrow'; machine: MachinePath; id: Id; before: Id | null }
  | { do: 'removeArrow'; machine: MachinePath; id: Id }
  | { do: 'addPart'; as: 'block' | 'puck'; part: Part }
  | { do: 'removePart'; as: 'block' | 'puck'; id: Id }
  | { do: 'renamePart'; as: 'block' | 'puck'; id: Id; name: string }
  | { do: 'setPins'; as: 'block' | 'puck'; id: Id; inputs?: Part['inputs']; outputs?: Part['outputs'] }
  /** What a part says about itself, whole; null: nothing. */
  | { do: 'setSheet'; as: 'block' | 'puck'; id: Id; sheet: Sheet | null }
  /** null: it no longer comes from a library. */
  | { do: 'setOrigin'; as: 'block' | 'puck'; id: Id; from: Origin | null }
  /** ForEach into Repeat, or its least size. A frame stays one, and a block is made into none. */
  | { do: 'setRegion'; id: Id; change: Partial<Region> }
  /** These two keep every wire; removing and adding again would lose them. */
  | { do: 'renamePin'; as: 'block' | 'puck'; id: Id; side: 'in' | 'out'; from: string; to: string }
  | { do: 'renameWord'; graph: GraphPath; node: Id; from: string; to: string }
  | { do: 'setChannel'; id: Id; channel: Channel }
  | { do: 'removeChannel'; id: Id }
  | { do: 'setOutput'; id: Id; output: Output }
  | { do: 'removeOutput'; id: Id }
  /** Never from an assistant: an address is for the person at the PC (ix-mcp/src/border.ts). */
  | { do: 'setDevice'; id: Id; device: RoomDevice }
  | { do: 'removeDevice'; id: Id }
  /** A thing that may stand on the table. */
  | { do: 'setObject'; id: Id; object: TableThing }
  | { do: 'removeObject'; id: Id }
  /** Where a sensor's floor lies in the pictures. It is measured in the room. */
  | { do: 'setArea'; id: Id; area: RoomArea }
  | { do: 'removeArea'; id: Id }
  /** One object of a projector, and with it the input of the Screen node: its wire stays. */
  | { do: 'renamePiece'; output: Id; from: string; to: string }
  /** A mapping that is kept by name, whole: a new one, or in the place of the one with this id. */
  | { do: 'setMapping'; id: Id; mapping: SavedMapping }
  | { do: 'removeMapping'; id: Id }
  /** The name that is shown and written into the file. The folder keeps its own; *Save As* takes the name of the new folder. */
  | { do: 'renameProject'; name: string }
  /** It is put on the screens. `on`: which of its screens on which one here; absent: by name. A wire to an input that is no more goes. */
  | { do: 'useMapping'; id: Id; on?: Record<Id, Id> };

/** All or nothing: one refused edit and the project is unchanged, with the reason. The input is never changed in place. */
export type ApplyEdits = (project: Project, edits: Edit[], pins: PinsOf) => { ok: true; project: Project } | { ok: false; index: number; reason: string };
