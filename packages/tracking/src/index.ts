// Tracking of people and hands, for ArtLux Show and ArtLux Interactive: from the bytes of the tracking server to people with
// a lasting id. Pure code, no clock, no window, no memory of its own: whoever calls keeps the state and hands it in.
//   bytes → decodePacket → ingest → snapshot → clusterAndTrack (people) → ingestMotion / tickMotion (what is drawn)
export * from './osc.ts';
export * from './blobs.ts';
export * from './people.ts';
export * from './motion.ts';
export * from './take.ts';
