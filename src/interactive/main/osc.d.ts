export interface OscMessage { address: string; args: (number | string)[] }
export type OscTypedArg = { t: 'i'; v: number } | { t: 'f'; v: number } | { t: 'T' } | { t: 'F' } | { t: 's'; v: string };
/** Adds the messages of one packet to `out`; what cannot be read adds nothing. */
export function decodePacket(b: Buffer, out: OscMessage[]): void;
export function encodeTyped(address: string, args: OscTypedArg[]): Buffer;
