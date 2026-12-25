// The types of react-dom are not installed here; the canvas needs this one function.
declare module 'react-dom' { export function createPortal(node: import('react').ReactNode, into: Element): import('react').ReactNode }
