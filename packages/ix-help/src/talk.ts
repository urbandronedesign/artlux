// The patch of the node that hears the keyboard, and then:
// The patches of the four nodes that speak with devices. No device is needed: in the help, what is sent to a device comes back from it (`echo` in ix-play), so the sender plays the board.
import type { HelpPatch, RoomDevice } from '@artlux/ix-contracts';
import { coldToWarm, colours, DARK, node, of, patch, strip, WARM } from './make.ts';
import { wave, with_ } from './draw.ts';

const board: RoomDevice = { kind: 'websocket', name: 'Board', way: 'in', port: 8090 }, desk: RoomDevice = { kind: 'osc', name: 'Desk', host: '127.0.0.1', port: 9000, listen: 9000 };
const lit = () => colours([DARK, WARM]);

export const TALK_HELP: HelpPatch[] = [
  patch({ use: of('key-in'), title: 'KeyIn: a button of a button box', show: 'outputs', tryThis: 'Switch on Try keys, above, and press Space: the strip flashes. Then click KeyIn, then Choose, and press another key.',
    notes: ['A button box that works as a keyboard is heard like one. For a barcode reader, set Source to Reader.', 'A reader types its letters, so a KeyIn with Source on Keyboard hears them too.', 'Keys count on the table, the outputs and in a show, in the editor only with Try keys. A gamepad and MIDI count there too.'],
    columns: [{ key: node('key-in', { Key: 'Space' }) }, { flash: node('animator', { Seconds: 0.8, Mode: 'Go and come back' }) }, { mix: lit() }, { lamps: strip() }],
    wires: 'key.Pressed > flash.Play; flash.Value > mix.Value; mix.Colour > lamps.Colour' }),
  patch({ use: of('websocket-receiver'), title: 'WebSocketReceiver: a sensor and a light', show: 'outputs', devices: { board }, tryThis: 'The strip follows the sensor. Then click WebSocketReceiver and write another Name, such as light: it hears nothing now, and the strip stands still.',
    notes: ['Here a wave plays the board: it sends {"distance": 50}, and what is sent comes back. So you need no board to try it.', 'The receiver listens to one name. A second sensor on the same board is a second receiver, with another Name.', 'With a real board, take the wave and the sender away. Its small program is in the guide, on the page Devices.'],
    columns: [{ sensor: wave(0.15, 'Made-up sensor') }, { range: node('map-range', undefined, { in: { 'Out Max': { value: 100 } } }) }, { board: node('websocket-sender', { Device: 'board', Name: 'distance' }, { name: 'Made-up board' }) }, { near: node('websocket-receiver', { Device: 'board', Name: 'distance' }) }, { back: node('map-range', undefined, { in: { 'In Max': { value: 100 } } }) }, { mix: coldToWarm() }, { lamps: strip() }],
    wires: 'sensor.Wave > range.Input; range.Output > board.Value; near.Value > back.Input; back.Output > mix.Value; mix.Colour > lamps.Colour' }),
  patch({ use: of('websocket-sender'), title: 'WebSocketSender: switch a lamp far away', show: 'outputs', devices: { board }, tryThis: 'Each time the wave goes above 0.5, the sender says {"led": true}. Then set Limit to 0.8: the lamp is on for a shorter time.',
    notes: ['It sends only when the value is a new one: true, then false.', 'Here the message comes back, and the strip plays the lamp of the board.', 'With Kind on Switch, the receiver gives on and off.'],
    columns: [{ slow: wave(0.25) }, { high: node('threshold') }, { say: node('websocket-sender', { Device: 'board', Name: 'led' }) }, { hear: node('websocket-receiver', { Device: 'board', Name: 'led', Kind: 'Switch' }, { name: 'Made-up lamp' }) }, { mix: lit() }, { lamp: strip('Lamp') }],
    wires: 'slow.Wave > high.Value; high.Above > say.Value; hear.Value > mix.Value; mix.Colour > lamp.Colour' }),
  patch({ use: of('osc-receiver'), title: 'OSCReceiver: a fader from elsewhere', show: 'outputs', devices: { desk }, tryThis: 'The strip follows the fader. Then click the sender and change its Address to /fader/2: the receiver still listens to /fader/1, so the strip stands still.',
    notes: ['OSC is how many programs for sound, light and video speak with each other. Each value has an address, as /fader/1.', 'Here a wave plays the fader, and what is sent comes back. No other program is needed.', 'The two addresses must be the same, letter by letter.'],
    columns: [{ hand: wave(0.12, 'Made-up fader') }, { send: node('osc-sender', { Device: 'desk', Address: '/fader/1' }) }, { fader: node('osc-receiver', { Device: 'desk', Address: '/fader/1' }) }, { mix: coldToWarm() }, { lamps: strip() }],
    wires: 'hand.Wave > send.Value; fader.Value > mix.Value; mix.Colour > lamps.Colour' }),
  patch({ use: of('osc-sender'), title: 'OSCSender: start a cue somewhere else', show: 'table', devices: { desk }, tryThis: 'Tap the table with one finger. Each tap sends the next number to /cue/start, and the strip flashes when it arrives.',
    notes: ['With a wire on Send, it sends only then: once for each tap.', 'Counter gives the number of the cue: 1, 2, 3.', 'Received fires for each message. So a program for sound or light can also start something here.'],
    columns: [{ touches: node('touches') }, { count: with_('counter', { Max: 99 }) }, { cue: node('osc-sender', { Device: 'desk', Address: '/cue/start' }) }, { came: node('osc-receiver', { Device: 'desk', Address: '/cue/start' }) }, { flash: node('animator', { Seconds: 0.8, Mode: 'Go and come back' }) }, { mix: lit() }, { lamps: strip() }],
    wires: 'touches.Tapped > count.Up; count.Value > cue.Value; touches.Tapped > cue.Send; came.Received > flash.Play; flash.Value > mix.Value; mix.Colour > lamps.Colour' }),
];
