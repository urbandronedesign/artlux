// A text for another program. Some windows give no clipboard to a page: then as the browsers did it before.
export async function toClipboard(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* below */ }
  const put = (e: ClipboardEvent) => { e.preventDefault(); e.stopImmediatePropagation(); e.clipboardData?.setData('text/plain', text); };
  addEventListener('copy', put, true); try { return document.execCommand('copy'); } catch { return false; } finally { removeEventListener('copy', put, true); }
}
/** What the button gives. */
export const ASK = 'For a chat with an assistant: how a scene is written, these nodes, and what is wrong with them. Write your wish below it, and paste the answer on the canvas. Shift: a short text, for a small model.';
