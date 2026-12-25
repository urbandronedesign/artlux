// The show without a project behind it: while it plays the editor is away, and on the start page nothing is open yet.
import { useEffect, useReducer, useState } from 'react';
import { Api, createStore } from './api.ts';
import type { CanvasApi, Now } from './api.ts';
import { Toast } from './canvas.tsx';
import { ShowContext, ShowPage } from './show-page.tsx';
import type { ShowSide } from './show.ts';

/** Over whatever stands there: the show goes on by itself, and somebody who is there can stop that. */
export function ShowComes({ show }: { show: ShowSide }) {
  const [, tick] = useReducer((n: number) => n + 1, 0), at = show.comes?.at;
  useEffect(() => { if (at === undefined) return; const h = setInterval(tick, 200); return () => clearInterval(h); }, [at]);
  if (show.waits !== undefined && show.goOn) return <div className="ixc show-comes" role="alertdialog" aria-label="The show waits for its folder"><p>{show.waits}</p><p className="buttons"><button className="bt" onClick={() => void show.goOn!(false)}>Do not wait</button></p></div>;
  if (at === undefined || !show.goOn) return null;
  const s = Math.max(0, Math.ceil((at - Date.now()) / 1000));
  return <div className="ixc show-comes" role="alertdialog" aria-label="The show goes on"><p><b>{show.now?.file.name}</b> was stopped by accident. It goes on in <b role="timer">{s} s</b></p>
    <p className="buttons"><button className="bt" autoFocus onClick={() => void show.goOn!(false)}>Do not start</button><button className="bt" onClick={() => void show.goOn!(true)}>Start now</button></p></div>;
}

/** The tab *Show* as a page of its own. It fills its parent, and says what went wrong by itself. */
export function ShowAlone({ show }: { show: ShowSide }) {
  // All that the page and its fields ask of a canvas.
  const [api] = useState(() => { const now = createStore({ toast: null } as Partial<Now> as Now); return { now, say(text: string) { now.set({ toast: { text, n: (now.get().toast?.n ?? 0) + 1 } }); } } as Partial<CanvasApi> as CanvasApi; });
  return <Api value={api}><ShowContext value={show}><div className="ixc show-alone"><ShowPage /><Toast /></div></ShowContext></Api>;
}
