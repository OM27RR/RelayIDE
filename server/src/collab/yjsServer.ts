import http from 'node:http';
import { WebSocketServer, WebSocket } from 'ws';
import * as Y from 'yjs';
import * as syncProtocol from 'y-protocols/sync';
import * as awarenessProtocol from 'y-protocols/awareness';
import * as encoding from 'lib0/encoding';
import * as decoding from 'lib0/decoding';

const MESSAGE_SYNC = 0;
const MESSAGE_AWARENESS = 1;
const PING_INTERVAL_MS = 30000;

class SharedYDoc extends Y.Doc {
  readonly name: string;
  readonly conns = new Map<WebSocket, Set<number>>();
  readonly awareness: awarenessProtocol.Awareness;

  constructor(name: string) {
    super({ gc: true });
    this.name = name;
    this.awareness = new awarenessProtocol.Awareness(this);
    this.awareness.setLocalState(null);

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

    this.on('update', (update: Uint8Array) => {
      const encoder = encoding.createEncoder();
      encoding.writeVarUint(encoder, MESSAGE_SYNC);
      syncProtocol.writeUpdate(encoder, update);
      const payload = encoding.toUint8Array(encoder);
      this.conns.forEach((_, client) => sendMessage(this, client, payload));
    });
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

/** Start the standalone Yjs WebSocket collaboration server. */
export function startYjsServer(port: number): http.Server {
  const server = http.createServer((_req, res) => {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ status: 'ok', rooms: docs.size }));
  });

  const wss = new WebSocketServer({ server });

  wss.on('connection', (conn, req) => {
    conn.binaryType = 'arraybuffer';
    const roomName = extractRoomName(req.url);
    const doc = getOrCreateDoc(roomName);
    doc.conns.set(conn, new Set());

    conn.on('message', (raw) => {
      const bytes =
        raw instanceof ArrayBuffer
          ? new Uint8Array(raw)
          : Array.isArray(raw)
            ? new Uint8Array(Buffer.concat(raw))
            : new Uint8Array(raw);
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

    // Send initial Sync Step 1 and existing awareness states (cursors / active users)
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

  server.listen(port, '0.0.0.0', () => {
    console.log(`[yjs] WebSocket collaboration server listening on port ${port}`);
  });

  return server;
}
