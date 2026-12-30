// For a fault that comes again each second, for hours, with nobody there: the log says it at once, then at most one line a minute with how often, and its first cause stays findable.
export function createLogPace(every = 60_000, write: (line: string) => void = l => console.error(l)) {
  /** Of each line: when it was written last, and how often it was held back since. */
  const seen = new Map<string, { at: number; held: number }>();
  return (line: string): void => {
    const now = Date.now(), had = seen.get(line);
    if (had && now - had.at < every) { had.held++; return; }
    write(had?.held ? `${line} (${had.held} more like this since the last line)` : line);
    seen.set(line, { at: now, held: 0 });
  };
}
