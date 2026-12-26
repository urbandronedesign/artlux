// Who opens a help patch, and the small mark that asks for it. The viewer itself is in help.tsx.
import { createContext, useContext } from 'react';

export interface Helper { /** Patches that show how something is made that is no node: snow, a chart. */ find?: (text: string) => { key: string; name: string; title: string }[]; /** Is there a patch for it? */ has: (use: string) => boolean; /** Null: the list of lessons and of all help. */ open: (use: string | null) => void }
export const HelpContext = createContext<Helper | null>(null);

export function HelpMark({ use, row }: { use: string; /** In a list that keeps the keys. */ row?: true }) {
  const help = useContext(HelpContext);
  return help?.has(use) ? <button className="ask-help" aria-label="Help" title="How it works (F1)" tabIndex={row ? -1 : 0} onPointerDown={e => e.stopPropagation()} onClick={e => { e.preventDefault(); e.stopPropagation(); help.open(use); }}>?</button> : null;
}
