// The launcher shell: identity band, rail, content, credits.
//
// Styling is docs/DESIGN-SYSTEM.md throughout, expressed as the classes in styles.css rather than
// as inline style objects — same tokens, same type scale, same panel-header recipe, same
// interaction film. The tokens themselves are GENERATED from src/renderer/styles/tokens.css on
// every build, so the launcher cannot drift into being a different-looking product.

import { useCallback, useEffect, useRef, useState } from 'react';
import { AppCard } from './AppCard';
import { Credits, Wordmark, APP_TAGLINE } from './brand';
import showIcon from '../../build/icon.svg';
import calibratorIcon from '../../build/icon-calibrator.svg';
import { Projects } from './Projects';
import { Examples } from './Examples';
import { Health } from './Health';
import {
  artluxRunning, calibratorRunning, cancelDownload, downloadInstaller, getLaunchMode, getTestBuilds, isNewer, launcherLatest,
  launcherVersion, onProgress, openApp, productName, resolveLatest, resolveLatestCalibrator, runInstaller,
  scanInstalls, setLaunchMode, setTestBuilds,
  uninstallInstall, updateLauncher,
  type InstallInfo, type InstallScan, type LaunchMode, type Progress, type ReleaseInfo,
} from './api';
import './styles.css';

type Phase = 'idle' | 'checking' | 'downloading' | 'installing';

const TABS = [
  { id: 'install', label: 'Install' },
  { id: 'projects', label: 'Projects' },
  { id: 'examples', label: 'Examples' },
  { id: 'health', label: 'Health' },
] as const;

export default function App() {
  const [tab, setTab] = useState<string>('install');
  const [scan, setScan] = useState<InstallScan | null>(null);
  const [latest, setLatest] = useState<ReleaseInfo | null>(null);
  // ArtLux Calibrator, the suite's second product (calibrator.yml in the same release). Its absence
  // is a normal answer before the suite's first release, so it is a note, never the error panel.
  const [latestCal, setLatestCal] = useState<ReleaseInfo | null>(null);
  const [calNote, setCalNote] = useState('');
  const [calRunning, setCalRunning] = useState(false);
  const [phase, setPhase] = useState<Phase>('idle');
  // Which card the download or the installer belongs to. One runs at a time, for either app.
  const [target, setTarget] = useState<InstallInfo['product'] | null>(null);
  const [checkNote, setCheckNote] = useState('');
  const [testBuilds, setTest] = useState(false);
  // Only the newest check may answer: changing the channel mid-check must not be overwritten by it.
  const checkId = useRef(0);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [error, setError] = useState('');
  const [outcome, setOutcome] = useState('');
  const [running, setRunning] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [ownVersion, setOwnVersion] = useState('');
  // Which ArtLux a project opens in. HELD HERE, not in either tab: Projects and Examples both start
  // the app, and two copies of this state would let one tab show "Normal" while the other launched
  // into calibration. Persisted in Rust — see LaunchModePicker for why it is remembered at all.
  const [mode, setMode] = useState<LaunchMode>('normal');
  const [selfUpdate, setSelfUpdate] = useState<ReleaseInfo | null>(null);
  const [updatingSelf, setUpdatingSelf] = useState(false);
  const unlisten = useRef<(() => void) | null>(null);

  const refresh = useCallback(async () => {
    setScan(await scanInstalls());
    setRunning(await artluxRunning());
    setCalRunning(await calibratorRunning());
  }, []);

  // Coming back to this window is how an operator returns from closing an app, so ask again then:
  // otherwise "Close it to update" would outlive the thing it asks for.
  useEffect(() => {
    const again = () => { refresh(); };
    window.addEventListener('focus', again);
    return () => window.removeEventListener('focus', again);
  }, [refresh]);

  // Write-through: the state changes immediately so the control never lags a click, and the config
  // is updated behind it. A failed write is not worth a banner — the worst case is the mode is not
  // remembered next session, and the control still shows the truth about this one.
  const chooseMode = useCallback((m: LaunchMode) => {
    setMode(m);
    setLaunchMode(m).catch(() => {});
  }, []);

  useEffect(() => {
    refresh();
    getLaunchMode().then(setMode).catch(() => {});
    onProgress(setProgress).then((u) => { unlisten.current = u; });
    (async () => {
      const mine = await launcherVersion();
      setOwnVersion(mine);
      try {
        const l = await launcherLatest();
        // Nothing published yet is the normal state before the first launcher release, and it is
        // not an error to report — the check simply stays silent.
        if (await isNewer(l.version, mine)) setSelfUpdate(l);
      } catch { /* offline, rate-limited, or no launcher release yet */ }
    })();
    return () => { unlisten.current?.(); };
  }, [refresh]);

  // Runs when the window opens, so a card can say "Update available" without being asked. A failure
  // here is a NOTE, not the red panel: a venue PC is often offline, and nothing is broken then.
  const check = useCallback(async () => {
    const id = ++checkId.current;
    setCheckNote(''); setCalNote(''); setPhase('checking');
    const [show, cal] = await Promise.allSettled([resolveLatest(), resolveLatestCalibrator()]);
    if (id !== checkId.current) return;
    if (show.status === 'fulfilled') setLatest(show.value); else setCheckNote(String(show.reason));
    if (cal.status === 'fulfilled') setLatestCal(cal.value); else setCalNote(String(cal.reason));
    // Only if nothing else took over while this was in flight.
    setPhase((p) => (p === 'checking' ? 'idle' : p));
  }, []);
  useEffect(() => { getTestBuilds().then(setTest).catch(() => {}); check(); }, [check]);

  const chooseTestBuilds = async (on: boolean) => {
    if (on === testBuilds) return;
    setError('');
    // Saved BEFORE the check, because Rust reads the choice from the config when it resolves.
    try { await setTestBuilds(on); } catch (e) { setError(String(e)); return; }
    setTest(on);
    // The old channel's answer must not stay clickable while the new one is on its way.
    setLatest(null); setLatestCal(null);
    check();
  };

  const open = async (product: InstallInfo['product']) => {
    setError(''); setOutcome('');
    try { await openApp(product); } catch (e) { setError(String(e)); }
    // The process needs a moment to exist before "Running now" is true.
    setTimeout(refresh, 2500);
  };

  const removeOld = async (quietUninstall: string) => {
    setRemoving(true); setError(''); setOutcome('');
    try {
      const r = await uninstallInstall(quietUninstall);
      setScan(r.scan);
      if (r.ok) setOutcome(r.message); else setError(r.message);
    } catch (e) { setError(String(e)); }
    finally { setRemoving(false); refresh(); }
  };

  // One flow for either app: run_installer infers which from the file name and checks THAT app.
  const installNow = async (product: InstallInfo['product'], rel: ReleaseInfo | null) => {
    if (!rel) return;
    setTarget(product);
    setError(''); setOutcome(''); setProgress(null); setPhase('downloading');
    try {
      const path = await downloadInstaller(rel);
      setPhase('installing');
      const res = await runInstaller(path);
      setOutcome(res.message);
      setScan(res.scan);
      if (!res.ok) setError(res.message);
    } catch (e) {
      // "cancelled" is a user action, not a failure to report as one.
      const msg = String(e);
      if (!msg.includes('cancelled')) setError(msg);
    } finally {
      setPhase('idle');
      setTarget(null);
      refresh();
    }
  };

  // ArtLux Show — or the one ArtLux from before the suite — is what Projects, Examples and Health act
  // on; ArtLux Calibrator is where a split install opens a project to calibrate (api.openTarget).
  const shows = scan?.installs.filter((i) => i.product === 'show') ?? [];
  const primary = shows.find((i) => !i.per_user) ?? shows[0] ?? null;
  const calibrator = scan?.installs.find((i) => i.product === 'calibrator') ?? null;
  // A check in flight does not lock the cards: opening an app needs nothing from the network.
  const busy = phase === 'downloading' || phase === 'installing' || removing;
  const activity = (p: InstallInfo['product']) =>
    target === p && (phase === 'downloading' || phase === 'installing') ? phase : 'idle';

  // "Is the published version newer?" is answered by Rust's semver, never here. A second comparison
  // in TypeScript is a second source of truth, and the naive one is wrong in a way that only shows
  // up late: "0.9.0" > "0.25.0" as strings, so it would stop offering updates at 0.10.0.
  const [updatable, setUpdatable] = useState(false);
  useEffect(() => {
    if (!latest || !primary?.version) { setUpdatable(false); return; }
    let live = true;
    isNewer(latest.version, primary.version).then((v) => { if (live) setUpdatable(v); });
    return () => { live = false; };
  }, [latest, primary?.version]);
  const [calUpdatable, setCalUpdatable] = useState(false);
  useEffect(() => {
    if (!latestCal || !calibrator?.version) { setCalUpdatable(false); return; }
    let live = true;
    isNewer(latestCal.version, calibrator.version).then((v) => { if (live) setCalUpdatable(v); });
    return () => { live = false; };
  }, [latestCal, calibrator?.version]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh' }}>
      <header className="row" style={{ gap: 12, padding: '14px 20px', borderBottom: '1px solid var(--line-2)' }}>
        {/* Never type the app name — the wordmark is drawn from generated outlines (§7). */}
        <span className="fg-1"><Wordmark height={18} /></span>
        <span style={{ width: 1, height: 18, background: 'var(--line-2)' }} />
        <span className="text-mini fg-2">Launcher</span>
        <span className="grow" />
        <span className="caption">{APP_TAGLINE}</span>
      </header>

      <div style={{ display: 'flex', flex: 1, minHeight: 0 }}>
        <nav
          aria-label="Sections"
          className="stack-1"
          style={{ width: 156, borderRight: '1px solid var(--line-2)', padding: 10, background: 'var(--surface-0)' }}
        >
          {TABS.map((t) => (
            <button
              key={t.id}
              className="rail-item"
              aria-current={tab === t.id ? 'page' : undefined}
              onClick={() => setTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </nav>

        <main className="stack-3" style={{ flex: 1, minWidth: 0, overflowY: 'auto', padding: 20 }}>
          {tab === 'projects' && <Projects install={primary} calibrator={calibrator} mode={mode} onModeChange={chooseMode} />}
          {tab === 'examples' && <Examples install={primary} calibrator={calibrator} mode={mode} onModeChange={chooseMode} />}
          {tab === 'health' && <Health install={primary} />}

          {tab === 'install' && <>
            <div className="row">
              <span className="panel-title grow">Apps</span>
              <span className="seg" role="radiogroup" aria-label="Which versions to offer">
                {[false, true].map((on) => (
                  <button
                    key={String(on)} type="button" role="radio" className="seg-item"
                    aria-checked={testBuilds === on} disabled={busy} onClick={() => chooseTestBuilds(on)}
                  >
                    {on ? 'Test builds' : 'Releases'}
                  </button>
                ))}
              </span>
              <button className="btn btn-sm" onClick={() => { refresh(); check(); }} disabled={busy || phase === 'checking'}>
                {phase === 'checking' ? 'Checking…' : 'Check for updates'}
              </button>
            </div>

            {testBuilds && (
              <div className="caption">⚠ Also offering release candidates (rc): the next version, for testing. Not for a running show.</div>
            )}

            <div className="app-grid">
              <AppCard
                name={primary ? productName(primary) : 'ArtLux Show'}
                tagline="Builds and runs the show. Every show machine needs it."
                icon={showIcon}
                install={primary} latest={latest} updatable={updatable} running={running}
                activity={activity('show')} progress={progress} locked={busy || !scan}
                checking={phase === 'checking'} note={checkNote}
                onOpen={() => open('show')} onInstall={() => installNow('show', latest)} onCancel={cancelDownload}
              />
              <AppCard
                name="ArtLux Calibrator"
                tagline="Aligns the projectors. For the machine you calibrate with."
                icon={calibratorIcon}
                install={calibrator} latest={latestCal} updatable={calUpdatable} running={calRunning}
                activity={activity('calibrator')} progress={progress} locked={busy || !scan}
                checking={phase === 'checking'} note={calNote}
                onOpen={() => open('calibrator')} onInstall={() => installNow('calibrator', latestCal)} onCancel={cancelDownload}
              />
            </div>

              {scan?.duplicate && (
                <div className="panel panel-warn panel-tight stack-1" style={{ boxShadow: 'none' }}>
                  {/* Status is colour AND a glyph AND words — never colour alone (§6). */}
                  <div className="text-mini fw-semi" style={{ color: 'var(--warn)' }}>⚠ Two installs are present</div>
                  <div className="text-mini fg-2">
                    A per-user install from before 2026-07-22 sits alongside a per-machine one. Windows treats them as
                    different products, so it will never replace one with the other — you get two Start Menu entries and,
                    depending on which you launch, a different version.
                  </div>
                  {/* The only place this can be fixed from: nothing inside ArtLux can see the state,
                      and Windows will not resolve it on its own. */}
                  {scan.installs.filter((i) => i.per_user && i.quiet_uninstall).map((i) => (
                    <button key={i.dir} className="btn" disabled={busy || removing} onClick={() => removeOld(i.quiet_uninstall)} title={i.dir}>
                      {removing ? 'Removing…' : `Remove the per-user install (${i.version || 'unknown version'})`}
                    </button>
                  ))}
                </div>
              )}

            {outcome && !error && (
              <section className="panel panel-ok panel-tight">
                <div className="text-mini fw-semi" style={{ color: 'var(--ok)' }}>✓ {outcome}</div>
              </section>
            )}
            {error && (
              <section className="panel panel-danger panel-tight stack-1">
                <div className="text-mini fw-semi" style={{ color: 'var(--danger)' }}>✕ That did not work</div>
                <div className="text-mini fg-2">{error}</div>
              </section>
            )}
          </>}
        </main>
      </div>

      <footer className="row" style={{ padding: '10px 20px', borderTop: '1px solid var(--line-2)', alignItems: 'flex-end' }}>
        <Credits />
        <span className="grow" />
        {selfUpdate ? (
          // Says what it DOES, and then does it. It used to read "available" and call window.open,
          // which is a no-op inside a WebView — so the click did nothing at all, and even working it
          // would only have opened release notes rather than updating anything.
          <button
            className="btn btn-primary"
            disabled={updatingSelf}
            title={`Download launcher ${selfUpdate.version}, verify it, install it, and restart`}
            onClick={async () => {
              setUpdatingSelf(true); setError('');
              try {
                // Resolves just before the process exits; the window closing IS the success signal.
                await updateLauncher();
              } catch (e) {
                setError(String(e));
                setUpdatingSelf(false);
              }
            }}
          >
            {updatingSelf ? 'Updating — this window will close…' : `Update launcher to ${selfUpdate.version}`}
          </button>
        ) : (
          ownVersion && <span className="caption">Launcher {ownVersion}</span>
        )}
      </footer>
    </div>
  );
}
