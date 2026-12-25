// The types of react-dom are not installed here; the page needs this much.
declare module 'react-dom/client' { export interface Root { render(node: import('react').ReactNode): void; unmount(): void } export function createRoot(e: Element): Root }
declare module '*.css';
