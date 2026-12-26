// The patches of sound, camera and microphone. A help that opens must not make a noise, light the lamp of a camera or listen: each of them waits for a tap.
import type { HelpPatch } from '@artlux/ix-contracts';
import { coldToWarm, colours, DARK, image, is, node, of, patch, screen, strip, WARM } from './make.ts';

/** One tap is on, the next one off. */
const onOff = () => node('counter', { Mode: 'Wrap' }, is({ Max: 1 }));
export const AV_HELP: HelpPatch[] = [
  patch({ use: of('audio-player'), title: 'AudioPlayer: a sound at each touch', show: 'table', tryThis: 'Tap the table with one finger. A bell sounds, and the strip shines as loud as the bell is. Then set Speed to 0.5.',
    notes: ['Play is wired, so the sound waits for it. Without that wire it plays by itself when the block begins.', 'Again says what a second tap does: from the beginning, or a second bell over the first.', 'Level is how loud it is now. Use it for lights and shapes.'],
    columns: [{ touches: node('touches') }, { bell: node('audio-player', { File: 'assets/bell.wav', Again: 'Over it' }, { name: 'Bell' }) }, { mix: colours([DARK, WARM]) }, { lamps: strip() }],
    wires: 'touches.Tapped > bell.Play; bell.Level > mix.Value; mix.Colour > lamps.Colour' }),
  patch({ use: of('video-in'), title: 'VideoIn: the camera of this PC', show: 'table', tryThis: 'Tap the table with one finger: the camera opens. Tap again: it is closed, and its light goes off.',
    notes: ['While the camera is closed you see a still picture. Nothing is recorded, and nothing is sent.', 'Camera is empty: that is the first one of this PC. Click VideoIn to choose another one by its name.'],
    columns: [{ touches: node('touches') }, { count: onOff() }, { hills: image('hills.jpg'), camera: node('video-in') }, { choose: node('choose', { Kind: 'Picture' }) }, { wall: screen() }],
    wires: 'touches.Tapped > count.Up; count.At Max > camera.Enabled; camera.Running > choose.Which; hills.Picture > choose.Input 1; camera.Picture > choose.Input 2; choose.Output > wall.Picture' }),
  patch({ use: of('audio-in'), title: 'AudioIn: how loud it is in the room', show: 'table', tryThis: 'Tap the table with one finger: the microphone listens. Clap your hands, then hum. Tap again: it is closed.',
    notes: ['Nobody hears it, and nothing is recorded or sent. It only gives numbers.', 'Loud is all of it. Low is the bass, high is what hisses.', 'The strips stay cold? Set Gain higher.'],
    columns: [{ touches: node('touches') }, { count: onOff() }, { ear: node('audio-in') }, { all: coldToWarm() }, { loud: strip('Loud'), low: strip('Low'), high: strip('High') }],
    wires: 'touches.Tapped > count.Up; count.At Max > ear.Enabled; ear.Level > all.Value; all.Colour > loud.Colour; ear.Bass > low.Colour; ear.Treble > high.Colour' }),
];
