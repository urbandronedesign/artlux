// Plays a help patch or a lesson as the app plays a piece, with a visit, a table and pictures of its own. Nothing of it reaches a file, an output or the open project.
import { createLive } from '@artlux/ix-canvas';
import type { HelpRun, HelpSide, OutputsSide } from '@artlux/ix-canvas';
import type { Project } from '@artlux/ix-contracts';
import { HELP, LESSONS } from '@artlux/ix-help';
import { HELP_FILES } from '../preload/bridge.ts';
import { contentSide } from './content.ts';
import { createKnown } from './known.ts';
import { devices } from './av.ts';
import { feeds } from './feeds.ts';
import { filesOf, filesSide, urlOf, whyOf } from './files.ts';
import { Glass } from './glass.tsx';
import { MapQuiet } from './map.tsx';
import { createPictures, Preview, Reads } from './preview.tsx';
import { createLooks } from './looks.ts';
import { helpKeys } from './keys.ts';
import { run } from './visit.ts';
import type { Sink } from './visit.ts';

/** To nobody: no screen, no strip, no window of the table. */
const NOWHERE: Sink = { door: { on: () => () => {}, ready() {}, port(p) { p.close(); }, dead() {} }, who: 'help', session: HELP_FILES, room() {}, frame() {} }, LIT = { current: false };
const side = filesSide(HELP_FILES);

/** `session`: whose files it plays with. Also for a block of the Library that is tried (library.ts). */
export function playAlone(project: Project, session: number): HelpRun & Required<Pick<HelpRun, 'problems'>> & { outputs: Pick<OutputsSide, 'preview' | 'reads' | 'picture' | 'map'> } {
  const files = filesOf(session), url = urlOf(session), why = whyOf(session);
  const live = createLive(), { running } = run(project, live, null, { table: null, printed: null }, { ...NOWHERE, session }, files), pictures = createPictures(url, why, running.studio.look);
  const looks = createLooks(running, pictures), ears = new Set<() => void>(), heard = (f: () => void) => { ears.add(f); return () => { ears.delete(f); }; };
  let now = project;
  void createKnown(session)().then(k => running.known(k)).catch(e => console.warn('[content]', e));
  return { live, looks, puck: { feed: running.feed, sim: running.sim, url, picture: scale => <Glass running={running} scale={scale} /> },
    outputs: { preview: output => <Preview key={output} running={running} pictures={pictures} output={output} dark={LIT} />, reads: (output, onWide) => <Reads key={output} running={running} pictures={pictures} output={output} onWide={onWide} />, picture: l => (l.kind === 'image' ? url(l.file) ?? undefined : undefined), map: (output, send, page) => <MapQuiet key={output} page={page} output={output} now={() => now} heard={heard} running={running} pictures={pictures} send={send} /> },
    get problems() { return running.problems; }, hand: h => running.hand(h), change: p => { now = p; running.change(p); for (const f of ears) f(); }, stop() { looks.stop(); running.stop(); pictures.stop(); } };
}
/** The ticks are of this PC, and `main` keeps them: what this window keeps itself goes when another project opens (forgetScenes). */
let ticks: string[] = [];
export const ticked = (done: string[]): void => { ticks = done; };
export const help: HelpSide = { patches: HELP, lessons: LESSONS, play: p => playAlone(p, HELP_FILES), files: side, content: contentSide(HELP_FILES, side.thumbs), feeds, devices, keys: helpKeys, get done() { return ticks; }, onDone: l => { ticks = l; window.ix.lessons(l); } };
