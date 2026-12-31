// The code of the nodes of the category *Tracking*, for the registry. *People* stands in people.ts, as before. A node asks where.ts for its area.
import type { NodeDef } from '@artlux/ix-contracts';
// Each step writes only at its own mark, and takes the mark away. The imports:
// T1
//
//
//
import { PERSON_CODE } from './person.ts';
//
//
//
// T3
//
//
//
// T4

export { areaFor } from './where.ts';
export const TRACKING_CODE: Record<string, Pick<NodeDef<any>, 'create' | 'update' | 'live'>> = {
  // T1
  //
  //
  //
  ...PERSON_CODE,
  //
  //
  //
  // T3
  //
  //
  //
  // T4
};
