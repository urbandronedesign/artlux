// What the page and the process that reads HAP films (hap.worker.ts of the app) say to each other. `film`: one player, by a number of the page.
export type HapAsk = { /** The address of the file, as the page knows it. */ open: string; film: string; /** This card cannot read the blocks of HAP: plain colours. */ plain: boolean } | { film: string; i: number } | { close: string };
export type HapSay = { film: string; why: string } | { film: string; w: number; h: number; count: number; fps: number } | { film: string; i: number; format: 'dxt1' | 'dxt5' | 'ycocg' | 'rgba'; data: Uint8Array };
