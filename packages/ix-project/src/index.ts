export { openProject, saveProject, UPGRADES } from './files.ts';
export type { FileKind, Opened, Upgrades } from './files.ts';
export { applyEdits } from './apply.ts';
export { checkProject } from './check.ts';
export { pinsOfNode } from './pins.ts';
export { createHistory, did, undo, redo, HISTORY_LIMIT } from './history.ts';
export type { History } from './history.ts';
// How to walk a project: the canvas and the MCP server ask the same questions, and must get the same answers.
export { fileTitle, graphAt, graphs, machines, nodeName, playedNodes, splitUse, words } from './core.ts';
export type { GraphRef } from './core.ts';
export { clipFiles, copyNodes, pasteNodes, extractBlock } from './clip.ts';
export type { Clip } from './clip.ts';
