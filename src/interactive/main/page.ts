// The pages have addresses of their own. From `file://` they could read any file of this PC, and any file could pose as a part of them.
//   app://interactive/  the window of the app. It runs no code of a project.
//   app://table/        the page of the table, in a frame: it runs the 3D scenes of the project, so it is another origin, and gets nothing but a port (renderer/glass.tsx).
//                       In the room it is a window of its own (table.ts), in a session where nothing else has an address.
//   app://nothing/      black: what stands there between two projects. From another address, so Chromium ends the process of the page before, with all that its scenes have kept in the memory.
//   app://studio/       the page of the nodes that draw (studio.ts): a hidden window, also in a session of its own.
//   app://output/       the page that draws the outputs where the native engine does not (browser-output.ts), also in a session of its own. It runs no code of a project.
//   app://output/file/<n>   a film or picture that the outputs show now, and no other file. Its path stays here.
//   app://project/<session>/assets/…  the pictures of the open project, for the pages of the pucks in the app itself.
//   app://show/<project>              a small picture of a project of the show that is open.
//   app://library/<kind>/<folder>     the moving picture of a building block (libraries.ts), and no other file of a library.
import { createReadStream } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, sep } from 'node:path';
import { Readable } from 'node:stream';
import { app, protocol, session } from 'electron';
import type { Session } from 'electron';
import { FILES } from '@artlux/ix-browser/wire';
import type { Side } from '../preload/stage.ts';
import { studioPolicy } from '@artlux/ix-scene/studio-link';
import { tablePolicy } from '@artlux/ix-scene/table-link';

export const PAGE = 'app://interactive/index.html', TABLE_PAGE = 'app://table/', STUDIO_PAGE = 'app://studio/', NOTHING = 'app://nothing/';
const HOST = 'app://interactive', TABLE = 'app://table', TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2', '.woff': 'font/woff', '.svg': 'image/svg+xml', '.png': 'image/png', '.wasm': 'application/wasm' };
const PICTURES: Record<string, string> = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.avif': 'image/avif', '.gif': 'image/gif', '.svg': 'image/svg+xml', '.mp4': 'video/mp4', '.m4v': 'video/mp4', '.mov': 'video/mp4', '.webm': 'video/webm', '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.m4a': 'audio/mp4', '.flac': 'audio/flac' };
const CSP = `default-src 'none'; script-src ${HOST}; style-src ${HOST} 'unsafe-inline'; font-src ${HOST} data:; img-src ${HOST} app://project app://library app://show data: blob:; media-src app://project; connect-src app://project; frame-src ${TABLE}; object-src 'none'; base-uri 'none'; form-action 'none'`;
/** It asks only for its own script and for the files of the outputs. */
const OUTPUT = 'app://output', OUTPUT_CSP = `default-src 'none'; script-src ${OUTPUT}; style-src 'unsafe-inline'; img-src ${OUTPUT}; media-src ${OUTPUT}; connect-src ${OUTPUT}; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`;
/** While the app itself is developed, its window comes from Vite. */
export const devUrl = () => (app.isPackaged ? undefined : process.env.ELECTRON_RENDERER_URL);

/** Before the app is ready: later Chromium takes no new scheme. */
export const announce = () => {
  // The app itself needs no name of the internet, and neither may a scene: what CSP does not know (WebRTC, looking up a name in advance) finds nobody. `main` itself speaks with Node, which this does not touch.
  app.commandLine.appendSwitch('host-resolver-rules', 'MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1');
  // Windows says that a covered window is not seen, and now and then it says so of one that is: then nothing is painted in it any more. Also the visit runs with the pictures of this window.
  app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion');
  // After a few losses of the graphics card Chromium gives a page no WebGL any more. Here the pages come back by themselves, and nobody could press *Reload*.
  app.disableDomainBlockingFor3DAPIs();
  protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, stream: true, corsEnabled: true, supportFetchAPI: true } }]);
};
/** A film is read in pieces, where the player asks for them. Only the app itself may look at the pixels. */
async function send(path: string, type: string, range: string | null, origin: string): Promise<Response> {
  const { size } = await stat(path), m = /^bytes=(\d+)-(\d*)$/.exec(range ?? ''), from = m ? Number(m[1]) : 0, to = Math.min(size - 1, m?.[2] ? Number(m[2]) : size - 1);
  const headers = { 'content-type': type, 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'", 'x-content-type-options': 'nosniff', 'access-control-allow-origin': origin, 'accept-ranges': 'bytes', 'cache-control': 'no-cache' };
  if (size > 0 && from > to) return new Response('', { status: 416, headers: { ...headers, 'content-range': `bytes */${size}` } });
  const body = size ? Readable.toWeb(createReadStream(path, { start: from, end: to })) as unknown as ReadableStream : null;
  return new Response(body, { status: m ? 206 : 200, headers: { ...headers, 'content-length': String(size ? to - from + 1 : 0), ...(m && { 'content-range': `bytes ${from}-${to}/${size}` }) } });
}
/** What the outputs show now, by the numbers of the addresses. */
const shown: Record<Side, ReadonlyMap<number, string>> = { 0: new Map(), 1: new Map() };
/** `side` 1: what goes to other programs. Its page has numbers of its own. */
export const showFiles = (all: ReadonlyMap<number, string>, side: Side = 0) => { shown[side] = all; };
/** `root`: with `renderer`, `table`, `studio` and `output` in it. `asset`: where a file of the open project is; it throws when there is none. */
export function serve(root: string, asset: (session: number, name: string) => Promise<string>, look: (key: string) => Promise<string>, picture: (project: string) => Promise<{ type: string; bytes: Uint8Array } | null> = async () => null): void {
  const dev = devUrl(), policy: Record<string, string> = { interactive: CSP, table: tablePolicy(TABLE, dev ? `${HOST} ${new URL(dev).origin}` : HOST), studio: studioPolicy('app://studio'), output: OUTPUT_CSP }, dirs: Record<string, string> = { interactive: join(root, 'renderer'), table: join(root, 'table'), studio: join(root, 'studio'), output: join(root, 'output') };
  const answer = async (q: Request, side: Side = 0): Promise<Response> => {
    const url = new URL(q.url), none = new Response('', { status: 404 }), give = (b: Uint8Array, type: string, csp: string) => new Response(new Uint8Array(b), { headers: { 'content-type': type, 'content-security-policy': csp, 'x-content-type-options': 'nosniff', 'x-dns-prefetch-control': 'off' } });
    let path: string;
    try { path = decodeURIComponent(url.pathname); } catch { return none; }
    if (url.host === 'project') {
      const [, n, name] = /^\/(\d+)\/(assets\/.+)$/.exec(path) ?? [], type = PICTURES[extname(path).toLowerCase()];
      return n && name && type ? asset(Number(n), name).then(p => send(p, type, q.headers.get('range'), dev ? new URL(dev).origin : HOST)).catch(() => none) : none;
    }
    if (url.host === 'output' && url.href.startsWith(FILES)) { const file = shown[side].get(Number(url.href.slice(FILES.length))); return file === undefined ? none : send(file, PICTURES[extname(file).toLowerCase()] ?? 'application/octet-stream', q.headers.get('range'), OUTPUT).catch(() => none); }
    if (url.host === 'show') return picture(path.slice(1)).then(p => (p ? give(p.bytes, p.type, "default-src 'none'") : new Response(null, { status: 204 })), () => none);
    if (url.host === 'library') return look(path.slice(1)).then(p => send(p, PICTURES[extname(p)]!, q.headers.get('range'), dev ? new URL(dev).origin : HOST)).catch(() => none);
    if (url.host === 'nothing') return give(Buffer.from('<!doctype html><html lang="en"><title>Table</title><style>html{background:#000}</style></html>'), TYPES['.html']!, "default-src 'none'; style-src 'unsafe-inline'");
    const dir = Object.hasOwn(dirs, url.host) ? dirs[url.host]! : null;
    if (!dir) return none;
    const file = join(dir, path === '/' ? 'index.html' : path), type = TYPES[extname(file)];
    if (!type || !file.startsWith(dir + sep)) return none;
    return readFile(file).then(b => give(b, type, policy[url.host]!), () => none);
  };
  protocol.handle('app', q => answer(q));
  for (const [host, s, side] of [['table', tableSession()], ['table', tableSession(1)], ['studio', studioSession()], ['studio', studioSession(1)], ['output', outputSession()], ['output', outputSession(1), 1]] as [string, Session, Side?][]) s.protocol.handle('app', q => (new URL(q.url).host === host || (host === 'table' && q.url === NOTHING) ? answer(q, side) : new Response('', { status: 404 })));
}
/**
 * Another session is another process: a scene that hangs in the picture inside of the app must not stop the table in the room, and Chromium would put two frames of one address together.
 * On the disk, so the shaders of yesterday are there at once.
 */
const alone = (name: string): Session => { const s = session.fromPartition(name); s.setPermissionRequestHandler((_w, _p, answer) => answer(false)); s.setPermissionCheckHandler(() => false); return s; };
/** `side`: while a show plays, the next project gets ready beside the one that plays, and neither finds what the other has kept. */
export const tableSession = (side: Side = 0): Session => alone(side ? 'persist:table-2' : 'persist:table'), studioSession = (side: Side = 0): Session => alone(side ? 'persist:studio-2' : 'persist:studio'), outputSession = (side: Side = 0): Session => alone(side ? 'persist:sent' : 'persist:output');
/** Once, for all sessions: what a scene could do beside its policy. */
export function shut(/** Asked before anything else is let through (devices.ts). */ check: (permission: string, d: Electron.PermissionCheckHandlerHandlerDetails, or: boolean) => boolean = (p, _d, or) => p !== 'media' && or): void {
  const own = [tableSession(), tableSession(1), studioSession(), studioSession(1), outputSession(), outputSession(1)];
  for (const x of [...own, session.defaultSession]) x.on('will-download', e => e.preventDefault());
  // The frame of the table stands in the session of the app.
  session.defaultSession.setPermissionCheckHandler((_w, p, from, d) => { const or = !from.startsWith(TABLE); return check(p, d, or) && or; });
  // WebRTC may then only go through a proxy, and this one is nobody.
  for (const x of devUrl() ? own : [...own, session.defaultSession]) void x.setProxy({ mode: 'fixed_servers', proxyRules: 'http://127.0.0.1:9', proxyBypassRules: '<-loopback>' });
}
/** Another project: its scenes find nothing that those of the one before have left. Of the whole session: in a frame Chromium files it under the page around it, and by the address of the frame it is not found. So the app itself keeps nothing in its window. The shaders stay, they are only work that was done. */
export async function forgetScenes(side: Side = 0): Promise<void> {
  await Promise.all([tableSession(side), studioSession(side), ...side ? [] : [session.defaultSession]].map(s => s.clearStorageData({ storages: ['cookies', 'filesystem', 'indexdb', 'localstorage', 'serviceworkers', 'cachestorage'] }))).catch(e => console.error('[table]', e));
}
