// Reading and writing OSC 1.0, without a dependency: the wire format is trivial. Pure: bytes in, messages out; the socket
// belongs to the app.

/** One message. ArtLux Show adds who sent it (shared/protocol.ts OscMessage). */
export interface OscMessage { address: string; args: (number | string)[] }

// Read a 4-byte-aligned, null-terminated OSC string starting at `pos`. Returns [string, next].
function readString(buf: Buffer, pos: number): [string, number] {
  // A blob with a length below zero leads in front of the packet. Nothing there is a zero, so the search may begin at
  // the start: the same result, and not two thousand million steps (seconds) for a packet of twenty bytes.
  let end = pos < 0 ? 0 : pos;
  while (end < buf.length && buf[end] !== 0) end++;
  const str = buf.toString('utf8', pos, end);
  // Advance past the null and round up to the next 4-byte boundary.
  const next = pos + (Math.floor((end - pos) / 4) + 1) * 4;
  return [str, next];
}

// Decode one OSC message (address + typetags + args). Returns null on malformed input.
export function decodeMessage(buf: Buffer): OscMessage | null {
  try {
    const [address, afterAddr] = readString(buf, 0);
    if (!address.startsWith('/')) return null;
    if (afterAddr >= buf.length) return { address, args: [] }; // address-only (no typetags)
    const [tags, afterTags] = readString(buf, afterAddr);
    if (!tags.startsWith(',')) return { address, args: [] };
    const args: (number | string)[] = [];
    let pos = afterTags, text = 0; // A blob with a length below zero leads back: no text is read twice, or one packet would hold the app.
    for (let i = 1; i < tags.length; i++) {
      switch (tags[i]) {
        case 'i': args.push(buf.readInt32BE(pos)); pos += 4; break;
        case 'f': args.push(buf.readFloatBE(pos)); pos += 4; break;
        case 'd': args.push(buf.readDoubleBE(pos)); pos += 8; break;
        case 's':
        case 'S': { const [s, n] = readString(buf, pos); args.push(s); text += n - pos; pos = n; if (text > buf.length + 4) return null; break; }
        case 'b': { const len = buf.readInt32BE(pos); pos += 4 + Math.ceil(len / 4) * 4; break; } // blob: skip
        case 'T': args.push(1); break;
        case 'F': args.push(0); break;
        case 'I': args.push(Infinity); break;
        case 'N': args.push(0); break;
        default: break; // unknown tag — stop consuming args we can't size
      }
    }
    return { address, args };
  } catch {
    return null;
  }
}

/** For a reader that does not trust its sender: a bundle inside more than `depth` bundles is not read, and `out` never gets longer than `messages`. */
export interface DecodeLimits { depth: number; messages: number }

// Decode a UDP packet into 1+ messages. Handles an OSC bundle (#bundle\0 + timetag + sized
// elements, possibly nested) by flattening it to the messages it contains.
export function decodePacket(buf: Buffer, out: OscMessage[], limits?: DecodeLimits): void { decodeAt(buf, out, limits, 0); }

function decodeAt(buf: Buffer, out: OscMessage[], limits: DecodeLimits | undefined, bundles: number): void {
  if (limits && out.length >= limits.messages) return;
  if (buf.length >= 8 && buf.toString('ascii', 0, 8) === '#bundle\0') {
    if (limits && bundles >= limits.depth) return;
    let pos = 16; // skip "#bundle\0" (8) + timetag (8)
    while (pos + 4 <= buf.length) {
      const size = buf.readInt32BE(pos);
      pos += 4;
      if (size <= 0 || pos + size > buf.length) break;
      decodeAt(buf.subarray(pos, pos + size), out, limits, bundles + 1);
      pos += size;
    }
    return;
  }
  const msg = decodeMessage(buf);
  if (msg) out.push(msg);
}

// ---- Encode ------------------------------------------------------------------

/** One argument with its OSC type said, not guessed. The shape of ArtLux Show (shared/protocol.ts). */
export type OscTypedArg = { t: 'i'; v: number } | { t: 'f'; v: number } | { t: 'T' } | { t: 'F' } | { t: 's'; v: string };

export function padString(str: string): Buffer {
  const raw = Buffer.from(str, 'utf8');
  const len = Math.floor(raw.length / 4 + 1) * 4; // null-terminate + 4-byte align
  const b = Buffer.alloc(len);
  raw.copy(b);
  return b;
}

export function encodeMessage(address: string, args: (number | string)[]): Buffer {
  let tags = ',';
  const argBufs: Buffer[] = [];
  for (const a of args) {
    if (typeof a === 'string') { tags += 's'; argBufs.push(padString(a)); }
    else if (Number.isInteger(a)) { tags += 'i'; const b = Buffer.alloc(4); b.writeInt32BE(a | 0); argBufs.push(b); }
    else { tags += 'f'; const b = Buffer.alloc(4); b.writeFloatBE(a); argBufs.push(b); }
  }
  return Buffer.concat([padString(address), padString(tags), ...argBufs]);
}

// Typed encode for the timeline OSC tracks: the TRACK decides the tag, never the number's shape (see
// OscTypedArg for why guessing breaks a float track that lands on a whole value). 'T'/'F' carry no
// payload — the type tag is the value, which is what a receiver's `isBoolean()` reads.
export function encodeTyped(address: string, args: OscTypedArg[]): Buffer {
  let tags = ',';
  const argBufs: Buffer[] = [];
  for (const a of args) {
    switch (a.t) {
      case 'i': { tags += 'i'; const b = Buffer.alloc(4); b.writeInt32BE(Math.max(-2147483648, Math.min(2147483647, Math.round(a.v)))); argBufs.push(b); break; }
      case 'f': { tags += 'f'; const b = Buffer.alloc(4); b.writeFloatBE(a.v); argBufs.push(b); break; }
      case 'T': tags += 'T'; break;
      case 'F': tags += 'F'; break;
      case 's': tags += 's'; argBufs.push(padString(a.v)); break;
    }
  }
  return Buffer.concat([padString(address), padString(tags), ...argBufs]);
}
