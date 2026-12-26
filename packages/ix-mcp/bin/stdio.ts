// One client over stdin and stdout, each message on a line of its own.
import { MAX_MESSAGE, serve } from '../src/index.ts';
import type { Tools } from '../src/index.ts';

export function overStdio(tools: Tools, ended: () => void = () => {}): void {
  let hear: (text: string) => void = () => {};
  const server = serve(tools, { send: text => { process.stdout.write(`${text}\n`); }, onMessage: f => { hear = f; } });
  // Pieces, joined only at a line end: a message of 2 MB comes in many.
  let parts: string[] = [], size = 0;
  process.stdin.setEncoding('utf8').on('data', (chunk: string) => {
    const lines = chunk.split('\n');
    for (const [i, l] of lines.entries()) {
      // Too long: what is over is not kept, and the answer says so.
      if (size <= MAX_MESSAGE) parts.push(l);
      size += l.length;
      if (i < lines.length - 1) { const text = parts.join(''); parts = []; size = 0; if (text.trim()) hear(text); }
    }
  // What was asked before the end is still answered, if it takes no longer than about one second: a script may write its requests and close. What takes longer is cancelled.
  }).on('end', () => { process.exitCode = 0; ended(); setTimeout(() => server.stop(), 1000).unref(); });
  process.stdout.on('error', () => process.exit(0));
}
