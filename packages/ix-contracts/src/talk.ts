// OSC and WebSocket: messages from and to devices on the network, such as a board with a sensor or another program. Pins, texts and search words of the four nodes in one place, and what the app tells the graph.
// An address belongs to the ROOM, never to a node: a node names a device, and only the person at the PC opens a port. The graph never touches a socket: it is told what came (`TalkFacts`), and it says what it sends (`Said`).
import type { LibraryPins } from './library.ts';
import type { Pins, PinSpec } from './nodes.ts';
import type { Id, PinKind, Value } from './values.ts';

export const OSC_IN = 'artlux/osc-receiver@1', OSC_OUT = 'artlux/osc-sender@1', WS_IN = 'artlux/websocket-receiver@1', WS_OUT = 'artlux/websocket-sender@1';

/** One of the room. OSC: each half may be missing. */
export type RoomDevice =
  | { kind: 'osc'; name: string; /** We send there. */ host?: string; port?: number; /** It sends to this port of our PC. */ listen?: number }
  | { kind: 'websocket'; name: string; /** It connects to us, on this port. */ way: 'in'; port: number }
  | { kind: 'websocket'; name: string; /** We connect to it. */ way: 'out'; /** Such as `ws://sensor.local:81`. Empty: not yet. */ url: string };
export type DeviceKind = RoomDevice['kind'];
/** Which kind of device each node needs, and which half of it. */
export const TALKS: Readonly<Record<string, { kind: DeviceKind; does: 'hears' | 'says' }>> = { [OSC_IN]: { kind: 'osc', does: 'hears' }, [OSC_OUT]: { kind: 'osc', does: 'says' }, [WS_IN]: { kind: 'websocket', does: 'hears' }, [WS_OUT]: { kind: 'websocket', does: 'says' } };
export const DEVICE_KINDS: Readonly<Record<DeviceKind, string>> = { osc: 'OSC', websocket: 'WebSocket' };
/** Letters of an address or a name, letters of a text, and items of a list: more than that is cut or refused. */
export const MAX_WORD = 200, MAX_TEXT = 10_000, MAX_VALUES = 1000;
/** What a message without a name is called. */
export const PLAIN_NAME = 'value';

/** What goes over the wire. An empty list: a message that says only that it came. */
export type TalkValue = number | string | boolean | (number | string | boolean)[];
export interface DeviceFact {
  kind: DeviceKind;
  /** It has a connection. OSC knows none: then it is true as soon as something was heard. */
  there: boolean;
  /** What is sent now goes out. */
  open: boolean;
  /** Goes up with each new connection: that board knows no value yet. */
  links?: number;
  /** In words: why nothing can come or go. */
  wrong?: string;
  /** The person at this PC has not allowed yet that anything goes there. */
  asks?: true;
  /** The last word on each address or name, so a block that begins later knows it too. */
  now?: Readonly<Record<string, TalkValue>>;
  /** What came since the last image, oldest first. */
  heard?: readonly { name: string; value: TalkValue }[];
}
/** By the id of the device. Given by the caller, never read by a node: so a visit that is played again is the same. Absent: a preview or a test. */
export type TalkFacts = Readonly<Record<Id, DeviceFact>>;
/** One message to a device. `name`: an OSC address, or a name; empty: the bare value. */
export interface Said { device: Id; name: string; value: TalkValue }
/** The same address, as it is meant: many forget the first stroke. */
export const oscAddress = (s: string): string => { const a = s.trim(); return !a || a.startsWith('/') ? a : `/${a}`; };

type More = Partial<PinSpec>;
const EMPTY: Partial<Record<PinKind, Value>> = { number: 0, switch: false, text: '', list: [] };
const pin = (name: string, kind: PinKind, about: string, more: More = {}): PinSpec => (kind === 'event' ? { name, kind, about, ...more } : { name, kind, value: EMPTY[kind] ?? null, about, ...more });
const seldom = { optional: true } as const, tags = (s: string) => s.split(', ');
const enabled = pin('Enabled', 'switch', 'Off: it hears nothing, and keeps its last value.', { value: true, ...seldom }), received = pin('Received', 'event', 'Fires for each message, also when the value is the same.');
const value = pin('Value', 'number', 'The last value that came. It stays until the next one.'), connected = pin('Connected', 'switch', 'On while the device is there.');
const device = (who: string) => pin('Device', 'text', `${who} It is one of the devices of the room, on the page Outputs.`);
const sends: PinSpec[] = [pin('Value', 'number', 'What is sent: a number, a text, a switch, a point, a colour or a list. A list goes as one message.', { also: ['text', 'switch', 'list', 'point', 'colour'] }), pin('Send', 'event', 'Sends the value now. Nothing wired: it is sent each time it changes.', seldom)];
const most = pin('Most Per Second', 'number', 'Never more messages than this. The last value always arrives.', { value: 30, min: 1, max: 60, ...seldom });
const kind = (choices: string[], about: string) => pin('Kind', 'choice', about, { value: 'Number', choices });

export const TALK: Record<string, LibraryPins> = {
  [OSC_IN]: {
    name: 'OSCReceiver', category: 'IO', tags: tags('osc, open sound control, udp, wifi, receive, message, sensor, arduino, esp32, esp8266, touchdesigner, max msp, puredata, qlab, ableton, console, phone, touchosc, remote, input, external, device'),
    about: 'Hears one OSC address from a device or another program, such as /sensor/distance. The device and its port are in the room, and several nodes share one.',
    in: [enabled], out: [value, received],
    set: [device('Who sends.'), pin('Address', 'text', 'The OSC address it listens to, such as /sensor/distance.', { value: '/value' }), kind(['Number', 'Text', 'List'], 'What comes. Number takes the first one of several; List takes them all.')],
  },
  [OSC_OUT]: {
    name: 'OSCSender', category: 'IO', tags: tags('osc, open sound control, udp, wifi, send, message, arduino, esp32, esp8266, touchdesigner, max msp, puredata, qlab, ableton, resolume, light desk, console, cue, output, external, device'),
    about: 'Sends a value to a device or another program by OSC. It goes out only while the room is on, as with the lamps. Where it goes is in the room.',
    in: sends, out: [], set: [device('Who gets it.'), pin('Address', 'text', 'The OSC address it is sent to, such as /cue/1/start.', { value: '/value' }), most],
  },
  [WS_IN]: {
    name: 'WebSocketReceiver', category: 'IO', tags: tags('websocket, web socket, ws, wifi, receive, message, sensor, arduino, esp32, esp8266, microcontroller, distance, button, potentiometer, input, external, device, iot'),
    about: 'Hears one value from a small board or a program, such as {"distance": 12.3}. The device connects to this PC, or this PC to it: that is in the room.',
    in: [enabled], out: [value, received, connected],
    set: [device('Who sends.'), pin('Name', 'text', 'The name in the message: distance for {"distance": 12.3}. A message without a name is called value.', { value: PLAIN_NAME }), kind(['Number', 'Switch', 'Text', 'List', 'Event'], 'What comes. Event: only that it came, such as a button that is pressed.')],
  },
  [WS_OUT]: {
    name: 'WebSocketSender', category: 'IO', tags: tags('websocket, web socket, ws, wifi, send, message, arduino, esp32, esp8266, microcontroller, led, motor, servo, relay, output, external, device, iot'),
    about: 'Sends a value to a small board or a program, such as {"led": true}. It goes out only while the room is on, as with the lamps.',
    in: sends, out: [connected], set: [device('Who gets it.'), pin('Name', 'text', 'The name in the message: led gives {"led": true}. Empty: only the value is sent.', { value: PLAIN_NAME }), most],
  },
};
const VALUES: Record<string, PinKind> = { Switch: 'switch', Text: 'text', List: 'list' };
const byKind = (use: string) => (set: Record<string, Value>): Pins => { const d = TALK[use]!, k = VALUES[String(set.Kind)]; return use === WS_IN && set.Kind === 'Event' ? { ...d, out: d.out.filter(p => p !== value) } : k ? { ...d, out: d.out.map(p => (p === value ? { ...value, kind: k, value: EMPTY[k]! } : p)) } : d; };
export const TALK_PINS: Record<string, (set: Record<string, Value>) => Pins> = { [OSC_IN]: byKind(OSC_IN), [WS_IN]: byKind(WS_IN) };

/** Letters, digits, dots and dashes; or IPv6. No `http://`, and no port in it. */
export const isHost = (s: unknown): boolean => typeof s === 'string' && s.length <= 253 && (/^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*\.?$/i.test(s) || /^[0-9a-f:]*:[0-9a-f:.]*$/i.test(s));
export const isPort = (n: unknown): boolean => Number.isInteger(n) && (n as number) >= 1024 && (n as number) <= 65535;
/** Its host, or null when it is no address of a WebSocket. A name and a password in it are refused: the project would carry them. */
export function socketHost(url: unknown): string | null {
  const m = typeof url === 'string' && url.length <= 500 ? /^wss?:\/\/(\[[0-9a-f:.]+\]|[^/:?#@\s[\]\\]+)(?::(\d{1,5}))?(?:[/?][^\s#\\]*)?$/i.exec(url) : null, host = (m?.[1] ?? '').replace(/^\[|\]$/g, '');
  return m && isHost(host) && (m[2] === undefined || Number(m[2]) >= 1 && Number(m[2]) <= 65535) ? host : null;
}
/** Only this computer hears it. */
export const isHere = (host: string): boolean => /^(localhost\.?|127(\.\d{1,3}){3}|::1)$/i.test(host);
/** Why the room cannot have this device, or null. An address that is not written yet is none. */
export function badDevice(d: RoomDevice): string | null {
  if (!d.name.trim() || d.name.length > 100) return 'A device needs a name of 1 to 100 letters';
  if (d.kind === 'osc') {
    if (d.host && isHost(d.host) && d.host.includes(':')) return `"${d.host.slice(0, 60)}" cannot be used: OSC goes out by IPv4 here, not IPv6. Write numbers such as 127.0.0.1, or a name`;
    if (d.host !== undefined && d.host !== '' && !isHost(d.host)) return `"${d.host.slice(0, 60)}" is no address: write only a name or numbers, such as 127.0.0.1`;
    if (d.port !== undefined && !(Number.isInteger(d.port) && d.port >= 1 && d.port <= 65535)) return 'The port it is sent to must be a whole number from 1 to 65535';
    return d.listen !== undefined && !isPort(d.listen) ? 'The port of this PC must be a whole number from 1024 to 65535' : null;
  }
  if (d.way === 'in') return isPort(d.port) ? null : 'The port of this PC must be a whole number from 1024 to 65535';
  return d.url === '' || socketHost(d.url) !== null ? null : `"${d.url.slice(0, 60)}" is no address of a WebSocket: it looks like ws://sensor.local:81`;
}
/** The next free port for a device that connects to us: two of them cannot wait on one. */
export function freePort(devices: Readonly<Record<Id, RoomDevice>> | undefined, from: number, kind: DeviceKind = 'websocket'): number {
  const taken = new Set(Object.values(devices ?? {}).map(d => (d.kind !== kind ? undefined : d.kind === 'osc' ? d.listen : d.way === 'in' ? d.port : undefined)));
  let n = from; while (taken.has(n)) n = n >= 65535 ? 1024 : n + 1;
  return n;
}
/** Of a kept visit, that may be damaged. */
export function isTalk(v: unknown): v is TalkFacts {
  const rec = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x), one = (x: unknown) => typeof x === 'string' || typeof x === 'boolean' || typeof x === 'number' && Number.isFinite(x), good = (x: unknown) => (Array.isArray(x) ? x.every(one) : one(x));
  return rec(v) && Object.values(v).every(f => rec(f) && (f.kind === 'osc' || f.kind === 'websocket') && typeof f.there === 'boolean' && typeof f.open === 'boolean' && (f.wrong === undefined || typeof f.wrong === 'string') && (f.asks === undefined || f.asks === true) && (f.now === undefined || rec(f.now) && Object.values(f.now).every(good)) && (f.heard === undefined || Array.isArray(f.heard) && f.heard.every(h => rec(h) && typeof h.name === 'string' && good(h.value))));
}
