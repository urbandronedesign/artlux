// THE SHIPPED PROJECTORS, one file per maker, read from the makers' own documents (each entry names its source). A
// project embeds the models it uses, so a correction here never moves a saved rig.
import type { ProjectorModelSpec } from './protocol';
import { toSpecs, type LibraryFile } from './projectorLibrary';
import panasonic from './projector-library/panasonic.json';
import epson from './projector-library/epson.json';
import optoma from './projector-library/optoma.json';
import benq from './projector-library/benq.json';
import vivitek from './projector-library/vivitek.json';

export const LIBRARY_FILES = [panasonic, epson, optoma, benq, vivitek] as unknown as LibraryFile[];
export const SHIPPED_PROJECTORS: readonly ProjectorModelSpec[] = LIBRARY_FILES.flatMap(toSpecs);
/** What "Add a projector" places. */
export const FIRST_PROJECTOR = 'panasonic-pt-rz14k';
