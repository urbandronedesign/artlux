// In the test build browser-output.ts gets this in the place of `electron` (output-same.mts): the same, but one can look into the way between it and its page, and ask for the picture of a window.
import * as electron from 'electron';
import type { MessagePortMain } from 'electron';

export const { app, BrowserWindow, ipcMain, screen, utilityProcess, session, protocol } = electron;
export type { Display, MessagePortMain, Session, UtilityProcess } from 'electron';
let way: MessagePortMain | null = null, asks = 0;
export const waits = new Map<number, (m: { w: number; h: number; rgba: Uint8Array | null }) => void>();
/** The first channel that it makes for a page is the way to that page: only there `up` is said. */
export class MessageChannelMain {
  port1: MessagePortMain; port2: MessagePortMain;
  constructor() { const c = new electron.MessageChannelMain(); this.port1 = c.port1; this.port2 = c.port2; c.port1.on('message', e => { const m = e.data as { kind?: string; ask?: number }; if (m.kind === 'up') way = c.port1; if (m.kind === 'shot') { waits.get(m.ask!)?.(e.data as never); waits.delete(m.ask!); } }); }
}
export const ways = {
  shoot: (id: string) => new Promise<{ w: number; h: number; rgba: Uint8Array } | null>(r => { const n = ++asks, late = setTimeout(() => { waits.delete(n); r(null); }, 1000); waits.set(n, m => { clearTimeout(late); r(m.rgba ? { w: m.w, h: m.h, rgba: m.rgba } : null); }); try { way?.postMessage({ kind: 'shoot', id, ask: n }); } catch { /* That page is gone. */ } }),
};
