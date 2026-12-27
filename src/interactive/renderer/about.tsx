// Help ▸ About ArtLux Interactive: which version this is, who made it, and what one may do with it. Nothing else: the licences of all parts lie beside the program (THIRD-PARTY.txt).
import { useEffect, useRef } from 'react';
import { AUTHORS, CREDIT_LABEL, LICENSE_DLSS, LICENSE_HEADLINE } from '../../../shared/credits.ts';
import icon from '../main/icon.svg';

// The one sentence of the suite on two lines, so that no line ends on its "no".
const LICENCE = LICENSE_HEADLINE.split(' — ').map(l => l.charAt(0).toUpperCase() + l.slice(1));

export function About({ version, onClose }: { version: string; onClose: () => void }) {
  const box = useRef<HTMLDialogElement>(null);
  // `showModal`: the page behind gets no key and no click, and the focus comes back where it was.
  useEffect(() => { const e = box.current!; e.showModal(); return () => e.close(); }, []);
  // The box itself is hit only outside of what is in it.
  return <dialog ref={box} className="about" aria-labelledby="about" onCancel={e => { e.preventDefault(); onClose(); }} onClick={e => { if (e.target === e.currentTarget) onClose(); }}><div>
    <img src={icon} alt="" width={56} height={56} />
    <h2 id="about">ArtLux Interactive</h2>
    <p className="version">Version {version}{/-/.test(version) && ' · test build'}</p>
    <dl><dt>{CREDIT_LABEL}</dt><dd>{AUTHORS.map(a => <span key={a}>{a}</span>)}</dd>
      <dt>Licence</dt><dd>{LICENCE.map(l => <span key={l}>{l}</span>)}</dd></dl>
    {LICENSE_DLSS && <p className="credit">{LICENSE_DLSS}</p>}
    <button className="big" autoFocus onClick={onClose}>Close</button>
  </div></dialog>;
}
