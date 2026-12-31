// *Try keys*: in the editor the keys of the keyboard play a piece only while this is on, so that typing never does. Beside a piece, and over a help patch.
import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { hasKeyIn } from '@artlux/ix-contracts';
import type { Project } from '@artlux/ix-contracts';

export interface KeysSide { readonly on: boolean; set(on: boolean): void; subscribe(f: () => void): () => void }
/** Only there for a project that hears keys. It goes off with it. */
export function TryKeys({ side, project }: { side: KeysSide; project: Project }) {
  const on = useSyncExternalStore(side.subscribe, () => side.on), has = useMemo(() => hasKeyIn(project), [project]);
  useEffect(() => { if (!has) side.set(false); }, [side, has]);
  useEffect(() => () => side.set(false), [side]);
  return has ? <button type="button" className={`bt ${on ? 'on' : ''}`} aria-pressed={on} title="The keys of the keyboard play it. Escape ends this." onClick={() => side.set(!on)}>Try keys</button> : null;
}
