// The editor's shared state, exposed to panels without prop threading.
//
// WHY THIS EXISTS. The workspace-context shell composes the UI out of panels a context names by id
// (see `WorkspaceContext` in @artlux/sdk/renderer). The shell resolves a panel id to a component and
// renders it — it cannot know that *this* panel wants 25 props and *that* one wants 6, so a panel has
// to fetch what it needs itself. `ScenePanel` alone took 25 props from App before this.
//
// App remains the single owner of the state and of every mutation: this is a distribution mechanism,
// not a state rewrite. App builds `data` + `actions` each render and wraps the shell in <EditorStore>.
//
// TWO CONTEXTS ON PURPOSE — this is the whole perf design:
//   • DataCtx changes whenever App re-renders (same cadence as the props it replaces — no regression).
//   • ActionsCtx NEVER changes identity, so a panel that only dispatches (a toolbar, an action bar)
//     re-renders zero times when unrelated state moves.
// App's 73 handlers are re-created every render and only one is useCallback'd, so handing them out
// directly would defeat every React.memo in the tree. The facade below fixes that without asking App
// to memoize 73 functions.
//
// The renderer repaints per frame during playback: panels reading DataCtx must keep the existing
// discipline (React.memo, local-during-drag + commit-on-release sliders, `services/livePreview.ts`
// for the render-free live channel). Reading state here is not a licence to re-render per frame.

import React, { createContext, useContext, useLayoutEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import type { SelectionSnapshot } from '@artlux/sdk/renderer';
import type {
  Surface, Fixture, FixtureGroup, Controller, FixtureTemplate, FixtureProfile, AppSettings, PatchPolicy,
  Scene, CueBank, StateMachine, Timeline, AssetEntry, AssetType, NamedColor, AudioMix, ColorValue,
} from '../types';
import type { Scene3D, SceneModel, DisplayInfo, ProjectorOutput, ProjectorRig, PlacedProjector, ProjectorModelSpec, RigPerson } from '../../../shared/protocol';
import type { ProjectRefs } from '../services/assetLibrary';
import type { ModelTransform } from '../components/Simulator3D/ModelObject';

// ── Data ────────────────────────────────────────────────────────────────────────────────────
// Read-only view of what App holds. Mirrors App's useState fields; no derived values except
// `selection`, which is the one shape the SDK's panel/action contracts speak.
export interface EditorData {
  // rig
  surfaces: Surface[];
  fixtures: Fixture[];
  groups: FixtureGroup[];
  controllers: Controller[];
  templates: FixtureTemplate[];
  /**
   * Resolved DMX fixture profiles by id (project-embedded → user → bundled). Panels need it to show
   * a profiled fixture's channels and its real DMX span; addressing.fixtureFootprint() is the only
   * thing allowed to turn it into a channel count.
   */
  fixtureProfiles: ReadonlyMap<string, FixtureProfile>;
  // selection
  selectedSurfaceId: string | null;
  selectedFixtureId: string | null;   // primary — drives the inspector + the on-stage gizmo
  selectedFixtureIds: string[];       // the full set (grouping / batch ops)
  selectedModelId: string | null;
  selectedProjectorId: string | null;
  selection: SelectionSnapshot;
  // outputs + 3D
  projectorOutputs: ProjectorOutput[];
  displays: DisplayInfo[];
  scene3D: Scene3D;
  projectorRig: ProjectorRig;
  modelNaturalSizes: Record<string, number>;
  // media
  assets: AssetEntry[];
  currentProjectPath: string | null;
  // Every place a path can be referenced (live + every scene + every timeline + the bed). Built once
  // in App; the media library's usage badge under-reports without all of it.
  projectRefs: ProjectRefs;
  // show
  timeline: Timeline;                 // the BOUND timeline (a scene's own while authoring one)
  globalTimeline: Timeline;           // the project's own doc — the take library lives on this one
  scenes: Scene[];
  cueBanks: CueBank[];
  stateMachine: StateMachine;
  activeSceneId: string | null;
  // globals
  settings: AppSettings;
  patchPolicy: PatchPolicy;
  globalBrightness: number;
  projectorBrightness: number;
  isVideoPlaying: boolean;
  /** The project's named colours (the timeline's colour keys point at them). */
  colorPalette: readonly NamedColor[];
  /** The global audio bed (the timeline draws its lanes while Global is bound). */
  audioMix: AudioMix;
  /** services/autoKey's arm (a fader release writes keyframes). Read here so a panel window sees the editor's. */
  autoKeyArmed: boolean;
}

// ── Actions ─────────────────────────────────────────────────────────────────────────────────
// Every mutation a panel may perform. Names match App's own handlers so the move is mechanical.
export interface EditorActions {
  // surfaces
  selectSurface(id: string | null): void;
  addSurface(): void;
  removeSurface(id: string): void;
  renameSurface(id: string, name: string): void;
  moveSurface(id: string, dir: 'up' | 'down'): void;
  updateSurface(id: string, patch: Partial<Surface>): void;
  setSurfaces(next: Surface[]): void;
  // fixtures
  selectFixture(id: string | null, additive?: boolean): void;
  selectFixtures(ids: string[]): void;
  selectAllFixtures(): void;
  addFixture(): void;
  removeFixture(id: string): void;
  renameFixture(id: string, name: string): void;
  updateFixture(id: string, patch: Partial<Fixture>): void;
  setFixtures(next: Fixture[]): void;
  autoPatch(): void;
  /**
   * Commit a patch to MANY fixtures as ONE change — no repatch, no history entry of its own.
   *
   * It takes an array because the gestures that need it move a whole selection: the 3D gizmo (ten
   * heads dragged together must be one undo step, not ten) and, since the channel strip learned to
   * drive a selection, a fader release. `updateFixture` cannot stand in for it — calling that once
   * per fixture would read the same stale `fixtures` array each time, so only the last write would
   * survive, and each call would push its own undo entry.
   *
   * Was `commitFixture3D`; renamed when the second caller arrived, because a DMX channel value is
   * not a 3D transform and the old name would have made this look like the wrong door.
   */
  commitFixtures(updates: Array<{ id: string } & Partial<Fixture>>): void;
  /**
   * Copy the current selection (fixtures, in SELECTION order, or the selected surface) to the app's
   * own clipboard. Returns what it took, or null when nothing was selected, so a caller can say so.
   */
  copySelection(): 'fixtures' | 'surface' | 'model' | null;
  /**
   * Paste it: offset from the original so the copy is visible, and — for fixtures — RE-PATCHED
   * through autoPatch rather than carrying the source's start address, which would overlap it byte
   * for byte. Returns what it made, or null when the clipboard is empty.
   */
  pasteClipboard(): 'fixtures' | 'surface' | 'model' | null;
  // groups
  createGroup(): void;
  addSelectedToGroup(groupId: string): void;
  removeGroup(groupId: string): void;
  selectGroup(group: FixtureGroup): void;
  applyLookToGroup(group: FixtureGroup): void;
  // controllers
  addController(): void;
  updateController(id: string, patch: Partial<Controller>): void;
  removeController(id: string): void;
  // templates
  saveTemplate(): void;
  addFromTemplate(t: FixtureTemplate): void;
  /**
   * Give a fixture a DMX profile (a moving head / wash / beam), or `null` to turn it back into a
   * pixel fixture. Both repatch — the profile decides the fixture's DMX footprint.
   */
  setFixtureProfile(id: string, profileId: string | null, modeKey?: string): void;
  /** Create a new fixture straight from a library profile, patched after the existing rig. */
  addFixtureFromProfile(profileId: string, modeKey?: string): void;
  removeTemplate(id: string): void;
  // 3D scene
  selectModel(id: string | null): void;
  addModel(): void;
  /** G9-1: a scan hosted for streaming (an ArtLux cache at an http(s) URL) — the new model's id, or null. */
  addScanUrl(url: string): Promise<string | null>;
  addPlane(): void;
  removeModel(id: string): void;
  updateModel(id: string, patch: Partial<SceneModel>): void;
  commitModel(id: string, t: ModelTransform): void;
  // Placed projectors (services/projectorRig): each call is one undo step.
  /** From the library, or a model just typed. Without words: the first of the library. */
  addProjector(modelId?: string, lensId?: string, typed?: ProjectorModelSpec): void;
  /** Cut the picture and the soft edges to where the projectors stand; make the outputs that are missing, off.
   *  `on`: each shows what this model wears of this surface instead, as seen from where it stands (services/pictureFit wrapPictures). */
  fitPictures(on?: { modelId: string; surfaceId: string }): void;
  selectProjector(id: string | null): void;
  updateProjector(id: string, patch: Partial<PlacedProjector>): void;
  /** A projector, or someone standing in the room. */
  removeProjector(id: string): void;
  addPerson(): void;
  updatePerson(id: string, patch: Partial<RigPerson>): void;
  /** What the light view counts with: the surfaces' reflectance (0..1) and the room's own lux. */
  rigLight(patch: Partial<NonNullable<ProjectorRig['light']>>): void;
  /** Store a typed projector model in the project and put it on this projector. */
  saveProjectorModel(spec: ProjectorModelSpec, projectorId: string): void;
  modelNaturalSize(id: string, maxDim: number): void;
  sceneConfig(patch: Partial<Scene3D>): void;
  // media
  importAssets(type: AssetType): void;
  /** Adopt media copied into assets/ by hand → how many entries were added. */
  scanAssets(): Promise<number>;
  /** Adopt .lblob takes found in assets/tracking/ but absent from the library → how many were added. */
  adoptTakes(paths: string[]): Promise<number>;
  removeAsset(asset: AssetEntry): void;
  relinkAsset(asset: AssetEntry): void;
  useAssetOnSurface(asset: AssetEntry): void;
  dropAssetOnSurface(surfaceId: string, asset: AssetEntry): void;
  collectAssets(): void;
  // globals
  setMasterBrightness(v: number): void;
  /**
   * The LED master under a hand right now: the render-free live channel (services/livePreview), no
   * document write. An ACTION rather than a direct livePreview call so a panel in another window
   * (E5/W5) drives the EDITOR's channel — its own livePreview drives nothing.
   */
  pushMasterBrightness(v: number): void;
  /** Fixture-channel faders under a hand: services/livePreview's top layer, render-free (see there). */
  pushFixtureChannels(writes: Array<{ fixtureId: string; key: string; value: number }>): void;
  /** The hand let go: the live layer settles onto the committed value. */
  releaseFixtureChannels(writes: Array<{ fixtureId: string; key: string }>): void;
  /** Arm or disarm auto-key (services/autoKey). */
  setAutoKeyArmed(v: boolean): void;
  setProjectorBrightness(v: number): void;
  pushProjectorBrightness(v: number): void;   // render-free live channel (drag)
  setVideoPlaying(v: boolean): void;
  /** Play / pause, decided against the editor's CURRENT state (a panel window's copy may be a beat old). */
  togglePlay(): void;
  /** Put a panel (back) into the active workbench — "Back to the editor" from a panel window. */
  dockPanel(panelId: string): boolean;
  updateSettings(patch: Partial<AppSettings>): void;
  updatePatchPolicy(patch: Partial<PatchPolicy>): void;
  /**
   * AUTO-KEY: land a keyframe at the playhead on the BOUND timeline's lane for each path, creating
   * the lane when it does not exist yet.
   *
   * An ARRAY, for the same reason commitFixtures takes one: the gesture that calls it is a fader
   * release, and the channel strip drives the WHOLE selection off one fader. Ten heads must be one
   * change, not ten.
   *
   * ⚠ IT DOES NOT RECORD HISTORY, AND THAT IS DELIBERATE. The caller already has: a fader release is
   * ONE gesture that writes fixtures AND keys, so one recordHistory() before both is one undo entry
   * for the thing the operator actually did. Recording again here would make every armed fader move
   * cost two presses of undo, the second of which appears to do nothing.
   */
  writeAutomationKeys(keys: Array<{ path: string; value: number }>): void;
  // show machine
  setStateMachine(sm: StateMachine): void;
  // ── The timeline panel (the detached timeline: components/timeline/TimelineDock.tsx) ──
  /** The BOUND timeline changed — an edit in the timeline panel (App.handleTimelineChange). */
  setTimeline(next: Timeline): void;
  /** A file dropped onto a lane was imported: add it to the library. */
  registerAsset(entry: AssetEntry): void;
  /**
   * Add a named colour under the id the CALLER made, and return that id. The caller makes it because it
   * points a key at the colour in the same edit, and a panel window's action result is a promise.
   */
  saveColor(value: ColorValue, name: string, id: string): string;
  /** The bed's mix (normalized by the editor, as host.audio.setMix does). */
  setAudioMix(m: AudioMix): void;
  /** The author strip: bind a scene's timeline, or null = the Global timeline. */
  authorSelect(sceneId: string | null): void;
  /** ◂ Prev / Next ▸ state. */
  authorStep(dir: 1 | -1): void;
  /** ＋ New state (an empty timeline). */
  createState(): void;
  /** Bind a scene's own timeline for authoring (what the timeline's scene pill does). */
  enterAuthorScene(sceneId: string): void;
  // app
  recordHistory(): void;
  saveProject(): void;
  // Run a host menu action by id — the bridge that lets a ContextAction reuse the ~30 functions
  // already wired through App's dispatchMenu (open, save-as, routing, preferences, collect-assets…)
  // instead of re-plumbing them.
  menuAction(action: string): void;
}

const DataCtx = createContext<EditorData | null>(null);
const ActionsCtx = createContext<EditorActions | null>(null);

// ── The selective read path (plans/native-engine.md §9a, W2) ───────────────────────────────────
// A React context has no selectors: every useEditor() consumer re-renders whenever ANY field of
// EditorData changes, so moving one fixture re-rendered every panel that reads `settings`. The same
// object is therefore ALSO published to this tiny external store, which useEditorPick() reads through
// useSyncExternalStore with a per-field identity check — a panel re-renders only when one of the
// fields it named changed.
//
// Publication order is load-bearing. `current` is written DURING EditorStore's render (an assignment,
// no notification), so any child rendering in the same pass reads the same object its siblings do.
// Subscribers are notified in a LAYOUT effect, so a memoized panel that the pass skipped still updates
// synchronously before paint — never a frame of stale picture. Notifying during render instead would
// set state in other components mid-render (React forbids it).
let current: EditorData | null = null;
const listeners = new Set<() => void>();
const subscribeData = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };

interface Props { data: EditorData; actions: EditorActions; children: React.ReactNode }

export const EditorStore: React.FC<Props> = ({ data, actions, children }) => {
  current = data;
  useLayoutEffect(() => { for (const fn of [...listeners]) fn(); }, [data]);
  // The actions facade. `latest` tracks App's freshly-created handlers every render; the facade
  // hands out PERMANENT wrapper functions that forward to `latest.current` at CALL time.
  //
  // Both halves matter. Forwarding at call time means a memoized panel that never re-renders still
  // calls the handler holding today's state (a plain object of App's handlers would leave it holding
  // a stale closure — the classic bug). Caching the wrapper means the identity a panel puts in a
  // useEffect/useMemo dep array never changes, so nothing re-fires.
  const latest = useRef(actions);
  latest.current = actions;
  const stableActions = useMemo<EditorActions>(() => {
    const cache = new Map<string | symbol, unknown>();
    return new Proxy({} as EditorActions, {
      get(_t, key) {
        if (!cache.has(key)) {
          cache.set(key, (...args: unknown[]) => {
            const fn = (latest.current as unknown as Record<string | symbol, unknown>)[key];
            if (typeof fn !== 'function') { console.warn(`[editor] no action "${String(key)}"`); return undefined; }
            return (fn as (...a: unknown[]) => unknown)(...args);
          });
        }
        return cache.get(key);
      },
    });
  }, []);

  return (
    <ActionsCtx.Provider value={stableActions}>
      <DataCtx.Provider value={data}>{children}</DataCtx.Provider>
    </ActionsCtx.Provider>
  );
};

// Panels use these instead of props. Throwing (rather than returning null) is deliberate: a panel
// rendered outside the shell is a wiring bug, and a silent null would surface as an unrelated crash
// three frames later inside the panel's own body.
export function useEditor(): EditorData {
  const v = useContext(DataCtx);
  if (!v) throw new Error('useEditor() outside <EditorStore> — panels must render inside the shell');
  return v;
}

/**
 * Read only the fields a panel uses, and re-render only when one of THEM changes identity.
 *
 *     const { fixtures, selectedFixtureId } = useEditorPick('fixtures', 'selectedFixtureId');
 *
 * The drop-in for `const { fixtures, selectedFixtureId } = useEditor()`: same names, same values, but a
 * fixture edit no longer re-renders a panel that only reads `settings`. Identity comparison per field
 * is exact here because every EditorData field already has a stable identity (App memoizes the object
 * on its fields, and each field is a store slice or a memoized derivation).
 *
 * ⚠ It only pays off where the panel is not also re-rendered by its parent — the shell's memo boundary
 * around registry panels is what provides that (see PanelBody in components/shell).
 */
export function useEditorPick<K extends keyof EditorData>(...keys: K[]): Pick<EditorData, K> {
  const cache = useRef<Pick<EditorData, K> | null>(null);
  const getSnapshot = (): Pick<EditorData, K> => {
    if (!current) throw new Error('useEditorPick() outside <EditorStore> — panels must render inside the shell');
    const prev = cache.current;
    if (prev && keys.every((k) => Object.is(prev[k], current![k]))) return prev;
    const next = {} as Pick<EditorData, K>;
    for (const k of keys) next[k] = current[k];
    cache.current = next;
    return next;
  };
  return useSyncExternalStore(subscribeData, getSnapshot);
}

export function useEditorActions(): EditorActions {
  const v = useContext(ActionsCtx);
  if (!v) throw new Error('useEditorActions() outside <EditorStore> — panels must render inside the shell');
  return v;
}

// ── Selection ───────────────────────────────────────────────────────────────────────────────
// Build the SDK snapshot from App's selection ids. `primary` is what the operator last clicked, in
// the priority App itself enforces: selecting a surface clears the fixture set and vice versa
// (handleSelectSurface / handleSelectFixture), so at most one of the three is live in practice —
// but the shape stays plural so the inspector can show sections for several kinds at once once that
// mutual exclusion is relaxed.
/**
 * Which fixture KINDS are in the selection — `'p'`, `'l'`, `'pl'`, or `''`.
 *
 * A tiny derived string rather than the fixtures array, because `buildSelection`'s result is
 * memoized and its IDENTITY STABILITY IS LOAD-BEARING: panels read it through a React context, so a
 * new object re-renders every panel, and a repaint under an open native `<select>` closes the popup
 * mid-interaction. Taking the whole `fixtures` array would rebuild the snapshot on every fixture
 * edit; this only changes when the selected kinds actually change.
 */
export type SelectedKinds = '' | 'p' | 'l' | 'pl';

export function buildSelection(
  selectedSurfaceId: string | null,
  selectedFixtureId: string | null,
  selectedFixtureIds: string[],
  selectedModelId: string | null,
  fixtureKinds: SelectedKinds = '',
  selectedProjectorId: string | null = null,
): SelectionSnapshot {
  const ids: SelectionSnapshot['ids'] = {};
  if (selectedSurfaceId) ids.surface = [selectedSurfaceId];
  if (selectedFixtureIds.length) ids.fixture = selectedFixtureIds;
  else if (selectedFixtureId) ids.fixture = [selectedFixtureId];
  if (selectedModelId) ids.model = [selectedModelId];
  if (selectedProjectorId) ids.projector = [selectedProjectorId];
  const primary: SelectionSnapshot['primary'] =
      selectedSurfaceId ? { kind: 'surface', id: selectedSurfaceId }
    : selectedFixtureId ? { kind: 'fixture', id: selectedFixtureId }
    : selectedModelId ? { kind: 'model', id: selectedModelId }
    : selectedProjectorId ? { kind: 'projector', id: selectedProjectorId }
    : null;
  // The narrow fixture kinds ride ALONGSIDE 'fixture', never instead of it — a panel that applies to
  // any fixture (patch, routing, arrange) keeps working untouched, while one that applies to a single
  // kind names it. They carry no `ids` entry of their own: the ids are the same fixtures, and a
  // second copy under a second key would be one more thing to keep in step.
  const kinds = Object.keys(ids) as SelectionSnapshot['kinds'];
  if (ids.fixture?.length) {
    if (fixtureKinds.includes('p')) kinds.push('fixture.pixel');
    if (fixtureKinds.includes('l')) kinds.push('fixture.light');
  }
  return { kinds, ids, primary };
}
