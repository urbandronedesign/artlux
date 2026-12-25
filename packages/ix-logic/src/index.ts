// The logic: Automata, channels, visits. One pure step function (build.md §4).
import type { Cond, Project, RunId, Visit } from '@artlux/ix-contracts';
import { truth } from './channels.ts';
import { indexOf } from './model.ts';

export { startVisit, step } from './step.ts';
/** Is this condition true at this moment, for an Automata of this run? The very test an arrow makes, for whoever explains why it waits. */
export const isTrue = (project: Project, visit: Visit, cond: Cond, run: RunId): boolean => truth({ ix: indexOf(project), v: visit }, cond, run);
