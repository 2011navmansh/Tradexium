import { Buffer } from 'buffer';
import { EventEmitter } from './node/events';

// The browser's WebSocket in the shape of the `ws` package that the MT5 web transport uses: binary
// frames arrive as Buffers, sending takes a Node-style callback, and `terminate` drops the socket.
// The browser decides the Origin header itself; a custom `origin` option cannot be sent from a page.
const HANDSHAKE_TIMEOUT = 15_000;

export default class BrowserWebSocket extends EventEmitter {
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static readonly CLOSING = 2;
  static readonly CLOSED = 3;

  private readonly socket: WebSocket;
  private isClosed = false;

  constructor(url: string, options: { readonly handshakeTimeout?: number } = {}) {
    super();
    const socket = new WebSocket(url);
    socket.binaryType = 'arraybuffer';
    const timeout = options.handshakeTimeout ?? HANDSHAKE_TIMEOUT;
    const handshake = setTimeout(() => this.fail(new Error('Opening handshake has timed out')), timeout);
    socket.addEventListener('open', () => {
      clearTimeout(handshake);
      this.emit('open');
    });
    socket.addEventListener('message', (event) => {
      if (typeof event.data === 'string') this.emit('message', event.data, false);
      else if (event.data instanceof ArrayBuffer) this.emit('message', Buffer.from(event.data), true);
      else if (event.data instanceof Blob) void event.data.arrayBuffer().then((data) => this.emit('message', Buffer.from(data), true));
    });
    socket.addEventListener('error', () => {
      clearTimeout(handshake);
      this.fail(new Error(`The connection to ${new URL(url).host} failed`));
    });
    socket.addEventListener('close', (event) => {
      clearTimeout(handshake);
      this.closed(event.code);
    });
    this.socket = socket;
  }

  get readyState(): number {
    return this.socket.readyState;
  }

  send(data: Uint8Array | ArrayBuffer, callback?: (error?: Error) => void): void {
    try {
      const bytes = data instanceof ArrayBuffer ? data : new Uint8Array(data).slice().buffer;
      this.socket.send(bytes);
      callback?.();
    } catch (error) {
      callback?.(error instanceof Error ? error : new Error('The socket could not send'));
    }
  }

  close(): void {
    if (this.socket.readyState === WebSocket.CONNECTING || this.socket.readyState === WebSocket.OPEN) this.socket.close();
  }

  terminate(): void {
    this.close();
  }

  private fail(error: Error): void {
    if (this.isClosed) return;
    this.isClosed = true;
    if (this.listenerCount('error')) this.emit('error', error);
    this.close();
    this.emit('close', 1006);
  }

  private closed(code: number): void {
    if (this.isClosed) return;
    this.isClosed = true;
    this.emit('close', code);
  }
}
