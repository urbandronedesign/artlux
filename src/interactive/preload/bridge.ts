// What the window may ask of the main process, and what it may be told. Types, and two words: both sides import this file.
import type { LampRow, OutputsSide, ScreenPlace } from '@artlux/ix-canvas/room';
import type { ContentItem, Done, Id, LightProfile, Line, LibraryBlock, LibraryView, Project, Reference, RoomFrame, SavedMapping, ScreenFinger, Weight } from '@artlux/ix-contracts';
import type { From, Senders } from './feeds.ts';
import type { ShowAct, ShowDone, ShowSays, Side, StageNow, StageSaid } from './stage.ts';
import type { Sheet } from '@artlux/ix-engine';
import type { KeyPress } from '@artlux/ix-play';
import type { ChatAct, ChatNow } from './chat.ts';
import type { ChatTold } from './chat-told.ts';
import type { TalkAct, TalkBatch, TalkNow, TalkTell } from './talk.ts';
import type { HearsAsk, HearsTold, TakeAct, TakeAnswer } from './hears.ts';
import type { AssistantAct, AssistantAsk, AssistantNow, AssistantSaid } from './assistant.ts';

export type Command = 'new' | 'example' | 'open' | 'save' | 'saveAs' | /** What was not saved. */ 'back' | 'undo' | 'redo' | 'close' | /** Windows ends the session: what the recovery should have, now. */ 'last' | { open: string } | /** Help ▸ About, with the version of the app. */ { about: string } | /** The key was pressed in the window of the table: it is for the piece, whatever text field waits here. */ { step: 'undo' | 'redo' };
export interface Recent { path: string; name: string; at: number }
/** What a crash left. `auto`: only the window died, so the work comes back without a question. */
export interface Lost { name: string; path: string | null; at: number;
  /** What can still be opened. `copy`: only how it was last saved, from our own copy, because its folder does not open. */
  find: 'changes' | 'folder' | 'copy' | null; /** The copy of the unsaved changes cannot be read. It is kept in this folder. */ damaged: string | null; auto: boolean }
export interface Boot { /** Code that cannot run yet, as the page for code keeps it. */ drafts: string; /** The steps of the lessons with a tick. */ lessons: string[]; recent: Recent[]; lost: Lost | null; /** Given on the command line. */ open: string | null; /** A show plays: this window has died, and goes on with it. */ stage: StageNow | null; show: ShowSays }

/** `session`: goes up with each project that is opened, so a late message of the one before is thrown away. */
export interface Opened { session: number; path: string | null; project: Project; /** As it is on the disk: another object than `project` when there are unsaved changes. */ saved: Project; /** Its folder is not there any more, so nothing of this is saved. */ gone: boolean; /** A save that was cut off, by us or by an assistant, was finished now. */ healed: boolean; /** Files that lie among ours with a name that cannot be one of ours, such as the copy that somebody made in the Explorer. They are not used, and never touched. */ strange: string[]; visit: string | null; view: unknown; /** The simulated table of this project on this PC. */ table: unknown; /** The printed pucks that this PC used last. */ printed: [number, number] | null }
/** `reason` '' : the author gave up, nothing to say. */
export type No = { ok: false; reason: string };
export type OpenedOrNot = { ok: true; opened: Opened } | No;
export interface SaveRequest { session: number; project: Project; as: boolean; /** Also over what another program changed on the disk. */ force: boolean; /** The folder with the films and pictures is gone: a new one without them. */ without: boolean }
export type Saved = { ok: true; path: string; name: string; /** The calibration files that this save has brought into an older project, by screen. */ lines?: Record<Id, Line> } | (No & { changed?: string[]; gone?: true });
/** A key of one of the windows in the room (main/keys.ts), or: no window of the app has the keyboard now. */
export type KeyMsg = { away: boolean } | KeyPress;
/** For recovery. `project`: null when there is nothing unsaved any more. */
export interface Kept { session: number; project?: Project | null; visit?: string }

/** The outputs on this PC, as the page shows them. `wants`: an engine plays the room, and needs every image of the visit. */
export type OutputsNow = Pick<OutputsSide, 'displays' | 'places' | 'live' | 'dark' | 'states' | 'ports' | 'noNdi' | 'noSend'> & { wants: boolean; /** The names of the calibration files in use. */ lines: Record<Id, string> };
export type OutputAct = { do: 'place'; output: Id; place: ScreenPlace } | { do: 'identify' | 'front'; output: Id } | { do: 'light'; output: Id; rgb: [number, number, number] | null; /** Of a row of lights: only this one, from 0. */ at?: number }
  /** Which serial port a DMX box on USB is on this PC. */
  | { do: 'port'; box: string; port: string | null } | { do: 'live' | 'dark'; on: boolean }
  /** A test picture for a projector, over what it plays. */
  | { do: 'test'; output: Id; test: { png: Uint8Array; over?: number; piece?: string; whole?: true } | null };

export const TABLE_PORT = 'ix table port', STUDIO_PORT = 'ix studio port';
/** Whose pictures the hidden page draws: a patch of the help plays beside the piece. */
export const STUDIOS = ['piece', 'help', /** Of a show: the project that takes turns with *piece*. */ 'next'] as const;
export type Who = (typeof STUDIOS)[number];
/** In place of a session: the files of the help, which come with the app. The projects begin at 1. */
export const HELP_FILES = 0;
/** From here on: a building block that is tried. Each trial has a number of its own, and reads the examples of its block and nothing else. */
export const TRY_FILES = 1_000_000_000;
/** `why`: in words; '' when the author gave up. */
export type LibraryDone = { ok: true } | { ok: false; why: string };
/** The libraries of building blocks (main/libraries.ts). Ids only: this page never hears where one is. */
export interface LibraryBridge {
  /** Somebody looks at them, or nobody any more: only meanwhile their folders are watched. */
  look(on: boolean): Promise<LibraryView[]>;
  onViews(f: (views: LibraryView[]) => void): void;
  keep(library: string, block: LibraryBlock, was: number | null): Promise<LibraryDone>;
  remove(library: string, block: Id): Promise<LibraryDone>;
  /** A block that cannot be read any more: its older version takes its place. */
  back(library: string, block: Id, version: number): Promise<LibraryDone>;
  old(library: string, block: Id, version: number): Promise<{ ok: true; block: LibraryBlock } | { ok: false; why: string }>;
  chooseTeam(): Promise<LibraryDone>;
  forgetTeam(): void;
  folder(library: string, block?: Id): void;
  /** The files of the trial `n` are those of this block, until it is over. */
  trying(n: number, library: string, block: Id): void;
  tried(n: number): void;
}
/** What a pin can name. A scene is a folder, with scene.json in it. */
export type FileKind = 'film' | 'image' | 'drawing' | 'model' | 'scene' | 'font' | 'sound' | 'sky' | 'table';
/** How the names of those end that the engine and the pages can play. */
export const ENDS: Record<FileKind, readonly string[]> = { film: ['mp4', 'm4v', 'mov'], image: ['png', 'jpg', 'jpeg', 'webp'], drawing: ['svg'], model: ['glb', 'gltf'], scene: ['json'], font: ['ttf', 'otf', 'ttc', 'woff', 'woff2'], sound: ['wav', 'mp3', 'ogg', 'm4a', 'flac'], sky: ['hdr'], table: ['csv', 'tsv'] };
/** A font of this PC as the browser hands it over: its whole file, and which one of it is meant. */
export interface PcFont { name: string; postscript: string; bytes: Uint8Array }
/** `file`: as it stands in a pin. `reason`: '' when the author gave up. */
export type Brought = { ok: true; file: string } | { ok: false; reason: string };

/** The Content page (main/content.ts). Only names in `assets/` of the open project; `session` says of which. */
export interface ContentBridge {
  list(session: number): Promise<{ items: ContentItem[]; folders: string[] }>;
  makeFolder(session: number, folder: string): Promise<Done>;
  /** On the disk, and in the project as it is saved. The window changes what it holds itself. */
  move(session: number, from: string, to: string): Promise<Done<{ from: string; to: string }>>;
  /** The second half of `replace`, when the new one ends otherwise. */
  named(session: number, from: string, to: string): Promise<Done>;
  /** null: it asks for files of this PC. */
  bring(session: number, folder: string, from: File[] | null): Promise<Done<{ files: string[]; said?: string }>>;
  replace(session: number, file: string, from: File | null): Promise<Done<{ file: string }>>;
  remove(session: number, files: string[]): Promise<Done>;
  /** Sketches to build from (main/references.ts). null: it asks for pictures of this PC. */
  sketches(session: number): Promise<Reference[]>;
  bringSketches(session: number, from: File[] | null): Promise<Done<{ files: string[]; said?: string }>>;
  removeSketches(session: number, files: string[]): Promise<Done>;
  sketch(session: number, file: string): Promise<Uint8Array | null>;
  /** Into `assets/fonts`. `varies`: this one file holds all its weights. */
  /** Main asks if this browser can write with a font. */
  onFontTry(f: (what: { n: number; font: Uint8Array }) => void): void;
  fontTried(n: number, good: boolean): void;
  font(session: number, font: PcFont): Promise<Brought & { varies?: boolean }>;
  reveal(session: number, file: string): void;
  weigh(session: number, file: string): Promise<Weight | null>;
  /** Writes a light one beside its original; `to` says of which, and how large. The window has made it. */
  light(session: number, to: string, bytes: Uint8Array): Promise<Done<{ files: string[] }>>;
  /** The small picture that was kept, and which version of the file it is of. null: the file cannot be read. */
  kept(session: number, file: string): Promise<{ picture: Uint8Array | null; stamp: string } | null>;
  keep(session: number, file: string, stamp: string, webp: Uint8Array): void;
}

/** What nodes need now. Main opens the door only for that (main/devices.ts). */
export interface DeviceNeed { camera: boolean; microphone: boolean }
/** Where this PC plays sound: '' is what the system uses. Kept on this PC, never in a project. `volume`: 0 to 1. */
export interface SoundOut { name: string; volume: number; mute: boolean; /** Ms the sound comes later than it would, or earlier when it is below 0: projectors, and long ways through a mixing desk. Earlier only for films: nobody knows a touch before it comes. */ delay: number }
/** For the program that plays patches of Pure Data (main/pd-sound.ts). `code` comes with the first one of an `id`; after that only what changes. */
export type PatchOrder = { do: 'play'; id: string; code?: string; channels?: 1 | 2; volume: number; pan: number; around: number | null; pins: Record<string, number> } | { do: 'hit'; id: string; pin: string } | { do: 'stop'; id: string; fade: number };
/** The sound of a film as main finds it in the file (main/film-sound.ts). `codec` and `setup` are for the decoder of the browser; none: it is uncompressed. */
export interface FilmSoundIs { ms: number; rate?: number; channels?: number; inside?: string; codec?: string; setup?: Uint8Array; /** In words: it cannot be played. */ wrong?: string }
/** A stretch of it. `at`: s of the film, of the first sample or of each packet. */
export type FilmSoundPart = { is: 'packets'; at: number[]; sizes: number[]; data: Uint8Array } | { is: 'pcm'; at: number; form: { bytes: number; float: boolean; big: boolean; /** Without a sign. */ plain: boolean; channels: number }; data: Uint8Array };
export interface Bridge {
  boot(): Promise<Boot>;
  /** What is really allowed: on a Mac the system asks the person. */
  /** So many bytes of the graphics card may be filled with what is not seen yet. */
  card(): Promise<number>;
  devices(need: DeviceNeed): Promise<DeviceNeed>;
  /** A node asks for MIDI, or none does any more: only then is the door to its devices open. */
  midi(need: boolean): Promise<void>;
  /** null: only what it is. `quiet`: a test, which nobody may hear. */
  sound(set: SoundOut | null): Promise<SoundOut & { quiet: boolean; /** `onHush`, as it stands. */ hush: number }>;
  patches(l: PatchOrder[]): void;
  /** What cannot be played, in words: by the text of the patch, '' for all of them. */
  onPatches(f: (wrong: Record<string, string>) => void): void;
  /** The outputs go to black (0) or come back (1) in `ms`, and the sound goes with them. */
  onHush(f: (n: { to: number; ms: number }) => void): void;
  /** Null: the film has no sound. */
  filmSound(session: number, file: string): Promise<FilmSoundIs | null>;
  /** From `from` to `to`, in s of the film. Null: there is none there. */
  filmSoundPart(session: number, file: string, from: number, to: number): Promise<FilmSoundPart | null>;
  /** `auto`: only the window died. */
  recover(auto: boolean): Promise<OpenedOrNot>;
  discard(): Promise<void>;
  /** `bare`: a new project without a table. */
  start(what: 'new' | 'bare' | 'example'): Promise<OpenedOrNot>;
  /** null: ask for the folder. */
  open(path: string | null): Promise<OpenedOrNot>;
  save(request: SaveRequest): Promise<Saved>;
  /** *Do not save*: one copy of it stays on this PC, for each project. */
  drop(session: number, project: Project): Promise<{ ok: true } | No>;
  back(session: number): Promise<{ ok: true; project: Project } | No>;
  forget(path: string): Promise<Recent[]>;
  keep(what: Kept): void;
  view(session: number, view: unknown): void;
  lessons(done: string[]): void;
  table(session: number, table: { printed: [number, number] }): void;
  menu(can: { save: boolean; undo: boolean; redo: boolean }): void;
  /** The window has heard *close*: it lives, and will answer. */
  heard(): void;
  /** There is something to see. Until it says so the page is loaded again and again (main/wake.ts). */
  shown(): void;
  loadAgain(): void;
  drafts(text: string): void;
  /** Nothing is unsaved, or the author gave it up. */
  leave(/** Something is not saved, and the next start must offer it. */ keep?: boolean): void;
  /** The outputs of the piece, at each change also while it is only tried. */
  room(session: number, room: Project['room']): void;
  frame(session: number, frame: RoomFrame): void;
  output(session: number, act: OutputAct): void;
  /** The library of lamps: a line for each, or all of one. */
  lamps(id: null): Promise<LampRow[]>; lamps(id: string): Promise<LightProfile | null>;
  /** A lamp from a .gdtf file: the one that was dropped, or the person chooses (null). Null: they gave up. */
  bringLamp(from: File | null): Promise<{ profile: LightProfile } | { why: string } | null>;
  /** The serial ports that this PC has now. */
  serial(): Promise<string[]>;
  /** The devices of the room (talk.ts): what they said, what a visit says to them, and how they are, for the list. */
  onTalk(f: (b: TalkBatch) => void): void; talk(t: TalkTell): void;
  onDevicesNow(f: (n: { session: number; now: TalkNow }) => void): void; device(session: number, act: TalkAct): void;
  /** The door for sensors: what the window wants of it, and what it hears (hears.ts). */
  onHears(f: (m: HearsTold) => void): void; hears(m: HearsAsk): void;
  /** Takes of the sensor (main/takes.ts). `takeBring`: a file that was dropped; where it lies, this page never hears. */
  take(session: number, a: TakeAct): Promise<TakeAnswer>; takeBring(session: number, from: File): Promise<TakeAnswer>;
  /** Asks for a file that bends a screen onto the real thing, and copies it into the project. `reason`: in words; '' when the author gave up. */
  calibrate(session: number): Promise<Done<Line>>;
  /** A saved mapping as one file outside of the project, and back. Main asks where, and copies its calibration files. `reason`: '' when the author gave up. */
  mappingOut(session: number, mapping: SavedMapping): Promise<Done>;
  mappingIn(session: number): Promise<Done<{ mapping: SavedMapping }>>;
  /** The fingers on the screens of a project: all that lie there now, and those lifted since. */
  onFingers(f: (n: { session: number; points: ScreenFinger[]; ups: number[] }) => void): void;
  onKey(f: (m: KeyMsg) => void): void;
  onOutputs(f: (now: OutputsNow) => void): void;
  /** A file, or the names below a folder, in `assets/` of the open project. `reason`: in words for the author. */
  asset(what: 'read', session: number, file: string): Promise<{ ok: true; is: Uint8Array } | No>;
  asset(what: 'list', session: number, folder: string): Promise<{ ok: true; is: string[] } | No>;
  /** Why the browser cannot show this film or picture; '' : nothing is wrong with it; 'HAP' : a film of that kind, whole. */
  asset(what: 'look', session: number, file: string): Promise<{ ok: true; is: string } | No>;
  /** Everything in `assets/`, by the name that stands in a pin. */
  asset(what: 'files', session: number, folder: ''): Promise<{ ok: true; is: { file: string; size: number }[] } | No>;
  /** Asks for a file of this PC and copies it into `assets/`: main asks and main copies, this page never hears where it was. One at a time. */
  bring(session: number, kind: FileKind): Promise<Brought>;
  /** The same for a file that was dropped on this page. The kind comes from its name; a folder with a scene.json in it is a scene. */
  dropIn(session: number, file: File): Promise<{ ok: true; file: string; kind: FileKind } | No>;
  stopBring(): void;
  /** Copies what was given in the chat into the project, by the names it has there. `names`: what each is called now. */
  bringGiven(session: number, files: string[]): Promise<Done<{ names: Record<string, string> }>>;
  /** Who sends live pictures now. The pictures themselves come through a port (FEEDS_PORT). */
  senders(from: From): Promise<Senders>;
  onBring(f: (now: { done: number; total: number; what?: string }) => void): void;
  content: ContentBridge;
  library: LibraryBridge;
  /** The widgets the author kept, after one more or one less. */
  widgets(keep?: unknown, forget?: unknown): Promise<unknown[]>;
  /** The page of the table hangs: its process is ended, and only that one. */
  endTable(): Promise<void>;
  /** The hidden page where the nodes that draw make their pictures: it needs a port; it has died and is loaded again. */
  onStudio(f: (n: { who: Who; what: 'wants' | 'lost' }) => void): void;
  /** The project has nodes that draw, or none. */
  studio(who: Who, on: boolean): void;
  studioDead(who: Who): void;
  /** What it has to draw for the outputs, and where on its canvas. */
  onSheet(f: (n: { who: Who; sheet: Sheet | null }) => void): void;
  /** It has drawn an image by the sheet `n`. */
  studioDrew(who: Who, n: number): void;
  /** The window of the table in the room: its page needs a port; it has died and is loaded again; it was closed. */
  onTable(f: (n: { side: Side; what: 'wants' | 'lost' | 'gone' }) => void): void;
  /** A visit has begun. When that window is open already, it `wants`. The port itself goes with `window.postMessage` (TABLE_PORT): it cannot pass here. */
  tableReady(side: Side): void;
  /** Its page does not answer: a scene in it never ends. */
  tableDead(side: Side): void;
  /** The show of several projects (main/show.ts): what one asks of it, and what it is. */
  show(act: ShowAct): Promise<ShowDone>;
  onShow(f: (s: ShowSays) => void): void;
  /** null: no show plays, and the window is the author's. */
  onStage(f: (s: StageNow | null) => void): void;
  stageSaid(n: number, what: StageSaid): void;
  /** The show is over: the room belongs to the project of the author again. */
  unpark(session: number): Promise<void>;
  /** These have changed on the disk. */
  onAssets(f: (what: { session: number; files: string[]; /** Something in them is new or gone. */ folders: string[] }) => void): void;
  /** The chat of the app (main/chat.ts). */
  chat(act: ChatAct): Promise<ChatNow>; /** Files for the next message. Null: the person chooses them. */ giveChat(files: File[] | null, talk: string): Promise<ChatNow>; /** The bytes of a picture that waits there. Null: it cannot be read. */ chatPicture(id: string): Promise<Uint8Array | null>;
  onChat(f: (now: ChatTold) => void): void;
  /** The door for an assistant (main/assistant.ts). */
  assistant(act: AssistantAct): Promise<AssistantNow>;
  tellAssistant(m: AssistantSaid): void;
  onAssistant(f: (now: AssistantNow) => void): void;
  onAssistantAsk(f: (q: AssistantAsk) => void): void;
  onCommand(f: (c: Command) => void): void;
  /** Why the work is not protected against a crash now; null: it is. */
  onTrouble(f: (why: string | null) => void): void;
}
