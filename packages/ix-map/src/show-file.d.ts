export interface Region { id: string; projW: number; projH: number; geo: { w: number; h: number; xyz: Float32Array; kind?: 'uv' | 'world' }; alpha?: { w: number; h: number; data: Uint8Array } }
export function parseMpcdi(file: Buffer): Region[];
export function zipRead(bytes: Buffer): Map<string, Buffer>;
