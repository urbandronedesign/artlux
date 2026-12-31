import { contextBridge, ipcRenderer, webUtils } from 'electron';
import { STUDIO_PORT, STUDIOS, TABLE_PORT } from './bridge.ts';
import type { Bridge } from './bridge.ts';
import type { TakeAct } from './hears.ts';
import { FEEDS_PORT, FROMS } from './feeds.ts';

const ask = (name: string) => (...a: unknown[]) => ipcRenderer.invoke(`ix:${name}`, ...a), tell = (name: string) => (...a: unknown[]) => ipcRenderer.send(`ix:${name}`, ...a);
const on = (name: string) => (f: (x: never) => void) => { ipcRenderer.removeAllListeners(`ix:${name}`); ipcRenderer.on(`ix:${name}`, (_e, x) => f(x as never)); };
const bridge = {
  card: ask('card'), devices: ask('devices'), midi: ask('midi'), sound: ask('sound'), onHush: on('hush'), patches: tell('patches'), onPatches: on('patches-wrong'), filmSound: ask('film-sound'), filmSoundPart: ask('film-sound-part'),
  boot: ask('boot'), recover: ask('recover'), discard: ask('discard'), start: ask('start'), open: ask('open'), save: ask('save'), drop: ask('drop'), back: ask('back'), forget: ask('forget'),
  keep: tell('keep'), view: tell('view'), lessons: tell('lessons'), table: tell('table'), menu: tell('menu'), heard: tell('heard'), shown: tell('shown'), drafts: tell('drafts'), loadAgain: tell('load-again'), leave: tell('leave'), room: tell('room'), frame: tell('frame'), output: tell('output'),
  onCommand: on('command'), onTrouble: on('trouble'), onOutputs: on('outputs'), onFingers: on('fingers'), onKey: on('key'), onTalk: on('talk'), talk: tell('talk'), onDevicesNow: on('devices-now'), device: tell('device'), onHears: on('hears'), hears: tell('hears'), take: (session: number, a: TakeAct) => ipcRenderer.invoke('ix:take', session, a.do === 'bring' ? { do: 'bring', from: null } : a), takeBring: (session: number, from: File) => ipcRenderer.invoke('ix:take', session, { do: 'bring', from: webUtils.getPathForFile(from) }),
  asset: ask('asset'), bring: ask('bring'), senders: ask('senders'), lamps: ask('lamps'), bringLamp: (from: File | null) => ipcRenderer.invoke('ix:lamp-bring', from && webUtils.getPathForFile(from)), serial: ask('serial'),
  // The page has only what was dropped on it, and never hears where that was: a file that it made itself has no path.
  dropIn: (session: number, file: File) => ipcRenderer.invoke('ix:drop-in', session, webUtils.getPathForFile(file)), stopBring: tell('stop-bring'), bringGiven: ask('given-bring'), onBring: on('bringing'), onAssets: on('assets'), endTable: ask('end-table'), widgets: ask('widgets'), calibrate: ask('calibrate'), mappingOut: ask('mapping-out'), mappingIn: ask('mapping-in'),
  content: {
    list: ask('content-list'), makeFolder: ask('content-folder'), move: ask('content-move'), named: ask('content-named'), remove: ask('content-remove'), font: ask('content-font'), onFontTry: on('font-try'), fontTried: tell('font-tried'), reveal: tell('content-reveal'), weigh: ask('content-weigh'), light: ask('content-light'), kept: ask('content-kept'), keep: tell('content-keep'),
    bring: (session: number, folder: string, from: File[] | null) => ipcRenderer.invoke('ix:content-bring', session, folder, from && from.map(f => webUtils.getPathForFile(f))),
    sketches: ask('reference-list'), removeSketches: ask('reference-remove'), sketch: ask('reference-picture'), bringSketches: (session: number, from: File[] | null) => ipcRenderer.invoke('ix:reference-bring', session, from && from.map(f => webUtils.getPathForFile(f))),
    replace: (session: number, file: string, from: File | null) => ipcRenderer.invoke('ix:content-replace', session, file, from && webUtils.getPathForFile(from)),
  },
  library: { look: ask('library-look'), onViews: on('library'), keep: ask('library-keep'), remove: ask('library-remove'), back: ask('library-back'), old: ask('library-old'), chooseTeam: ask('library-team'), forgetTeam: tell('library-forget'), folder: tell('library-folder'), trying: tell('library-trying'), tried: tell('library-tried') },
  onStudio: on('studio-page'), studio: tell('studio'), studioDead: tell('studio-dead'), onSheet: on('studio-sheet'), studioDrew: tell('studio-drew'), onTable: on('table-page'), show: ask('show'), onShow: on('show'), onStage: on('stage'), stageSaid: tell('stage-said'), unpark: ask('unpark'), tableReady: tell('table-ready'), tableDead: tell('table-dead'),
  chat: ask('chat'), /* What was copied out of another program has no path: then its pixels go, and nothing else has them. */ giveChat: async (from: File[] | null, talk: string) => ipcRenderer.invoke('ix:chat-give', from && await Promise.all(from.map(async f => webUtils.getPathForFile(f) || (/^image\/(png|jpeg|webp)$/.test(f.type) && f.size <= 100e6 ? new Uint8Array(await f.arrayBuffer()) : ''))), talk), chatPicture: ask('chat-picture'), onChat: on('chat'),
  assistant: ask('assistant'), tellAssistant: tell('assistant-said'), onAssistant: on('assistant'), onAssistantAsk: on('assistant-ask'),
} as Bridge;
contextBridge.exposeInMainWorld('ix', bridge);
// MIDI without its system messages, which can change what a device is: main cannot tell the two questions apart (main/devices.ts), so they are refused here,
// before any script of the page, and what is asked for is fixed. Frames inside the page have no door at all.
contextBridge.executeInMainWorld({ func: () => {
  const ask = Navigator.prototype.requestMIDIAccess;
  if (ask) Object.defineProperty(Navigator.prototype, 'requestMIDIAccess', { configurable: false, writable: false, value(this: Navigator, o?: MIDIOptions) { return o?.sysex ? Promise.reject(new DOMException('System messages of MIDI are refused.', 'NotAllowedError')) : ask.call(this, { sysex: false }); } });
} });
// Only from this window itself: the page of the table stands in a frame in it, and may not pose as the visit.
window.addEventListener('message', e => { if (e.source === window && e.data?.is === TABLE_PORT && e.ports[0]) ipcRenderer.postMessage('ix:table-port', e.data.side === 1 ? 1 : 0, [e.ports[0]]); });
window.addEventListener('message', e => { if (e.source === window && e.data?.is === STUDIO_PORT && STUDIOS.includes(e.data.who) && e.ports[0]) ipcRenderer.postMessage('ix:studio-port', e.data.who, [e.ports[0]]); });
window.addEventListener('message', e => { if (e.source === window && e.data?.is === FEEDS_PORT && FROMS.includes(e.data.from) && e.ports[0]) ipcRenderer.postMessage('ix:feeds-port', e.data.from, [e.ports[0]]); });
