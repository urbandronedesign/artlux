// Plays a help patch or a lesson as the app plays a piece, with a visit, a table and pictures of its own. Nothing of it reaches a file, an output or the open project.
import { createLive } from '@artlux/ix-canvas';
import type { HelpRun, HelpSide } from '@artlux/ix-canvas';
import type { Project } from '@artlux/ix-contracts';
import { HELP, LESSONS } from '@artlux/ix-help';
import { HELP_FILES } from '../preload/bridge.ts';
import { filesOf, filesSide, urlOf, whyOf } from './files.ts';
import { Glass } from './glass.tsx';
import { createPictures, Preview, Reads } from './preview.tsx';
import { run } from './visit.ts';
import type { Sink } from './visit.ts';

/** To nobody: no screen, no strip, no window of the table. */
const NOWHERE: Sink = { door: { on() {}, ready() {}, port(p) { p.close(); }, dead() {} }, room() {}, frame() {} }, LIT = { current: false };
const files = filesOf(HELP_FILES), url = urlOf(HELP_FILES), why = whyOf(HELP_FILES);

function play(project: Project): HelpRun {
  const live = createLive(), { running } = run(project, live, null, { table: null, printed: null }, NOWHERE, files), pictures = createPictures(url, why);
  return { live, puck: { feed: running.feed, sim: running.sim, url, picture: scale => <Glass running={running} scale={scale} /> },
    outputs: { preview: output => <Preview key={output} running={running} pictures={pictures} output={output} dark={LIT} />, reads: (output, onWide) => <Reads key={output} running={running} pictures={pictures} output={output} onWide={onWide} />, picture: l => (l.kind === 'image' ? url(l.file) ?? undefined : undefined) },
    get problems() { return running.problems; }, hand: h => running.hand(h), change: p => running.change(p), stop() { running.stop(); pictures.stop(); } };
}
/** The ticks are of this PC, and `main` keeps them: what this window keeps itself goes when another project opens (forgetScenes). */
let ticks: string[] = [];
export const ticked = (done: string[]): void => { ticks = done; };
export const help: HelpSide = { patches: HELP, lessons: LESSONS, play, files: filesSide(HELP_FILES), get done() { return ticks; }, onDone: l => { ticks = l; window.ix.lessons(l); } };
