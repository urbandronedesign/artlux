// THE ONE PLACE EVERY ANSWER PASSES ON ITS WAY OUT, whichever plugin contributed the tool. What an assistant is told goes to the
// machine where its model runs, so an address of the show network or a folder with the person's name in it never does
// (plans/app-mcp.md §5, rule 6). Tools should not write them in the first place: this is the net, not the plan.
const LIMIT = 12_000;
const last = (p: string): string => p.split(/[\\/]+/).filter(Boolean).pop() ?? '';
export function scrub(text: string): string {
  const t = text
    .replace(/\b(?:file:\/+)?[A-Za-z]:[\\/][^"'<>|\r\n,;]*/g, last)
    .replace(/\\\\[^\s\\]+\\[^"'<>|\r\n,;]*/g, last)
    .replace(/(?<![\w.])\/(?:Users|home|Volumes|mnt)\/[^"'<>|\r\n,;]*/g, last)
    .replace(/(?<![\d.])\d{1,3}(?:\.\d{1,3}){3}(?![\d.])/g, '[address]');
  return t.length > LIMIT ? `${t.slice(0, t.lastIndexOf('\n', LIMIT) > 0 ? t.lastIndexOf('\n', LIMIT) : LIMIT)}\n[CUT HERE: there is more. Ask for one thing by its name.]` : t;
}
