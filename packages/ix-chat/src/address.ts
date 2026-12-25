// An address that a person writes. The words of the piece and the key go there, so what is not clear is refused.

/** Of this PC or of the network around it: only there may the way be open to read. */
export function isNear(host: string): boolean {
  const h = host.toLowerCase().replace(/^\[|\]$/g, '').replace(/^::ffff:(?=\d+\.)/, ''), v4 = /^(\d+)\.(\d+)\.\d+\.\d+$/.exec(h);
  if (v4) { const a = Number(v4[1]), b = Number(v4[2]); return a === 127 || a === 10 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b < 32) || (a === 169 && b === 254) || (a === 100 && b >= 64 && b < 128); }
  if (h.includes(':')) return h === '::1' || /^f[cd]/.test(h) || /^fe[89ab]/.test(h);
  return !h.includes('.') || /\.(local|lan|home|internal|localhost)$/.test(h);
}
/** `http://127.0.0.1:4000/v1` out of `127.0.0.1:4000`, or out of what the page of a program shows. */
export function addressOf(text: string): { ok: true; url: string } | { ok: false; reason: string } {
  const s = text.trim(), no = (reason: string) => ({ ok: false as const, reason });
  if (!s) return no('Write the address of the model, such as 127.0.0.1:4000.');
  let u: URL;
  try { u = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(s) ? s : `http://${s}`); } catch { return no('This is not an address. It looks like 127.0.0.1:4000 or https://example.org/v1.'); }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return no('An address begins with http:// or https://.');
  if (u.username || u.password) return no('Leave the name and the password out of the address. The key has a field of its own.');
  if (u.protocol === 'http:' && !isNear(u.hostname)) return no('This address is on the internet, and http:// can be read on the way. Use https://.');
  const path = u.pathname.replace(/\/+$/, '').replace(/\/(chat\/completions|models|messages)$/, '');
  return { ok: true, url: `${u.origin}${path === '' ? '/v1' : path}` };
}
