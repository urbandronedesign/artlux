// The part of `ws` (MIT) that talk.ts uses: the package has no types of its own.
declare module 'ws' {
  import type { EventEmitter } from 'node:events';
  import type { IncomingMessage } from 'node:http';
  import type { Duplex } from 'node:stream';
  export class WebSocket extends EventEmitter {
    static readonly OPEN: 1;
    constructor(url: string, options?: { handshakeTimeout?: number; maxPayload?: number; perMessageDeflate?: boolean });
    readonly readyState: number; readonly bufferedAmount: number;
    send(data: string, done?: (e?: Error) => void): void; ping(): void; close(code?: number): void; terminate(): void;
  }
  export class WebSocketServer extends EventEmitter {
    constructor(options: { noServer: true; maxPayload?: number; perMessageDeflate?: boolean });
    handleUpgrade(request: IncomingMessage, socket: Duplex, head: Buffer, done: (ws: WebSocket) => void): void;
  }
}
