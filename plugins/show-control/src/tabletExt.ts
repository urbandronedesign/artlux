// TABLET SECTIONS — an open seam for a plugin's own remote controls on the tablet (VP-UX UX6: the DP drives Shoot mode
// from the tablet, owner 2026-12-05).
//
// commandExt.ts lets a plugin own a ShowCommand KIND; this lets it own a whole TAB of the tablet, with no plugin
// knowledge here. A section describes its controls AS DATA — rows of buttons, toggles, sliders, a status line — and the
// tablet page renders that vocabulary generically (clientHtml.ts `renderExt`). A press comes back as ONE command kind,
// `{ kind: 'ext', section, control, value }`, through the same locked /command route and the same dispatcher as a
// scene recall, so the operator's Lock freezes it like everything else and the scheduler could fire it too.
//
// The section's view travels in the show SNAPSHOT (`ext`), which is pushed only when it changed — so a section must
// keep its view STABLE: no numbers that tick every frame (a rate, a clock), or every connected tablet repaints for
// nothing. Say it in words that change when the state does.
//
// Barrel-only, like commandExt: this holds module-level state, and a relative import from another plugin would give
// it a second, permanently empty registry.

export type TabletLevel = 'ok' | 'warn' | 'bad' | 'off';
export type TabletControl =
  /** A row of choices, one of which may be the active one (a world preset, a Stage). `value` is sent back. */
  | { kind: 'choices'; id: string; label?: string; items: { value: string; label: string; active?: boolean }[]; empty?: string }
  /** An on / off control whose label says the state. `disabled` = why it cannot be used now. */
  | { kind: 'toggle'; id: string; label: string; onLabel?: string; on: boolean; disabled?: string }
  /** A value; sent while dragging (throttled) and on release. */
  | { kind: 'slider'; id: string; label: string; value: number; min: number; max: number; step: number; unit?: string; disabled?: string }
  /** A one-shot action. */
  | { kind: 'button'; id: string; label: string; disabled?: string }
  /** A line of status, in words + glyph + colour. */
  | { kind: 'status'; text: string; level: TabletLevel };

export interface TabletSectionView { id: string; title: string; groups: { title?: string; controls: TabletControl[] }[] }
export type TabletResult = { ok: true } | { ok: false; why: string };

export interface TabletSection {
  id: string;
  title: string;
  /** The current view (null = nothing to show: the tab is left out). Called on every snapshot build. */
  view(): TabletSectionView['groups'] | null;
  /** Fires when the view may have changed (the snapshot is re-sent only if it really did). */
  subscribe(cb: () => void): () => void;
  /** A press / drag from a tablet. May answer later (a promise) when the action waits on something — a recorder. */
  act(control: string, value: string | number | boolean | undefined): TabletResult | Promise<TabletResult>;
}

const sections = new Map<string, TabletSection>();
const listeners = new Set<() => void>();

/** Register a section (last-one-wins per id, as commandExt). Returns the unregister. */
export function registerTabletSection(s: TabletSection): () => void {
  sections.set(s.id, s);
  listeners.forEach((f) => f());
  return () => { if (sections.get(s.id) === s) { sections.delete(s.id); listeners.forEach((f) => f()); } };
}

/** The views for the snapshot — sections with nothing to show are left out. */
export function tabletViews(): TabletSectionView[] {
  const out: TabletSectionView[] = [];
  for (const s of sections.values()) {
    try { const g = s.view(); if (g) out.push({ id: s.id, title: s.title, groups: g }); }
    catch (e) { console.error(`[show-control] tablet section ${s.id} failed`, e); }
  }
  return out;
}

/** Subscribe to every section's changes AND to sections arriving / leaving (a plugin may activate after this one). */
export function subscribeTablet(cb: () => void): () => void {
  let subs: (() => void)[] = [];
  const resub = (): void => { subs.forEach((u) => u()); subs = [...sections.values()].map((s) => s.subscribe(cb)); cb(); };
  listeners.add(resub);
  resub();
  return () => { listeners.delete(resub); subs.forEach((u) => u()); subs = []; };
}

/** Run a tablet press. False-ish results are logged by the caller (a tablet has its own toast for a refusal). */
export function runTabletAction(section: string, control: string, value: string | number | boolean | undefined): TabletResult | Promise<TabletResult> {
  const s = sections.get(section);
  if (!s) return { ok: false, why: `no tablet section "${section}"` };
  return s.act(control, value);
}
