// The projector library, by the words on a case or a quote: "rz14", "epson 20000", "vivitek du7299". Pure.
import type { ProjectorModelSpec } from '../../../shared/protocol';

const flat = (s: string): string => s.toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '');
/** Every word must be in the maker, the model or a lens; spaces and dashes do not matter. Typed models first, then by maker and light. */
export function searchProjectors(list: readonly ProjectorModelSpec[], words: string, minLumens = 0): ProjectorModelSpec[] {
  const want = words.split(/\s+/).map(flat).filter(Boolean);
  return list.filter((m) => {
    if (minLumens > 0 && (m.lumens ?? 0) < minLumens) return false;
    const all = flat(`${m.maker} ${m.name} ${m.lumens ?? ''} ${m.lenses.map((l) => l.name).join(' ')}`);
    return want.every((w) => all.includes(w)) || (want.length > 1 && all.includes(want.join('')));
  }).sort((a, b) => Number(!!b.custom) - Number(!!a.custom) || a.maker.localeCompare(b.maker) || (a.lumens ?? 0) - (b.lumens ?? 0) || a.name.localeCompare(b.name));
}
