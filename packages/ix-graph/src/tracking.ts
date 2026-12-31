// The code of the nodes of the category *Tracking*, for the registry. *People* stands in people.ts, as before. A node asks where.ts for its area.
import type { NodeDef } from '@artlux/ix-contracts';
// Each step writes only at its own mark, and takes the mark away. The imports:
import { HANDS_CODE } from './people.ts';
//
//
//
import { PERSON_CODE } from './person.ts';
//
//
//
import { TRIGGER_ZONE_CODE } from './trigger-zone.ts';
//
//
//
import { TRACKING_PICTURE_CODE } from './tracking-picture.ts';

export { areaFor } from './where.ts';
export const TRACKING_CODE: Record<string, Pick<NodeDef<any>, 'create' | 'update' | 'live'>> = {
  ...HANDS_CODE,
  //
  //
  //
  ...PERSON_CODE,
  //
  //
  //
  ...TRIGGER_ZONE_CODE,
  //
  //
  //
  ...TRACKING_PICTURE_CODE,
};
