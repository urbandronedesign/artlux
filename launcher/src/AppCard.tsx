// One card per app of the suite: ArtLux Show, ArtLux Calibrator, ArtLux Interactive.
//
// A card answers three questions in the order an operator asks them: which app is this, what have I
// got, what can I do about it. So the primary button is the one thing worth doing (install it, or
// update it) and an app that is up to date has none: only Open. Reinstalling is a repair, not a next
// step, so it lives under Details with where the install is and how it was found.
//
// The accent marks the ACTION, never the app: the cards differ by icon and words, not by hue
// (docs/DESIGN-SYSTEM.md, colour is selection or status).

import { useState } from 'react';
import { mb, type InstallInfo, type Progress, type ReleaseInfo } from './api';

export interface AppCardProps {
  name: string;
  tagline: string;
  icon: string;
  install: InstallInfo | null;
  latest: ReleaseInfo | null;
  /** Rust's semver answer. Never compared here: "0.9.0" > "0.25.0" as strings. */
  updatable: boolean;
  running: boolean;
  /** What THIS card is doing. Another card being busy only disables the buttons (`locked`). */
  activity: 'idle' | 'downloading' | 'installing';
  progress: Progress | null;
  locked: boolean;
  checking: boolean;
  /** Why there is no release to offer, when a check ran and found none. A note, not an error. */
  note: string;
  onOpen: () => void;
  onInstall: () => void;
  onCancel: () => void;
}

export function AppCard(p: AppCardProps) {
  const [details, setDetails] = useState(false);
  const { install, latest } = p;
  const offer = latest && (!install || p.updatable);
  // A test build is AHEAD of the public release. Offering to "reinstall" that release would downgrade it.
  const current = !!latest && !!install && latest.version === install.version;
  const pct = p.progress?.total ? Math.min(100, (p.progress.received / p.progress.total) * 100) : 0;

  const status = !install
    ? 'Not installed'
    : p.updatable ? 'Update available'
      : current ? 'Up to date'
        : latest && install.version ? `Newer than the public ${latest.version}` : '';

  return (
    <section className="panel app-card" aria-label={p.name}>
      <div className="app-card-head">
        <img src={p.icon} alt="" className="app-card-icon" draggable={false} />
        <div className="grow">
          <div className="row" style={{ minHeight: 24 }}>
            <span className="text-sm fw-semi grow truncate">{p.name}</span>
            {install && (
              <button className="btn btn-ghost btn-sm" aria-expanded={details} onClick={() => setDetails(!details)}>
                {details ? 'Hide details' : 'Details'}
              </button>
            )}
          </div>
          <div className="text-mini fg-2">{p.tagline}</div>
          <div className="row text-mini" style={{ marginTop: 6 }}>
            {install && <span className="fw-med">{install.version ? `Version ${install.version}` : 'Unknown version'}</span>}
            {/* Status is a glyph AND words; colour only repeats them (§6). */}
            {status && (
              <span className={p.updatable || !install ? 'fg-1' : 'fg-2'}>
                {install && !p.updatable && <span style={{ color: 'var(--ok)' }}>✓ </span>}
                {install && p.updatable && <span style={{ color: 'var(--accent)' }}>↑ </span>}
                {status}
              </span>
            )}
          </div>
        </div>
      </div>

      {details && install && (
        <div className="app-card-details stack-1">
          <div className="mono text-mini fg-2 truncate" title={install.dir}>{install.dir}</div>
          <div className="caption">{install.per_user ? 'Per-user' : 'Per-machine'} · found via {install.found_by}</div>
          {current && (
            <button className="btn btn-sm" style={{ marginTop: 8 }} disabled={p.locked || p.running} onClick={p.onInstall}>
              Reinstall {latest.version}
            </button>
          )}
        </div>
      )}

      <div className="app-card-foot">
        {p.activity === 'idle' ? (
          <>
            <div className="row">
              {install && <button className="btn app-card-action" disabled={p.locked} onClick={p.onOpen}>Open</button>}
              {offer && (
                <button className="btn btn-primary app-card-action" disabled={p.locked || p.running} onClick={p.onInstall}>
                  {install ? `Update to ${latest.version}` : `Install ${latest.version}`}
                </button>
              )}
            </div>
            <div className="caption app-card-hint">
              {p.running && offer ? 'Running now. Close it to update.'
                : p.running ? 'Running now.'
                  : offer ? `${mb(latest.size)} download. Windows will ask for administrator permission.`
                    : p.checking && !latest ? 'Checking for a newer version…'
                      : p.note}
            </div>
          </>
        ) : (
          <>
            <div className="row" style={{ minHeight: 31 }}>
              <div className="bar grow"><i style={{ width: p.activity === 'installing' ? '100%' : `${pct}%` }} /></div>
              {p.activity === 'downloading' && <button className="btn" onClick={p.onCancel}>Cancel</button>}
            </div>
            <div className="caption app-card-hint">
              {p.activity === 'installing'
                ? 'Installing, with everything it needs to run.'
                : p.progress ? `${mb(p.progress.received)} of ${mb(p.progress.total)}. Verified before it is run.` : 'Starting the download…'}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
