// The types of react-dom are not installed here; the demo needs this one function.
declare module 'react-dom/client' { export function createRoot(e: Element): { render(node: import('react').ReactNode): void } }
declare module '*.css';
interface ImportMeta { glob<T>(files: string, how: { eager: true; query?: string; import?: string }): Record<string, T>; glob(files: string, how: { query: string }): Record<string, unknown> }
