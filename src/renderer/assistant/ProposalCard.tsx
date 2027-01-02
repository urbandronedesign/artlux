// What an assistant proposes, in front of the person who decides. Nothing has changed yet; Accept is one undo step (App).
import React, { useEffect, useState } from 'react';
import { AlertTriangle, Bot } from 'lucide-react';
import { Button } from '../components/ui';
import { useWaiting, type Waiting } from './proposalStore';

const MOST = 12;
const Card: React.FC<{ p: Waiting; onAccept: () => void; onRefuse: () => void }> = ({ p, onAccept, onRefuse }) => {
  // The assistant may send a better one while the person reads. A click meant for the old one must not accept the new one.
  const [ready, setReady] = useState(false);
  useEffect(() => { const t = setTimeout(() => setReady(true), 800); return () => clearTimeout(t); }, []);
  return (
    <div role="dialog" aria-label="A proposal of the assistant" className="fixed bottom-9 left-1/2 -translate-x-1/2 z-toast w-[34rem] max-w-[92vw] max-h-[60vh] flex flex-col bg-surface-2 border border-line-2 rounded-lg shadow-xl text-xs text-fg-2">
      <div className="flex items-center gap-2 px-3 py-2 border-b border-line-1">
        <Bot size={14} className="text-accent" /><span className="text-fg-1 font-medium">The assistant proposes{p.replaced ? ' something else' : ''}</span>
        <span className="ml-auto text-fg-3">Nothing has changed yet</span>
      </div>
      <div className="overflow-y-auto px-3 py-2 space-y-2">
        {p.faults.length > 0 && (
          <div className="rounded border border-warn/50 p-2 space-y-1">
            <div className="flex items-center gap-1.5 text-warn"><AlertTriangle size={12} /> New or worse faults</div>
            <ul className="list-disc pl-4 space-y-0.5">{p.faults.slice(0, MOST).map((f) => <li key={f}>{f}</li>)}{p.faults.length > MOST && <li>and {p.faults.length - MOST} more</li>}</ul>
          </div>
        )}
        <ul className="list-disc pl-4 space-y-0.5 text-fg-1">{p.lines.slice(0, MOST).map((l, i) => <li key={i}>{l}</li>)}{p.lines.length > MOST && <li>and {p.lines.length - MOST} more changes</li>}</ul>
        {p.rows.length > 0 && (
          <table className="w-full">
            <thead><tr className="text-fg-3 text-left"><th className="font-normal pr-2">Light on</th><th className="font-normal pr-2">Now</th><th className="font-normal">After</th></tr></thead>
            <tbody>{p.rows.slice(0, MOST).map((r, i) => <tr key={i}><td className="text-fg-1 pr-2">{r.screen}</td><td className="pr-2">{r.before}</td><td>{r.after}</td></tr>)}</tbody>
          </table>
        )}
      </div>
      <div className="flex items-center gap-2 px-3 py-2 border-t border-line-1">
        <span className="text-fg-3">The new places are drawn in orange. Undo takes all of it back.</span>
        <Button size="sm" variant="ghost" className="ml-auto" disabled={!ready} onClick={onRefuse}>Refuse</Button>
        <Button size="sm" disabled={!ready} onClick={onAccept}>Accept</Button>
      </div>
    </div>
  );
};

export const ProposalCard: React.FC<{ onAccept: () => void; onRefuse: () => void }> = (c) => { const p = useWaiting(); return p ? <Card key={p.n} p={p} {...c} /> : null; };
