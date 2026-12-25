// The mark of a problem, on the thing concerned. Its text is in the title, and in full in the inspector.
import type { Sign } from './model.ts';

export const SignMark = ({ sign }: { sign: Sign | undefined }) => (sign ? <span className={`sign ${sign.level}`} role="img" aria-label={sign.texts.join(' ')} title={sign.texts.join('\n')}>{sign.level === 'error' ? '✕' : '!'}</span> : null);
export const Problems = ({ sign }: { sign: Sign | undefined }) => (sign ? <div className={`problems ${sign.level}`}>{sign.texts.map(t => <p key={t}>{t}</p>)}</div> : null);
