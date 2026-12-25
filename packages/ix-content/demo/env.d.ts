// The types of react-dom are not installed here; the demo needs this one function.
declare module 'react-dom/client' { export function createRoot(e: Element): { render(node: import('react').ReactNode): void } }
declare module '*.css';
declare module '*?url' { const url: string; export default url; }
