// THE SHIPPED PROJECTORS, one file per maker, read from the makers' own documents (each entry names its source). A
// project embeds the models it uses, so a correction here never moves a saved rig.
import type { ProjectorModelSpec } from './types.ts';
import { toSpecs, type LibraryFile } from './library.ts';
import panasonic from '../library/panasonic.json' with { type: 'json' };
import epson from '../library/epson.json' with { type: 'json' };
import optoma from '../library/optoma.json' with { type: 'json' };
import benq from '../library/benq.json' with { type: 'json' };
import vivitek from '../library/vivitek.json' with { type: 'json' };

export const LIBRARY_FILES = [panasonic, epson, optoma, benq, vivitek] as unknown as LibraryFile[];
export const SHIPPED_PROJECTORS: readonly ProjectorModelSpec[] = LIBRARY_FILES.flatMap(toSpecs);
/** What "Add a projector" places. */
export const FIRST_PROJECTOR = 'panasonic-pt-rz14k';
