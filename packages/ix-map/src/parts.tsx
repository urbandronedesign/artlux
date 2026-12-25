// The small things of the editor: signs, a button.
const SIGNS: Record<string, string> = {
  aim: 'M8 1v4M8 11v4M1 8h4M11 8h4M8 5.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5', shape: 'M3 4l10-1.5L14.5 13 2 11.5z', overlap: 'M1.5 3.5h8v9h-8zM6.5 3.5h8v9h-8z', match: 'M8 2a6 6 0 1 0 0 12zM8 2a6 6 0 0 1 0 12',
  mask: 'M8 2l5.500 4-2 7h-7l-2-7z', add: 'M8 3v10M3 8h10', eye: 'M1.500 8q6.500-9 13 0-6.500 9-13 0M8 6a2 2 0 1 0 0 4 2 2 0 0 0 0-4', shut: 'M1.500 8q6.500 6 13 0M4 10.500l-1 1.500M8 11v2M12 10.500l1 1.500', away: 'M4 4l8 8M12 4l-8 8', done: 'M3 8.500l3.500 3.500L13 4.500',
  keep: 'M2 3h12v10H2zM8 5.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5', cut: 'M2 3h12v10H2zM6 6l4 4M10 6l-4 4',
  corners: 'M2.5 5V2.5H5M11 2.5h2.5V5M13.5 11v2.5H11M5 13.5H2.5V11', curve: 'M2 4q6-3 12 0v8q-6 3-12 0zM8 2.5v11M2 8q6-1 12 0', reset: 'M3 8a5 5 0 1 0 1.8-3.8M3 2.5v3h3', name: 'M2 3.5h12v9H2zM5 8h6',
  grid: 'M2 3h12v10H2zM6 3v10M10 3v10M2 8h12', blend: 'M2 3h12v10H2zM9 3v10M9 6l3-3M9 9.5l5-5M9 13l5-5', focus: 'M8 3a5 5 0 1 0 0 10A5 5 0 0 0 8 3M8 6.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3', grey: 'M2 13V11h3V8.500h3V6h3V3h3v10z', bars: 'M2 3h12v10H2zM5 3v10M8 3v10M11 3v10', checker: 'M3 3h5v5H3zM8 8h5v5H8z', white: 'M2 3h12v10H2z', black: 'M2 3h12v10H2zM2 13L14 3', file: 'M4 1.500h5l3 3v10H4zM9 1.500v3h3',
};
export const Sign = ({ of }: { of: string }) => <svg className="m-sign" viewBox="0 0 16 16" aria-hidden><path d={SIGNS[of]} /></svg>;
export const Bt = ({ sign, word, on, off, act, title }: { sign: string; word: string; on?: boolean; off?: boolean; act(): void; title?: string }) =>
  <button type="button" className={`m-bt${on ? ' on' : ''}`} aria-pressed={on} disabled={off} title={title ?? word} onClick={act}><Sign of={sign} /><span className="m-w">{word}</span></button>;
