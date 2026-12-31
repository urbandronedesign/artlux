export interface OscMessage { address: string; args: (number | string)[] }
export type OscTypedArg = { t: 'i'; v: number } | { t: 'f'; v: number } | { t: 'T' } | { t: 'F' } | { t: 's'; v: string };
/** Adds the messages of one packet to `out`; what cannot be read adds nothing. `limits`: for a sender that is not trusted. */
export function decodePacket(b: Buffer, out: OscMessage[], limits?: { depth: number; messages: number }): void;
export function encodeTyped(address: string, args: OscTypedArg[]): Buffer;
/** What the tracking program has said, by surface. Only the parts that are read here. */
export type BlobStore = Map<string, { surface: string; scaleX: number; scaleY: number; blobs: Map<number, { slot: number; id: number; tx: number; ty: number; u: number; v: number; updatedAt: number }> }>;
export function newBlobStore(): BlobStore;
export function isTrackingAddress(address: string): boolean;
export function ingest(surfaces: BlobStore, address: string, value: number, now: number, limits?: { surfaces: number; slots: number }): boolean;
