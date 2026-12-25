import type { Task } from '../kit/types.ts';
import { A } from './a.ts';
import { B } from './b.ts';
import { C } from './c.ts';
import { D } from './d.ts';
export const TASKS: Task[] = [...A, ...B, ...C, ...D];
