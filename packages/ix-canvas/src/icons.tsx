// One small mark for each family of nodes, in one colour (node-design.md §3).
import type { Family } from './model.ts';

const D: Record<Family, string> = {
  content: 'M2 2h8v8H2zM5 4l3 2-3 2z', block: 'M1.5 3.5h9v7h-9zM3.5 1.5h5', logic: 'M1 6h5M8.5 3L11.5 6 8.5 9 5.5 6z', room: 'M1 2h10v7H1zM4 11h4',
  value: 'M1 6c2-6 3-6 5 0s3 6 5 0', puck: 'M1.5 6a4.5 4.5 0 1 0 9 0a4.5 4.5 0 1 0-9 0M4.5 6a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0', edge: 'M1 6h7M5.5 3l3 3-3 3M11 2v8', note: 'M2 3h8M2 6h8M2 9h5',
  // How long a film is: the film, and its measure under it.
  length: 'M2 1.5h8v5H2zM5 2.8l2.2 1.2L5 5.2zM1.5 9.5h9M1.5 8v3M10.5 8v3',
};
export const FamilyMark = ({ of }: { of: Family }) => <svg className="fam" viewBox="0 0 12 12" aria-hidden><path d={D[of]} /></svg>;
const R = { library: 'M3 2.5h3v13H3zM7.5 2.5h3v13h-3zM12 3.4l2.7-.7 1.6 12-2.7.6z', canvas: 'M3 3h5v4H3zM10 11h5v4h-5zM8 5h3v8', tree: 'M3 3h5M5 3v11h4M5 8.5h4M11 8.5h4M11 14h4', puck: 'M3.9 9.6A5.6 5.6 0 1 1 14.1 9.6M9 1.4V3.4M7.5 12.2V7.4a1.5 1.5 0 0 1 3 0V10.6l2.6.7a1.6 1.6 0 0 1 1.2 1.8L13.7 16.6H8.2L5.4 13.2a1.1 1.1 0 0 1 1.6-1.5z', table: 'M2 4h14v8H2zM4 12v3M14 12v3M7.5 8a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0', logic: 'M4.5 9l8-5M4.5 9l8 5M2.5 9a2 2 0 1 0 4 0a2 2 0 1 0-4 0M11.5 4a2 2 0 1 0 4 0a2 2 0 1 0-4 0M11.5 14a2 2 0 1 0 4 0a2 2 0 1 0-4 0', show: 'M2.5 3.5h9M2.5 7.5h9M2.5 11.5h5M11 9.5v6l5-3z', channels: 'M2 5h14M2 9h14M2 13h14M6 3.5v3M12 7.5v3M8 11.5v3', outputs: 'M2 3.5h14v8H2zM6 14.5h6', mapping: 'M2 4l6-1.500V14L2 12.500zM10 5l6-2v12l-6-2.500z', content: 'M2 3h6v5H2zM10 3h6v5h-6zM2 10h6v5H2zM10 10h6v5h-6z', timeline: 'M2 4h8v3H2zM6 8.5h9v3H6zM3 13h7v3H3zM12.5 2v14', learn: 'M9 5C7 3.5 4.5 3.3 2 3.8v10c2.5-.5 5-.3 7 1.2 2-1.5 4.5-1.7 7-1.2v-10C13.5 3.3 11 3.5 9 5zM9 5v10' };
export const RailMark = ({ of }: { of: keyof typeof R }) => <svg viewBox="0 0 18 18" aria-hidden><path d={R[of]} /></svg>;
