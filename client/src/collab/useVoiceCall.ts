import { useCallback, useEffect, useRef } from 'react';
import type { VoiceParticipant } from '@devsync/shared';
import { getYjsWsUrl } from '@/collab/yjsClient';
import { getStoredAuthToken } from '@/utils/apiClient';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';

const ICE_SERVERS: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

interface PeerConnectionEntry {
  pc: RTCPeerConnection;
  pendingCandidates: RTCIceCandidateInit[];
  audioEl: HTMLAudioElement;
}

type ServerVoiceMessage =
  | { type: 'peers'; peers: VoiceParticipant[] }
  | { type: 'peer-joined'; peer: VoiceParticipant }
  | { type: 'peer-left'; userId: string }
  | { type: 'force-mute'; muted: boolean; byName?: string }
  | { type: 'error'; message?: string }
  | {
      type: 'signal';
      fromUserId: string;
      data:
        | { type: 'offer'; sdp: RTCSessionDescriptionInit }
        | { type: 'answer'; sdp: RTCSessionDescriptionInit }
        | { type: 'candidate'; candidate: RTCIceCandidateInit };
    };

/**
 * Manages real-time WebRTC peer-to-peer voice calls per project using /ws/voice signaling.
 * Includes mute toggling, deterministic offer negotiation, remote audio playback, and VAD speaking detection.
 */
export function useVoiceCall(): void {
  const projectId = useWorkspaceStore((s) => s.projectId);
  const localUser = useWorkspaceStore((s) => s.localUser);
  const setVoiceState = useWorkspaceStore((s) => s.setVoiceState);
  const setVoiceActions = useWorkspaceStore((s) => s.setVoiceActions);

  const wsRef = useRef<WebSocket | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const peersRef = useRef<Map<string, PeerConnectionEntry>>(new Map());
  const audioCtxRef = useRef<AudioContext | null>(null);
  const vadTimerRef = useRef<number | null>(null);
  const mutedRef = useRef(false);
  const mutedByOwnerRef = useRef(false);
  const speakingRef = useRef(false);

  const closePeerEntry = useCallback((remoteUserId: string) => {
    const entry = peersRef.current.get(remoteUserId);
    if (!entry) return;
    peersRef.current.delete(remoteUserId);
    try {
      entry.pc.close();
    } catch {
      // Ignore close error
    }
    entry.audioEl.srcObject = null;
    entry.audioEl.remove();
  }, []);

  const leave = useCallback(() => {
    if (vadTimerRef.current !== null) {
      window.clearInterval(vadTimerRef.current);
      vadTimerRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    Array.from(peersRef.current.keys()).forEach((id) => closePeerEntry(id));

    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch {
        // Ignore close error
      }
      wsRef.current = null;
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => track.stop());
      localStreamRef.current = null;
    }

    mutedRef.current = false;
    mutedByOwnerRef.current = false;
    speakingRef.current = false;
    setVoiceState({
      voiceJoined: false,
      voiceMuted: false,
      voiceMutedByOwner: false,
      voiceSpeaking: false,
      voiceConnecting: false,
      voicePeers: [],
    });
  }, [closePeerEntry, setVoiceState]);

  const sendSignalState = useCallback((muted: boolean, speaking: boolean) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'state', muted, speaking }));
    }
  }, []);

  const createPeerEntry = useCallback(
    (remoteUserId: string): PeerConnectionEntry => {
      const existing = peersRef.current.get(remoteUserId);
      if (existing) return existing;

      const pc = new RTCPeerConnection(ICE_SERVERS);
      const audioEl = document.createElement('audio');
      audioEl.autoplay = true;
      audioEl.setAttribute('playsinline', 'true');
      audioEl.style.display = 'none';
      document.body.appendChild(audioEl);

      const entry: PeerConnectionEntry = {
        pc,
        pendingCandidates: [],
        audioEl,
      };
      peersRef.current.set(remoteUserId, entry);

      const stream = localStreamRef.current;
      if (stream) {
        stream.getTracks().forEach((track) => {
          pc.addTrack(track, stream);
        });
      }

      pc.onicecandidate = (event) => {
        if (!event.candidate) return;
        const ws = wsRef.current;
        if (ws && ws.readyState === WebSocket.OPEN) {
          ws.send(
            JSON.stringify({
              type: 'signal',
              targetUserId: remoteUserId,
              data: {
                type: 'candidate',
                candidate: event.candidate.toJSON(),
              },
            }),
          );
        }
      };

      pc.ontrack = (event) => {
        const [remoteStream] = event.streams;
        if (remoteStream) {
          audioEl.srcObject = remoteStream;
          void audioEl.play().catch(() => {
            // Autoplay fallback handled by user interaction in joining voice
          });
        }
      };

      pc.onconnectionstatechange = () => {
        if (
          pc.connectionState === 'failed' ||
          pc.connectionState === 'closed'
        ) {
          closePeerEntry(remoteUserId);
        }
      };

      return entry;
    },
    [closePeerEntry],
  );

  const initiateOfferTo = useCallback(
    async (remoteUserId: string) => {
      const entry = createPeerEntry(remoteUserId);
      const offer = await entry.pc.createOffer();
      await entry.pc.setLocalDescription(offer);
      const ws = wsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(
          JSON.stringify({
            type: 'signal',
            targetUserId: remoteUserId,
            data: { type: 'offer', sdp: offer },
          }),
        );
      }
    },
    [createPeerEntry],
  );

  const startVadMonitor = useCallback(
    (stream: MediaStream) => {
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext })
            .webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        source.connect(analyser);
        audioCtxRef.current = ctx;

        const data = new Uint8Array(analyser.frequencyBinCount);
        vadTimerRef.current = window.setInterval(() => {
          if (mutedRef.current) {
            if (speakingRef.current) {
              speakingRef.current = false;
              setVoiceState({ voiceSpeaking: false });
              sendSignalState(true, false);
            }
            return;
          }
          analyser.getByteFrequencyData(data);
          let sum = 0;
          for (let i = 0; i < data.length; i += 1) {
            sum += data[i];
          }
          const avg = sum / data.length;
          const isSpeaking = avg > 16;
          if (isSpeaking !== speakingRef.current) {
            speakingRef.current = isSpeaking;
            setVoiceState({ voiceSpeaking: isSpeaking });
            sendSignalState(mutedRef.current, isSpeaking);
          }
        }, 180);
      } catch {
        // Ignore AudioContext availability issues
      }
    },
    [sendSignalState, setVoiceState],
  );

  const join = useCallback(async () => {
    const state = useWorkspaceStore.getState();
    if (state.voiceJoined || state.voiceConnecting) return;

    if (!navigator.mediaDevices?.getUserMedia) {
      setVoiceState({
        voiceError: 'Microphone access requires HTTPS or localhost.',
      });
      return;
    }

    setVoiceState({ voiceConnecting: true, voiceError: null });

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      });
    } catch (err) {
      setVoiceState({
        voiceConnecting: false,
        voiceError:
          err instanceof Error
            ? `Microphone denied: ${err.message}`
            : 'Microphone permission denied.',
      });
      return;
    }

    localStreamRef.current = stream;
    mutedRef.current = false;
    mutedByOwnerRef.current = false;
    speakingRef.current = false;
    startVadMonitor(stream);

    const wsBase = getYjsWsUrl().replace(/\/+$/, '');
    const token = getStoredAuthToken();
    const params = new URLSearchParams({
      projectId: state.projectId,
      userId: state.localUser.userId,
      name: state.localUser.name,
      color: state.localUser.color,
      ...(token ? { token } : {}),
    });
    const ws = new WebSocket(`${wsBase}/voice?${params.toString()}`);
    wsRef.current = ws;

    ws.onopen = () => {
      setVoiceState({
        voiceJoined: true,
        voiceConnecting: false,
        voiceMuted: mutedRef.current,
        voiceMutedByOwner: mutedByOwnerRef.current,
        voiceError: null,
      });
      sendSignalState(mutedRef.current, false);
    };

    ws.onmessage = async (event) => {
      try {
        const msg = JSON.parse(String(event.data)) as ServerVoiceMessage;
        const myId = useWorkspaceStore.getState().localUser.userId;

        if (msg.type === 'error') {
          setVoiceState({
            voiceError: msg.message || 'Voice action denied.',
          });
          return;
        }

        if (msg.type === 'force-mute') {
          const forcedMute = Boolean(msg.muted);
          mutedByOwnerRef.current = forcedMute;
          mutedRef.current = forcedMute;
          if (forcedMute) {
            speakingRef.current = false;
          }
          if (localStreamRef.current) {
            localStreamRef.current.getAudioTracks().forEach((track) => {
              track.enabled = !forcedMute;
            });
          }
          setVoiceState({
            voiceMuted: forcedMute,
            voiceMutedByOwner: forcedMute,
            voiceSpeaking: forcedMute ? false : speakingRef.current,
            voiceError: forcedMute
              ? `Muted by ${msg.byName || 'Project Owner'}.`
              : null,
          });
          return;
        }

        if (msg.type === 'peers') {
          setVoiceState({ voicePeers: msg.peers });
          for (const p of msg.peers) {
            if (p.userId !== myId && !peersRef.current.has(p.userId)) {
              if (myId < p.userId) {
                void initiateOfferTo(p.userId);
              }
            }
          }
          return;
        }

        if (msg.type === 'peer-joined') {
          const remoteId = msg.peer.userId;
          if (remoteId !== myId && myId < remoteId) {
            void initiateOfferTo(remoteId);
          }
          return;
        }

        if (msg.type === 'peer-left') {
          closePeerEntry(msg.userId);
          return;
        }

        if (msg.type === 'signal') {
          const entry = createPeerEntry(msg.fromUserId);
          const { pc } = entry;

          if (msg.data.type === 'offer') {
            await pc.setRemoteDescription(new RTCSessionDescription(msg.data.sdp));
            for (const c of entry.pendingCandidates) {
              await pc.addIceCandidate(new RTCIceCandidate(c));
            }
            entry.pendingCandidates = [];
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            if (ws.readyState === WebSocket.OPEN) {
              ws.send(
                JSON.stringify({
                  type: 'signal',
                  targetUserId: msg.fromUserId,
                  data: { type: 'answer', sdp: answer },
                }),
              );
            }
          } else if (msg.data.type === 'answer') {
            await pc.setRemoteDescription(new RTCSessionDescription(msg.data.sdp));
            for (const c of entry.pendingCandidates) {
              await pc.addIceCandidate(new RTCIceCandidate(c));
            }
            entry.pendingCandidates = [];
          } else if (msg.data.type === 'candidate') {
            if (pc.remoteDescription) {
              await pc.addIceCandidate(new RTCIceCandidate(msg.data.candidate));
            } else {
              entry.pendingCandidates.push(msg.data.candidate);
            }
          }
        }
      } catch {
        // Ignore transient WebRTC negotiation error
      }
    };

    ws.onerror = () => {
      setVoiceState({
        voiceError: 'Voice signaling connection failed.',
      });
    };

    ws.onclose = () => {
      if (wsRef.current === ws) {
        leave();
      }
    };
  }, [
    closePeerEntry,
    createPeerEntry,
    initiateOfferTo,
    leave,
    sendSignalState,
    setVoiceState,
    startVadMonitor,
  ]);

  const toggleMute = useCallback(() => {
    if (mutedByOwnerRef.current) {
      setVoiceState({
        voiceMuted: true,
        voiceMutedByOwner: true,
        voiceError: 'You were muted by the project owner and cannot unmute yourself.',
      });
      return;
    }
    const nextMuted = !mutedRef.current;
    mutedRef.current = nextMuted;
    if (localStreamRef.current) {
      localStreamRef.current.getAudioTracks().forEach((track) => {
        track.enabled = !nextMuted;
      });
    }
    if (nextMuted) {
      speakingRef.current = false;
    }
    setVoiceState({
      voiceMuted: nextMuted,
      voiceSpeaking: nextMuted ? false : speakingRef.current,
    });
    sendSignalState(nextMuted, nextMuted ? false : speakingRef.current);
  }, [sendSignalState, setVoiceState]);

  const moderateMute = useCallback(
    (targetUserId: string, muted: boolean) => {
      const state = useWorkspaceStore.getState();
      if (state.actualProjectRole !== 'owner') {
        setVoiceState({
          voiceError: 'Only the project owner can mute other participants.',
        });
        return;
      }
      if (!targetUserId || targetUserId === state.localUser.userId) return;
      const ws = wsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(
          JSON.stringify({
            type: 'moderate-mute',
            targetUserId,
            muted,
          }),
        );
      }
    },
    [setVoiceState],
  );

  useEffect(() => {
    setVoiceActions({ join, leave, toggleMute, moderateMute });
    return () => {
      setVoiceActions(null);
    };
  }, [join, leave, moderateMute, setVoiceActions, toggleMute]);

  // Leave active voice room cleanly on project change or page unmount
  useEffect(() => {
    return () => {
      leave();
    };
  }, [projectId, localUser.userId, leave]);
}
