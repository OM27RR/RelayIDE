import type http from 'node:http';
import { WebSocket, WebSocketServer } from 'ws';

interface VoicePeerConnection {
  userId: string;
  name: string;
  color: string;
  muted: boolean;
  speaking: boolean;
  socket: WebSocket;
}

type VoiceClientMessage =
  | {
      type: 'signal';
      targetUserId: string;
      data: unknown;
    }
  | {
      type: 'state';
      muted?: boolean;
      speaking?: boolean;
    };

function sendJson(socket: WebSocket, payload: Record<string, unknown>): void {
  if (socket.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify(payload));
  }
}

function serializePeer(peer: VoicePeerConnection) {
  return {
    userId: peer.userId,
    name: peer.name,
    color: peer.color,
    muted: peer.muted,
    speaking: peer.speaking,
  };
}

/**
 * WebSocket signaling server for real-time WebRTC peer-to-peer voice calls on /ws/voice.
 * Rooms are keyed by `projectId` and deduplicate peers by `userId`.
 */
export function attachVoiceServer(httpServer: http.Server): WebSocketServer {
  const wss = new WebSocketServer({ noServer: true });
  const rooms = new Map<string, Map<string, VoicePeerConnection>>();

  httpServer.on('upgrade', (req, socket, head) => {
    const urlPath = (req.url || '').split('?')[0];
    if (urlPath !== '/ws/voice') return;

    wss.handleUpgrade(req, socket, head, (conn) => {
      wss.emit('connection', conn, req);
    });
  });

  wss.on('connection', (conn, req) => {
    const parsedUrl = new URL(req.url || '/ws/voice', 'http://localhost');
    const projectId = parsedUrl.searchParams.get('projectId')?.trim() || 'devsync-workspace';
    const userId =
      parsedUrl.searchParams.get('userId')?.trim() ||
      `voice-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const name = parsedUrl.searchParams.get('name')?.trim() || 'Collaborator';
    const color = parsedUrl.searchParams.get('color')?.trim() || '#6366F1';

    let room = rooms.get(projectId);
    if (!room) {
      room = new Map();
      rooms.set(projectId, room);
    }

    // Close previous stale voice socket for the same userId if reconnecting
    const existing = room.get(userId);
    if (existing && existing.socket !== conn) {
      try {
        existing.socket.close();
      } catch {
        // Ignore close error
      }
      room.delete(userId);
    }

    const peer: VoicePeerConnection = {
      userId,
      name,
      color,
      muted: false,
      speaking: false,
      socket: conn,
    };
    room.set(userId, peer);

    const broadcastPeers = () => {
      if (!room) return;
      const list = Array.from(room.values()).map(serializePeer);
      room.forEach((member) => {
        sendJson(member.socket, { type: 'peers', peers: list });
      });
    };

    // Notify everyone in room (including joiner) of current participants
    broadcastPeers();
    room.forEach((member, memberId) => {
      if (memberId !== userId) {
        sendJson(member.socket, {
          type: 'peer-joined',
          peer: serializePeer(peer),
        });
      }
    });

    conn.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString()) as VoiceClientMessage;
        if (!room) return;

        if (msg.type === 'signal' && msg.targetUserId) {
          const target = room.get(msg.targetUserId);
          if (target) {
            sendJson(target.socket, {
              type: 'signal',
              fromUserId: userId,
              data: msg.data,
            });
          }
          return;
        }

        if (msg.type === 'state') {
          if (typeof msg.muted === 'boolean') peer.muted = msg.muted;
          if (typeof msg.speaking === 'boolean') peer.speaking = msg.speaking;
          broadcastPeers();
        }
      } catch {
        // Ignore malformed signaling messages
      }
    });

    const cleanup = () => {
      if (!room) return;
      const current = room.get(userId);
      if (current?.socket === conn) {
        room.delete(userId);
        room.forEach((member) => {
          sendJson(member.socket, { type: 'peer-left', userId });
        });
        broadcastPeers();
        if (room.size === 0) {
          rooms.delete(projectId);
        }
      }
    };

    conn.on('close', cleanup);
    conn.on('error', cleanup);
  });

  return wss;
}
