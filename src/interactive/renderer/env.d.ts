// The types of react-dom are not installed here; the app needs these two functions.
declare module 'react-dom/client' { export function createRoot(e: Element): { render(node: import('react').ReactNode): void } }
declare module 'react-dom' { export function createPortal(node: import('react').ReactNode, into: Element): import('react').ReactPortal }
/** The code of a thread, as a file beside the bundle. */
declare module '*?worker&url' { const url: string; export default url }
declare module '*.css';
declare module '*.svg' { const url: string; export default url }
/** electron-vite copies the file beside the bundle and gives its path. */
declare module '*?asset' { const path: string; export default path }
interface Window { ix: import('../preload/bridge.ts').Bridge }
