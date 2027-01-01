
import type { OutputProtocol } from '../types';

// A lightweight event bus to decouple the Render Loop from React Components.
export interface DmxDestination {
    /** Network address, or — for 'enttec' — the USB serial port path. */
    ip: string;
    protocol: OutputProtocol;
    broadcast: boolean;
    sparse: boolean;
    priority?: number;
    universes: Record<number, number[]>;
}

type DmxData = {
    pixels: Uint8Array; // Raw RGBW linear buffer (canonical, for the monitor/3D)
    destinations: Record<string, DmxDestination>; // per-target routing for output
};

type Listener = (data: DmxData) => void;

const listeners = new Set<Listener>();

export const dmxSignal = {
    publish: (pixels: Uint8Array, destinations: Record<string, DmxDestination>) => {
        const payload = { pixels, destinations };
        listeners.forEach(cb => cb(payload));
    },
    subscribe: (cb: Listener) => {
        listeners.add(cb);
        return () => { listeners.delete(cb); };
    },
    /** Is anybody reading? The frame engine stands its LED sampler down when not (engine/ledGate). A reader that takes
     *  the output another way than subscribe() would starve: there is none, and there must not be one. */
    watched: (): boolean => listeners.size > 0,
};
