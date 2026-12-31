// The door to the OSC code that ArtLux Show has too. JavaScript, so that the stricter type check of this app does not reach into it.
export { decodePacket, encodeTyped, ingest, isTrackingAddress, newBlobStore } from '@artlux/tracking';
// The takes of ArtLux Show: the same file, both ways (takes.ts, take-play.ts).
export { buildDensity, frameAt, parse as parseTake } from '@artlux/tracking';
