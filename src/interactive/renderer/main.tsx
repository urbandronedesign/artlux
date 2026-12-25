import '@fontsource/ibm-plex-sans/latin-400.css';
import '@fontsource/ibm-plex-sans/latin-600.css';
import '@fontsource/ibm-plex-mono/latin-400.css';
import '../../renderer/styles/tokens.css';
import '@artlux/ix-canvas/canvas.css';
import '@artlux/ix-content/content.css';
import '@artlux/ix-code/code.css';
import '@artlux/ix-puck/puck.css';
import './app.css';
import { Component, useEffect } from 'react';
import type { ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app.tsx';

/** Around everything: React takes away a page with a fault in it, and an empty window would be left. The canvas has a guard of its own, nearer to the work (app.tsx). */
class Last extends Component<{ children: ReactNode }, { fault: string | null }> {
  override state = { fault: null as string | null };
  static getDerivedStateFromError(e: unknown) { return { fault: e instanceof Error ? e.message : String(e) }; }
  override render() {
    if (this.state.fault === null) return this.props.children;
    return <main className="start" role="alert"><h1>ArtLux Interactive</h1><h2>The window cannot be drawn</h2><p>{this.state.fault}</p><p>Your work is safe: what was not saved is kept, and comes back.</p><div className="row"><button className="big main" onClick={() => window.ix.loadAgain()}>Load it again</button></div></main>;
  }
}
/** Only now is there something to see (main/wake.ts). */
const Seen = ({ children }: { children: ReactNode }) => { useEffect(() => { window.ix.shown(); }, []); return children; };
createRoot(document.getElementById('root')!).render(<Last><Seen><App /></Seen></Last>);
