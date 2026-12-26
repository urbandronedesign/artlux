// Reading OSC 1.0, without a dependency: the wire format is trivial. Pure: bytes in, messages out; the socket
// belongs to the app.

/** One message. ArtLux Show adds who sent it (shared/protocol.ts OscMessage). */
export interface OscMessage { address: string; args: (number | string)[] }

// Read a 4-byte-aligned, null-terminated OSC string starting at `pos`. Returns [string, next].
function readString(buf: Buffer, pos: number): [string, number] {
  let end = pos;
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
    let pos = afterTags;
    for (let i = 1; i < tags.length; i++) {
      switch (tags[i]) {
        case 'i': args.push(buf.readInt32BE(pos)); pos += 4; break;
        case 'f': args.push(buf.readFloatBE(pos)); pos += 4; break;
        case 'd': args.push(buf.readDoubleBE(pos)); pos += 8; break;
        case 's':
        case 'S': { const [s, n] = readString(buf, pos); args.push(s); pos = n; break; }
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

// Decode a UDP packet into 1+ messages. Handles an OSC bundle (#bundle\0 + timetag + sized
// elements, possibly nested) by flattening it to the messages it contains.
export function decodePacket(buf: Buffer, out: OscMessage[]): void {
  if (buf.length >= 8 && buf.toString('ascii', 0, 8) === '#bundle\0') {
    let pos = 16; // skip "#bundle\0" (8) + timetag (8)
    while (pos + 4 <= buf.length) {
      const size = buf.readInt32BE(pos);
      pos += 4;
      if (size <= 0 || pos + size > buf.length) break;
      decodePacket(buf.subarray(pos, pos + size), out);
      pos += size;
    }
    return;
  }
  const msg = decodeMessage(buf);
  if (msg) out.push(msg);
}
