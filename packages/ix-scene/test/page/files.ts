// The files of a scene, from the server of browser.cjs.
import type { SceneFiles } from '../../src/index.ts';

const get = async (path: string): Promise<Response> => { const url = `/files/${path.split('/').map(encodeURIComponent).join('/')}`, r = await fetch(url, { cache: 'no-store' }); if (!r.ok) throw new Error(`${url}: ${r.status}`); return r; };
export const serverFiles = (): SceneFiles => ({
  list: async folder => await (await get(`${folder}/`)).json() as string[],
  read: async path => new Uint8Array(await (await get(path)).arrayBuffer()),
});
