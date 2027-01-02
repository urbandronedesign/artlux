import React, { useCallback, useEffect, useState } from 'react';
import { getIpc } from './uiLink';
import type { AssistantAct, AssistantCopy, AssistantNow } from './types';

// Preferences → Assistant. Everything is main's, and kept on this PC rather than in AppSettings or the project: this only asks.
// The key is never shown or sent to a window: main puts it into the clipboard. Status is glyph + colour, never colour alone.

const STATE: Record<AssistantNow['state'], { glyph: string; cls: string; label: string }> = {
  off: { glyph: '○', cls: 'text-fg-3', label: 'Off' },
  on: { glyph: '●', cls: 'text-ok', label: 'On. Nobody is connected.' },
  connected: { glyph: '✓', cls: 'text-ok', label: 'Connected' },
};

export const AssistantSettings: React.FC<{ settings: unknown; onChange: (patch: unknown) => void }> = () => {
  const [now, setNow] = useState<AssistantNow | null>(null);
  const [port, setPort] = useState('');
  const [note, setNote] = useState('');

  const act = useCallback((a: AssistantAct) => {
    getIpc()?.invoke('assistant:act', a).then((n) => { setNow(n as AssistantNow); if (a !== 'state') setPort(String((n as AssistantNow).port)); }).catch(() => {});
  }, []);
  useEffect(() => {
    getIpc()?.invoke('assistant:act', 'state').then((n) => { setNow(n as AssistantNow); setPort(String((n as AssistantNow).port)); }).catch(() => {});
    const off = getIpc()?.on('assistant:changed', (n) => setNow(n as AssistantNow));
    const t = setInterval(() => act('state'), 5000); // a panel window does not hear 'changed': main sends it to the editor
    return () => { off?.(); clearInterval(t); };
  }, [act]);

  const copy = (what: AssistantCopy, said: string) => { getIpc()?.invoke('assistant:copy', what).then(() => setNote(said)).catch(() => setNote('Could not copy.')); };
  if (!now) return <div className="text-xs text-fg-3">…</div>;
  const s = STATE[now.state], sure = () => { const n = Number(port); if (Number.isInteger(n) && n > 1023 && n < 65536) act({ port: n }); else setPort(String(now.port)); };

  return (
    <div className="space-y-3 text-xs text-fg-2">
      <p className="text-micro text-fg-3 leading-snug">
        Lets an AI assistant on this PC, such as the LlmOnLan client or Claude Code, read the open project, find faults in it and
        search the manual. It cannot play or save anything, and it changes nothing by itself. Names and settings of the project go to the machine where the
        assistant&apos;s model runs.
      </p>

      {now.barred ? <div className="rounded border border-line p-2"><span className="text-warn">!</span> {now.barred}</div> : (
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={now.state !== 'off'} onChange={(e) => act(e.target.checked ? 'on' : 'off')} />
          <span className="text-fg-1">Let an assistant on this PC read the project</span>
        </label>
      )}
      <div className="flex items-center gap-2">
        <span className={s.cls}>{s.glyph}</span>
        <span>{s.label}{now.state === 'connected' && now.who ? `: ${now.who}` : ''}</span>
      </div>
      {now.trouble && <div className="rounded border border-line p-2"><span className="text-danger">✕</span> {now.trouble}</div>}

      <label className="flex items-center gap-2">
        <input type="checkbox" checked={now.atStart} onChange={(e) => act({ atStart: e.target.checked })} />
        <span>Turn it on when the app starts</span>
      </label>
      {__ARTLUX_APP__ !== 'show' && (
        <label className="flex items-start gap-2">
          <input type="checkbox" className="mt-0.5" checked={now.propose} onChange={(e) => act({ propose: e.target.checked })} />
          <span>Let it propose changes to the projectors, people and screens of the 3D scene. Each one waits on a card until you press Accept, and Undo takes it back.</span>
        </label>
      )}
      <div className="flex items-center gap-2">
        <span>Port</span>
        <input className="num w-20 bg-surface-2 border border-line-1 rounded text-fg-1 px-1 py-0.5" inputMode="numeric" value={port}
          onChange={(e) => setPort(e.target.value)} onBlur={sure} onKeyDown={(e) => { if (e.key === 'Enter') sure(); }} />
      </div>

      <section className="space-y-1">
        <div className="text-fg-1">What the assistant&apos;s program needs</div>
        <div className="flex flex-wrap items-center gap-3">
          <button className="underline text-fg-1" onClick={() => copy('address', 'Address copied.')}>Copy address</button>
          <button className="underline text-fg-1" onClick={() => copy('key', 'Key copied. Treat it like a password.')}>Copy key</button>
          <button className="underline" onClick={() => copy('json', 'Setup copied, with the key in it.')}>Copy as JSON</button>
          <button className="underline" onClick={() => { act('new-key'); setNote('The old key no longer works. Copy the new one into each program.'); }}>New key</button>
        </div>
        {note && <div className="text-fg-3">{note}</div>}
      </section>
    </div>
  );
};
