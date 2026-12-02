import type http from 'node:http';
import { WebSocket, WebSocketServer } from 'ws';
import { isDatabaseConnected } from '../db/connect.js';
import { ProjectModel } from '../models/Project.js';
import { verifyAuthToken } from '../utils/auth.js';

interface VoicePeerConnection {
  userId: string;
  name: string;
  color: string;
  muted: boolean;
  speaking: boolean;
  isOwner: boolean;
  mutedByOwner: boolean;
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
    }
  | {
      type: 'moderate-mute';
      targetUserId: string;
      muted: boolean;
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
    isOwner: peer.isOwner,
    mutedByOwner: peer.mutedByOwner,
  };
}

async function resolveIsProjectOwner(
  projectId: string,
  userId: string,
  email?: string,
): Promise<boolean> {
  if (!isDatabaseConnected()) return false;
  try {
    const project = await ProjectModel.findOne({ slug: projectId })
      .select('ownerId ownerEmail collaborators')
      .lean();
    if (!project) return false;
    const lowerEmail = email?.toLowerCase() || '';
    if (project.ownerId === userId) return true;
    if (lowerEmail && project.ownerEmail === lowerEmail) return true;
    return Boolean(
      project.collaborators?.some(
        (c) =>
          c.role === 'owner' &&
          (c.userId === userId || (lowerEmail && c.email.toLowerCase() === lowerEmail)),
      ),
    );
  } catch {
    return false;
  }
}

/**
 * WebSocket signaling server for real-time WebRTC peer-to-peer voice calls on /ws/voice.
 * Rooms are keyed by `projectId`, deduplicate peers by `userId`, and enforce owner-only muting.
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

  wss.on('connection', async (conn, req) => {
    const parsedUrl = new URL(req.url || '/ws/voice', 'http://localhost');
    const projectId = parsedUrl.searchParams.get('projectId')?.trim() || 'devsync-workspace';
    const rawToken = parsedUrl.searchParams.get('token')?.trim();
    const verifiedUser = rawToken ? verifyAuthToken(rawToken) : null;

    const userId =
      verifiedUser?.userId ||
      parsedUrl.searchParams.get('userId')?.trim() ||
      `voice-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const name =
      verifiedUser?.name ||
      parsedUrl.searchParams.get('name')?.trim() ||
      'Collaborator';
    const color = parsedUrl.searchParams.get('color')?.trim() || '#6366F1';
    const isOwner = verifiedUser
      ? await resolveIsProjectOwner(projectId, verifiedUser.userId, verifiedUser.email)
      : false;

    if (conn.readyState !== WebSocket.OPEN) return;

    let room = rooms.get(projectId);
    if (!room) {
      room = new Map();
      rooms.set(projectId, room);
    }

    const existing = room.get(userId);
    const wasMutedByOwner = Boolean(existing?.mutedByOwner);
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
      muted: wasMutedByOwner,
      speaking: false,
      isOwner,
      mutedByOwner: wasMutedByOwner,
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

    broadcastPeers();
    if (peer.mutedByOwner) {
      sendJson(conn, {
        type: 'force-mute',
        muted: true,
        byName: 'Project Owner',
      });
    }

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

        if (msg.type === 'moderate-mute' && msg.targetUserId) {
          if (!peer.isOwner) {
            sendJson(conn, {
              type: 'error',
              message: 'Only the project owner can mute other participants.',
            });
            return;
          }
          if (msg.targetUserId === peer.userId) return;
          const target = room.get(msg.targetUserId);
          if (!target) return;

          const shouldMute = Boolean(msg.muted);
          target.mutedByOwner = shouldMute;
          target.muted = shouldMute;
          target.speaking = false;
          sendJson(target.socket, {
            type: 'force-mute',
            muted: shouldMute,
            byName: peer.name,
          });
          broadcastPeers();
          return;
        }

        if (msg.type === 'state') {
          if (peer.mutedByOwner) {
            peer.muted = true;
            peer.speaking = false;
          } else {
            if (typeof msg.muted === 'boolean') peer.muted = msg.muted;
            if (typeof msg.speaking === 'boolean') peer.speaking = msg.speaking;
          }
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
