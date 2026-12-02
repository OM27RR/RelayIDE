import type http from 'node:http';
import { WebSocketServer, WebSocket } from 'ws';
import * as Y from 'yjs';
import * as syncProtocol from 'y-protocols/sync';
import * as awarenessProtocol from 'y-protocols/awareness';
import * as encoding from 'lib0/encoding';
import * as decoding from 'lib0/decoding';
import { isDatabaseConnected } from '../db/connect.js';
import { YjsDocumentModel } from '../models/YjsDocument.js';

const MESSAGE_SYNC = 0;
const MESSAGE_AWARENESS = 1;
const PING_INTERVAL_MS = 30000;
const DB_SAVE_DEBOUNCE_MS = 500;
const DB_LOAD_ORIGIN = 'mongo-load';

class SharedYDoc extends Y.Doc {
  readonly name: string;
  readonly conns = new Map<WebSocket, Set<number>>();
  readonly awareness: awarenessProtocol.Awareness;
  readonly readyPromise: Promise<void>;
  private saveTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(name: string) {
    super({ gc: true });
    this.name = name;
    this.awareness = new awarenessProtocol.Awareness(this);
    this.awareness.setLocalState(null);
    this.readyPromise = this.loadFromDb();

    this.awareness.on(
      'update',
      (
        { added, updated, removed }: { added: number[]; updated: number[]; removed: number[] },
        conn: unknown,
      ) => {
        const changedClients = added.concat(updated, removed);
        if (conn instanceof WebSocket) {
          const controlledIds = this.conns.get(conn);
          if (controlledIds) {
            added.forEach((id) => controlledIds.add(id));
            removed.forEach((id) => controlledIds.delete(id));
          }
        }

        const encoder = encoding.createEncoder();
        encoding.writeVarUint(encoder, MESSAGE_AWARENESS);
        encoding.writeVarUint8Array(
          encoder,
          awarenessProtocol.encodeAwarenessUpdate(this.awareness, changedClients),
        );
        const payload = encoding.toUint8Array(encoder);
        this.conns.forEach((_, client) => sendMessage(this, client, payload));
      },
    );

    this.on('update', (update: Uint8Array, origin: unknown) => {
      const encoder = encoding.createEncoder();
      encoding.writeVarUint(encoder, MESSAGE_SYNC);
      syncProtocol.writeUpdate(encoder, update);
      const payload = encoding.toUint8Array(encoder);
      this.conns.forEach((_, client) => sendMessage(this, client, payload));

      if (origin !== DB_LOAD_ORIGIN) {
        this.scheduleSave();
      }
    });
  }

  private async loadFromDb(): Promise<void> {
    if (!isDatabaseConnected()) return;
    try {
      const record = await YjsDocumentModel.findOne({ docName: this.name }).lean();
      if (record?.state) {
        Y.applyUpdate(this, new Uint8Array(record.state), DB_LOAD_ORIGIN);
      }
    } catch (err) {
      console.error(`[yjs-db] Failed to load doc "${this.name}":`, err);
    }
  }

  private scheduleSave(): void {
    if (!isDatabaseConnected()) return;
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
    }
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      void this.flushToDb();
    }, DB_SAVE_DEBOUNCE_MS);
  }

  async flushToDb(): Promise<void> {
    if (!isDatabaseConnected()) return;
    try {
      const encoded = Buffer.from(Y.encodeStateAsUpdate(this));
      await YjsDocumentModel.findOneAndUpdate(
        { docName: this.name },
        { state: encoded },
        { upsert: true },
      );
    } catch (err) {
      console.error(`[yjs-db] Failed to save doc "${this.name}":`, err);
    }
  }
}

const docs = new Map<string, SharedYDoc>();

function getOrCreateDoc(docName: string): SharedYDoc {
  let doc = docs.get(docName);
  if (!doc) {
    doc = new SharedYDoc(docName);
    docs.set(docName, doc);
  }
  return doc;
}

function closeConnection(doc: SharedYDoc, conn: WebSocket): void {
  const controlledIds = doc.conns.get(conn);
  if (controlledIds) {
    doc.conns.delete(conn);
    awarenessProtocol.removeAwarenessStates(doc.awareness, Array.from(controlledIds), null);
  }
  if (conn.readyState === WebSocket.OPEN || conn.readyState === WebSocket.CONNECTING) {
    conn.close();
  }
}

function sendMessage(doc: SharedYDoc, conn: WebSocket, message: Uint8Array): void {
  if (conn.readyState !== WebSocket.CONNECTING && conn.readyState !== WebSocket.OPEN) {
    closeConnection(doc, conn);
    return;
  }
  try {
    conn.send(message, (err) => {
      if (err) closeConnection(doc, conn);
    });
  } catch {
    closeConnection(doc, conn);
  }
}

function handleMessage(conn: WebSocket, doc: SharedYDoc, data: Uint8Array): void {
  try {
    const encoder = encoding.createEncoder();
    const decoder = decoding.createDecoder(data);
    const messageType = decoding.readVarUint(decoder);

    if (messageType === MESSAGE_SYNC) {
      encoding.writeVarUint(encoder, MESSAGE_SYNC);
      syncProtocol.readSyncMessage(decoder, encoder, doc, conn);
      if (encoding.length(encoder) > 1) {
        sendMessage(doc, conn, encoding.toUint8Array(encoder));
      }
    } else if (messageType === MESSAGE_AWARENESS) {
      awarenessProtocol.applyAwarenessUpdate(
        doc.awareness,
        decoding.readVarUint8Array(decoder),
        conn,
      );
    }
  } catch (err) {
    console.error('[yjs] failed to process message:', err);
  }
}

function extractRoomName(rawUrl: string | undefined): string {
  const pathOnly = (rawUrl || '/').split('?')[0];
  const stripped = pathOnly.replace(/^\/ws\/?/, '').replace(/^\/+/, '');
  return decodeURIComponent(stripped || 'default-room');
}

/** Attach Yjs WebSocket upgrade handling to an existing HTTP server on /ws/*. */
export function attachYjsServer(httpServer: http.Server): WebSocketServer {
  const wss = new WebSocketServer({ noServer: true });

  httpServer.on('upgrade', (req, socket, head) => {
    const urlPath = (req.url || '').split('?')[0];
    if (urlPath === '/ws/terminal' || urlPath === '/ws/voice') {
      return;
    }
    if (!urlPath.startsWith('/ws')) {
      socket.destroy();
      return;
    }

    wss.handleUpgrade(req, socket, head, (conn) => {
      wss.emit('connection', conn, req);
    });
  });

  wss.on('connection', async (conn, req) => {
    conn.binaryType = 'arraybuffer';
    const roomName = extractRoomName(req.url);
    const doc = getOrCreateDoc(roomName);
    doc.conns.set(conn, new Set());

    let ready = false;
    const queuedMessages: Uint8Array[] = [];

    conn.on('message', (raw) => {
      const bytes =
        raw instanceof ArrayBuffer
          ? new Uint8Array(raw)
          : Array.isArray(raw)
            ? new Uint8Array(Buffer.concat(raw))
            : new Uint8Array(raw);
      if (!ready) {
        queuedMessages.push(bytes);
        return;
      }
      handleMessage(conn, doc, bytes);
    });

    let pongReceived = true;
    const pingTimer = setInterval(() => {
      if (!pongReceived) {
        closeConnection(doc, conn);
        clearInterval(pingTimer);
        return;
      }
      if (doc.conns.has(conn)) {
        pongReceived = false;
        try {
          conn.ping();
        } catch {
          closeConnection(doc, conn);
          clearInterval(pingTimer);
        }
      }
    }, PING_INTERVAL_MS);

    conn.on('pong', () => {
      pongReceived = true;
    });

    conn.on('close', () => {
      closeConnection(doc, conn);
      clearInterval(pingTimer);
    });

    await doc.readyPromise;
    ready = true;

    for (const queued of queuedMessages) {
      handleMessage(conn, doc, queued);
    }
    queuedMessages.length = 0;

    if (conn.readyState !== WebSocket.OPEN) return;

    const syncEncoder = encoding.createEncoder();
    encoding.writeVarUint(syncEncoder, MESSAGE_SYNC);
    syncProtocol.writeSyncStep1(syncEncoder, doc);
    sendMessage(doc, conn, encoding.toUint8Array(syncEncoder));

    const awarenessStates = doc.awareness.getStates();
    if (awarenessStates.size > 0) {
      const awarenessEncoder = encoding.createEncoder();
      encoding.writeVarUint(awarenessEncoder, MESSAGE_AWARENESS);
      encoding.writeVarUint8Array(
        awarenessEncoder,
        awarenessProtocol.encodeAwarenessUpdate(
          doc.awareness,
          Array.from(awarenessStates.keys()),
        ),
      );
      sendMessage(doc, conn, encoding.toUint8Array(awarenessEncoder));
    }
  });

  return wss;
}
