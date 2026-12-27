// The first thing one sees: a new project, one of before, or what a crash left.
import { useEffect, useState } from 'react';
import type { Lost, Recent } from '../preload/bridge.ts';
import { TEMPLATES } from '@artlux/ix-help';
import type { Template } from '@artlux/ix-help';
import { LICENSE_DLSS } from '../../../shared/credits.ts';

/** What a licence wants to be seen while the app starts, and here. Null when the package does not carry it. */
const Credit = () => LICENSE_DLSS && <p className="credit">{LICENSE_DLSS}</p>;

/** "today 14:32", "yesterday 9:05", else the date: that is how one remembers. */
export function when(at: number, now = Date.now()): string {
  const d = new Date(at), time = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }), days = Math.round((new Date(now).setHours(0, 0, 0, 0) - new Date(at).setHours(0, 0, 0, 0)) / 86_400_000);
  return days === 0 ? `today ${time}` : days === 1 ? `yesterday ${time}` : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** While the app looks for the work of last time. Most often one never reads it, but the window is not empty. */
export function Starting({ what = 'Starting…', stuck = null }: { what?: string; /** Why it does not go on. */ stuck?: string | null }) {
  const [long, setLong] = useState(false);
  useEffect(() => { const h = setTimeout(() => setLong(true), 6000); return () => clearTimeout(h); }, []);
  return <main className="start" role="status"><h1>ArtLux Interactive</h1>
    {stuck !== null ? <><p>The app cannot begin: {stuck}</p><p>Your work is safe: what was not saved is kept.</p><div className="row"><button className="big main" onClick={() => window.ix.loadAgain()}>Try again</button></div></>
      : <><p>{what}</p>{long && <p>This takes longer than usual. Perhaps the project of last time stands on a disk or a network that does not answer.</p>}</>}
    <Credit />
  </main>;
}
export function LostCard({ lost, onRecover, onDiscard }: { lost: Lost; onRecover: () => void; onDiscard: () => void }) {
  const [sure, setSure] = useState(false);
  return <main className="start"><h1>ArtLux Interactive</h1>
    <section className="lost" role="alert"><h2>The app did not close normally</h2>
      <p><b>{lost.name}</b> was open {when(lost.at)}{lost.find === 'changes' ? (lost.path === null ? ', and was never saved.' : ', with changes that are not saved.') : lost.damaged !== null ? '. What was not saved cannot be read: its copy is damaged.' : '. No unsaved changes were found.'}</p>
      {lost.find === 'copy' && <p>Its folder cannot be opened any more, but here is a copy of it as it was last saved.</p>}
      {lost.path !== null && <p className="path">{lost.path}</p>}
      {lost.damaged !== null && <p>The damaged copy is kept, somebody may still get something out of it:<br /><span className="path">{lost.damaged}</span></p>}
      {sure ? <><p>{lost.find === 'copy' ? 'This copy will be gone, and its folder cannot be opened.' : lost.path === null ? 'You can bring it back from the File menu, in a new project.' : 'You can bring the changes back from the File menu when this project is open. On the disk it stays as it was last saved.'}</p><div className="row"><button className="big" onClick={() => setSure(false)}>Back</button><button className="big danger" onClick={onDiscard}>{lost.find === 'changes' && lost.path !== null ? 'Throw the changes away' : 'Throw it away'}</button></div></>
        : <div className="row">{lost.find && <button className="big main" autoFocus onClick={onRecover}>{lost.find === 'changes' ? 'Recover it' : lost.find === 'copy' ? 'Open the copy' : lost.damaged !== null ? 'Open what was saved' : 'Open it again'}</button>}<button className="big" onClick={() => (lost.find === 'changes' || lost.find === 'copy' ? setSure(true) : onDiscard())}>{lost.find === 'changes' ? 'Do not recover it' : 'Close it'}</button></div>}
    </section></main>;
}
export function Start({ onShow, recent, onNew, onTemplate, onOpen, onExample, onRecent, onForget }: { /** Several projects, one after the other. */ onShow: () => void; recent: Recent[]; onNew: () => void; onTemplate: (t: Template) => void; onOpen: () => void; onExample: () => void; onRecent: (path: string) => void; onForget: (path: string) => void }) {
  // Who has never been here learns more from a piece that runs than from an empty one.
  const first = !recent.length, example = <button key="example" className={`big ${first ? 'main' : ''}`} onClick={onExample}>Open the example</button>;
  return <main className="start"><h1>ArtLux Interactive</h1><p className="for">Make pieces for a touch table: visitors move pucks and press buttons, films and lights answer.</p>
    <div className="row">{first && example}<button className={`big ${first ? '' : 'main'}`} onClick={onNew}>New project</button><button className="big" onClick={onOpen}>Open…</button><button className="big" onClick={onShow}>Show…</button>{!first && example}</div>
    <h2>Begin with</h2>
    <div className="templates">{TEMPLATES.map(t => <button key={t.name} className="big" onClick={() => onTemplate(t)}><b>{t.name}</b><i>{t.about}</i></button>)}</div>
    <h2>Recent projects</h2>
    {recent.length ? <ul>{recent.map(r => <li key={r.path}><button className="go" onClick={() => onRecent(r.path)}><b>{r.name}</b><span className="path" title={r.path}>{r.path}</span><i>{when(r.at)}</i></button><button className="x" title="Remove it from this list. The project stays on the disk." aria-label={`Remove ${r.name} from this list`} onClick={() => onForget(r.path)}>✕</button></li>)}</ul>
      : <p className="none">The projects you open or save are listed here.</p>}
    <Credit />
  </main>;
}
