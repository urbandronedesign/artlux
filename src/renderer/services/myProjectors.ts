// THE PROJECTORS TYPED ON THIS MACHINE, kept in the preferences so the next project finds them (Prefs.projectorModels).
// A project still embeds the ones it uses, so it opens complete on a machine that never had them.
import { useEffect, useSyncExternalStore } from 'react';
import type { ProjectorModelSpec } from '../../../shared/protocol';
import { normalizeRig } from './projectorRig';

let list: ProjectorModelSpec[] = [];
const subs = new Set<() => void>();
const set = (next: ProjectorModelSpec[]) => { list = next; subs.forEach((f) => f()); };

async function load(): Promise<ProjectorModelSpec[]> {
  const p = await window.artlux?.getPrefs?.();
  return normalizeRig({ models: p?.projectorModels }).models;
}
// Read again before each write: another window may have added one since.
async function write(edit: (l: ProjectorModelSpec[]) => ProjectorModelSpec[]): Promise<void> {
  const next = edit(await load());
  await window.artlux?.setPrefs?.({ projectorModels: next });
  set(next);
}

export const all = (): ProjectorModelSpec[] => list;
/** The list is read when it is first shown; who needs it without showing it (the assistant) asks for it. */
export const ready = (): Promise<void> => load().then(set).catch(() => { /* the shipped list is still there */ });
export const find = (id: string | undefined): ProjectorModelSpec | undefined => list.find((m) => m.id === id);
export const save = (m: ProjectorModelSpec): Promise<void> => write((l) => [...l.filter((x) => x.id !== m.id), { ...m, custom: true }]);
export const forget = (id: string): Promise<void> => write((l) => l.filter((x) => x.id !== id));

export function useMyProjectors(): ProjectorModelSpec[] {
  useEffect(() => { void load().then(set).catch(() => { /* no preferences: the shipped list is still there */ }); }, []);
  return useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => list);
}
