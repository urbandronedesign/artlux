// What the window and the main process say to each other about the devices of the room (main/talk.ts): messages both ways, and how each device is.
import type { Id, Said, TalkValue } from '@artlux/ix-contracts';

/** What changed of one device since the last batch. `now`: only the names with a new value. `fresh`: forget what was known of it. */
export interface Came { fresh?: true; kind: 'osc' | 'websocket'; there: boolean; open: boolean; links: number; wrong: string | null; asks?: true; now?: Record<string, TalkValue>; heard?: { name: string; value: TalkValue }[] }
/** Messages for the project `session`. The next batch comes only after the window has said `got`: a window that is slow gets fewer, larger ones, and none is lost. */
export interface TalkBatch { session: number; turn: number; devices: Record<Id, Came>; /** All there are: another one is gone. */ all: Id[] }
export type TalkTell = { is: 'ready'; session: number } | { is: 'got'; turn: number } | { is: 'said'; session: number; said: Said[] };

/** For the list on the page Outputs. */
export interface DeviceNow {
  /** `off`: it has no address or port yet. `waits`: nobody is there. `asks`: it needs the network, and nobody has allowed it. */
  is: 'off' | 'waits' | 'there' | 'asks' | 'wrong';
  /** In words. */ why: string | null;
  /** The person at this PC has said that the network may reach its port, or that we may connect to it. */ allowed: boolean;
  /** The same for sending to it by OSC. Null: that needs no word. */ sends: boolean | null;
  /** Where a device must connect or send to, the best one first. */ at: string[];
  /** So many boards are connected. */ links: number;
  /** The last message. `ago`: in ms, when this was written. */ heard: { ago: number; text: string; perSecond: number } | null;
  /** The last one that went out. */ said: { ago: number; text: string } | null;
}
export type TalkNow = Readonly<Record<Id, DeviceNow>>;
/** `allow`: the person at this PC says that the network may reach this port, or that we may connect to this address. `sends`: that we may send there by OSC. */
export type TalkAct = { do: 'allow'; device: Id; on: boolean; sends?: true } | { do: 'try'; device: Id; name: string; value: TalkValue };
