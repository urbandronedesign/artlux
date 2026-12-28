import type { LightProfile } from '@artlux/ix-contracts';
/** Of ArtLux Show, with the entries of the zip in the place of its path (show-gdtf.cjs). */
export function importGdtf(entries: Map<string, Buffer>): Promise<{ profile: LightProfile & { aliases?: string[] }; notes: string[] }>;
