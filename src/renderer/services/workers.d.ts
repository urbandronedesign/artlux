// Vite's inline worker import (`import W from './x?worker&inline'`): the module bundled into a blob-URL worker. Declared
// here because the renderer does not pull in vite/client's types (tsconfig "types" is node + @webgpu/types only).
declare module '*?worker&inline' {
  const WorkerCtor: { new (): Worker };
  export default WorkerCtor;
}
