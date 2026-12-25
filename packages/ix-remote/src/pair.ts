// Who may press: a PIN of four digits once, then a random token for each phone. Four digits are few, so what protects them is the count of wrong tries.
import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import type { Paired } from './types.ts';

export interface Device { id: string; name: string; /** Of the token. The token itself is only on the phone, so a copy of what is kept opens nothing. */ hash: string; paired: number }
/** What outlives the app. Kept on this PC, never in the folder of the show. */
export interface Kept { pin: string; locked: boolean; /** Wrong tries since the PIN was made or somebody paired. */ wrong: number; devices: Device[] }

const EACH = 5, MINUTE = 60_000, ALL = 20, WINDOW = 10 * MINUTE;
/** After so many wrong tries nobody pairs until the PC makes a new PIN: at most 1 chance in 200, however long somebody tries. Phones that are paired go on. */
export const CLOSED = 50;
export const DEVICES = 50;
const hash = (s: string) => createHash('sha256').update(s).digest(), same = (a: string, b: string) => timingSafeEqual(hash(a), hash(b));
const freshPin = (not?: string): string => { const p = String(randomInt(0, 10000)).padStart(4, '0'); return p === not ? freshPin(not) : p; };
const text = (x: unknown) => typeof x === 'string';

function read(x: unknown): Kept {
  const k = (x && typeof x === 'object' ? x : {}) as Partial<Kept>;
  return {
    pin: text(k.pin) && /^\d{4}$/.test(k.pin!) ? k.pin! : freshPin(), locked: k.locked === true, wrong: Number.isInteger(k.wrong) && k.wrong! >= 0 ? k.wrong! : 0,
    devices: (Array.isArray(k.devices) ? k.devices : []).filter(d => d && text(d.id) && text(d.name) && /^[0-9a-f]{64}$/.test(d.hash)).slice(0, DEVICES).map(d => ({ id: d.id, name: d.name, hash: d.hash, paired: Number(d.paired) || 0 })),
  };
}

export class Pairing {
  readonly kept: Kept;
  /** Why the last change is not kept. */ problem: string | null = null;
  readonly #keep: (k: Kept) => void; readonly #clock: () => number;
  #tries = new Map<string, { n: number; until: number }>(); #lately: number[] = [];
  /** `clock`: in ms, and it never goes back. */
  constructor(kept: unknown, keep: (k: Kept) => void, clock: () => number = () => performance.now()) { this.kept = read(kept); this.#keep = keep; this.#clock = clock; if (JSON.stringify(this.kept) !== JSON.stringify(kept)) this.#save(); }
  #save() { try { this.#keep(structuredClone(this.kept)); this.problem = null; } catch { this.problem = 'The phones could not be saved on this PC. After a restart they need the PIN again.'; } }

  /** ms until somebody at this address may try again. */
  #wait(from: string): number { const t = this.#clock(); this.#lately = this.#lately.filter(x => t - x < WINDOW); return Math.max(0, (this.#tries.get(from)?.until ?? 0) - t, this.#lately.length >= ALL ? this.#lately[0]! + WINDOW - t : 0); }
  get state(): 'open' | 'wait' | 'closed' { return this.kept.wrong >= CLOSED ? 'closed' : this.#wait('') > 0 ? 'wait' : 'open'; }

  pair(pin: unknown, name: unknown, from: string): Paired & { token?: string } {
    if (this.kept.wrong >= CLOSED) return { ok: false, why: 'closed' };
    const wait = this.#wait(from); if (wait > 0) return { ok: false, why: 'wait', seconds: Math.ceil(wait / 1000) };
    if (!text(pin) || !same(pin as string, this.kept.pin)) {
      const n = (this.#tries.get(from)?.n ?? 0) + 1, full = n % EACH === 0;
      this.#tries.set(from, { n, until: full ? this.#clock() + MINUTE * Math.min(60, 2 ** (n / EACH - 1)) : 0 }); this.#lately.push(this.#clock()); this.kept.wrong++; this.#save();
      return { ok: false, why: 'wrong', left: full ? 0 : EACH - (n % EACH) };
    }
    if (this.kept.devices.length >= DEVICES) return { ok: false, why: 'full' };
    const token = randomBytes(32).toString('base64url'), named = (text(name) ? name as string : '').replace(/[^\p{L}\p{N} .,'()_-]/gu, '').trim().slice(0, 40) || 'Phone', has = (s: string) => this.kept.devices.some(d => d.name === s);
    let label = named; for (let i = 2; has(label); i++) label = `${named} ${i}`;
    this.kept.devices.push({ id: randomBytes(6).toString('hex'), name: label, hash: hash(token).toString('hex'), paired: Date.now() });
    this.#tries.delete(from); this.kept.wrong = 0; this.#save();
    return { ok: true, token };
  }
  /** All are compared, so the time says nothing about which one was near. */
  who(token: string | null): Device | null { if (!token) return null; const h = hash(token); let found: Device | null = null; for (const d of this.kept.devices) if (timingSafeEqual(h, Buffer.from(d.hash, 'hex'))) found = d; return found; }
  has(id: string): boolean { return this.kept.devices.some(d => d.id === id); }
  /** One, or all. */
  kick(id?: string) { this.kept.devices = id === undefined ? [] : this.kept.devices.filter(d => d.id !== id); this.#save(); }
  newPin() { this.kept.pin = freshPin(this.kept.pin); this.kept.wrong = 0; this.#tries.clear(); this.#lately = []; this.#save(); }
  lock(on: boolean) { this.kept.locked = on; this.#save(); }
}
