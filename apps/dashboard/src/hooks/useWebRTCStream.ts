import { useEffect, useRef, useState, useCallback } from 'react';
import { StreamChannel, WebRTCConnectionState, StreamTelemetry, getErrorMessage } from '@camera/shared';

export interface UseWebRTCStreamOptions {
  channel: StreamChannel;
  videoRef: React.RefObject<HTMLVideoElement | null>;
  isStandby?: boolean;
  fallbackTimeoutMs?: number;
}

export interface UseWebRTCStreamResult {
  connectionState: WebRTCConnectionState;
  isFallback: boolean;
  error: string | null;
  retry: () => void;
  telemetry: StreamTelemetry;
}

const DEFAULT_FALLBACK_TIMEOUT_MS = 4500;

function extractWebRTCTelemetry(stats: RTCStatsReport): StreamTelemetry {
  let rtt: number | undefined;
  let jitter: number | undefined;
  let fps: number | undefined;

  stats.forEach((report) => {
    if (report.type === 'candidate-pair' && report.currentRoundTripTime !== undefined) {
      rtt = Math.round(report.currentRoundTripTime * 1000);
    }
    if (report.type === 'inbound-rtp' && report.kind === 'video') {
      if (report.jitter !== undefined) {
        jitter = Math.round(report.jitter * 1000);
      }
      if (report.framesPerSecond !== undefined) {
        fps = Math.round(report.framesPerSecond);
      }
    }
  });

  return { rttMs: rtt, jitterMs: jitter, fps };
}

async function waitForIceGathering(pc: RTCPeerConnection): Promise<void> {
  if (pc.iceGatheringState === 'complete') {
    return;
  }
  await new Promise<void>((resolve) => {
    const checkState = () => {
      if (pc.iceGatheringState === 'complete') {
        pc.removeEventListener('icegatheringstatechange', checkState);
        resolve();
      }
    };
    pc.addEventListener('icegatheringstatechange', checkState);
    setTimeout(() => {
      pc.removeEventListener('icegatheringstatechange', checkState);
      resolve();
    }, 1200);
  });
}

async function pollTelemetry(
  pc: RTCPeerConnection,
  onUpdate: (telemetry: StreamTelemetry) => void
): Promise<void> {
  try {
    const stats = await pc.getStats();
    onUpdate(extractWebRTCTelemetry(stats));
  } catch {
    // Stats polling error ignored
  }
}

export function useWebRTCStream({
  channel,
  videoRef,
  isStandby = false,
  fallbackTimeoutMs = DEFAULT_FALLBACK_TIMEOUT_MS,
}: UseWebRTCStreamOptions): UseWebRTCStreamResult {
  const [connectionState, setConnectionState] = useState<WebRTCConnectionState>('idle');
  const [isFallback, setIsFallback] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [telemetry, setTelemetry] = useState<StreamTelemetry>({});
  const [retryTrigger, setRetryTrigger] = useState<number>(0);

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const sessionUrlRef = useRef<string | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  const retry = useCallback(() => {
    setIsFallback(false);
    setError(null);
    setConnectionState('connecting');
    setRetryTrigger((prev) => prev + 1);
  }, []);

  // Browser tab closure or navigation: cleanly DELETE session with keepalive (Important Finding 1)
  useEffect(() => {
    const handlePageHide = () => {
      const currentUrl = sessionUrlRef.current;
      if (currentUrl) {
        fetch(currentUrl, { method: 'DELETE', keepalive: true }).catch(() => {});
      }
    };
    window.addEventListener('pagehide', handlePageHide);
    return () => {
      window.removeEventListener('pagehide', handlePageHide);
    };
  }, []);

  useEffect(() => {
    if (isStandby) {
      // Release any active WebRTC session on standby
      if (sessionUrlRef.current) {
        fetch(sessionUrlRef.current, { method: 'DELETE' }).catch(() => {});
        sessionUrlRef.current = null;
      }
      if (pcRef.current) {
        pcRef.current.close();
        pcRef.current = null;
      }
      if (videoRef.current) {
        videoRef.current.srcObject = null;
      }
      setConnectionState('standby');
      setIsFallback(false);
      return;
    }

    let isMounted = true;
    let trackReceived = false;
    const abortCtrl = new AbortController();
    abortControllerRef.current = abortCtrl;

    setConnectionState('connecting');
    setIsFallback(false);
    setError(null);

    // 4.5s fallback guard: switch to MJPEG if WebRTC media stream is blocked
    // and cleanly release pending peer connection and session (Important Finding 2)
    const fallbackTimer = setTimeout(() => {
      if (isMounted && !trackReceived) {
        console.warn(`[useWebRTCStream] WebRTC media track timeout (${fallbackTimeoutMs}ms). Falling back to MJPEG.`);
        setIsFallback(true);
        setConnectionState('fallback');
        if (sessionUrlRef.current) {
          fetch(sessionUrlRef.current, { method: 'DELETE' }).catch(() => {});
          sessionUrlRef.current = null;
        }
        if (pcRef.current) {
          pcRef.current.close();
          pcRef.current = null;
        }
        if (videoRef.current) {
          videoRef.current.srcObject = null;
        }
      }
    }, fallbackTimeoutMs);

    let statsInterval: NodeJS.Timeout | null = null;

    const setupConnection = async () => {
      try {
        const pc = new RTCPeerConnection({
          iceServers: [
            { urls: 'stun:stun.l.google.com:19302' },
          ],
        });
        pcRef.current = pc;

        pc.addTransceiver('video', { direction: 'recvonly' });
        pc.addTransceiver('audio', { direction: 'recvonly' });

        pc.ontrack = (event) => {
          if (!isMounted) return;
          trackReceived = true;
          clearTimeout(fallbackTimer);
          if (videoRef.current && event.streams[0]) {
            videoRef.current.srcObject = event.streams[0];
          }
          setConnectionState('connected');
        };

        // Mid-stream connection failure recovery (Important Finding 3)
        pc.onconnectionstatechange = () => {
          if (!isMounted) return;
          if (pc.connectionState === 'connected') {
            setConnectionState('connected');
          } else if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected') {
            console.warn(`[useWebRTCStream] Connection ${pc.connectionState}. Switching to MJPEG fallback.`);
            setIsFallback(true);
            setConnectionState('fallback');
          }
        };

        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);

        // Wait for ICE gathering to complete or timeout to bundle host/srflx candidates
        await waitForIceGathering(pc);

        if (!isMounted || !pc.localDescription) return;

        const res = await fetch(`/api/webrtc/whep?channel=${channel}`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/sdp',
          },
          body: pc.localDescription.sdp,
          signal: abortCtrl.signal,
        });

        if (!res.ok) {
          if (res.status === 503) {
            setConnectionState('standby');
            return;
          }
          throw new Error(`WHEP endpoint returned ${res.status}`);
        }

        const answerSdp = await res.text();
        const locationUrl = res.headers.get('location');

        // Prevent race condition if unmounted while fetch in-flight (Minor Finding 1)
        if (!isMounted) {
          if (locationUrl) {
            fetch(locationUrl, { method: 'DELETE' }).catch(() => {});
          }
          return;
        }

        sessionUrlRef.current = locationUrl;

        await pc.setRemoteDescription({
          type: 'answer',
          sdp: answerSdp,
        });

        // Periodic telemetry polling
        statsInterval = setInterval(() => {
          if (!isMounted || !pcRef.current || pcRef.current.connectionState !== 'connected') {
            return;
          }
          void pollTelemetry(pcRef.current, setTelemetry);
        }, 3000);
      } catch (err: unknown) {
        if (!isMounted || (err instanceof DOMException && err.name === 'AbortError')) {
          return;
        }
        console.warn('[useWebRTCStream] Connection setup failed:', err);
        setError(getErrorMessage(err, 'Error al establecer conexión WebRTC'));
        setIsFallback(true);
        setConnectionState('fallback');
      }
    };

    void setupConnection();

    return () => {
      isMounted = false;
      clearTimeout(fallbackTimer);
      if (statsInterval) {
        clearInterval(statsInterval);
      }
      abortCtrl.abort();

      const currentSessionUrl = sessionUrlRef.current;
      sessionUrlRef.current = null;
      if (currentSessionUrl) {
        fetch(currentSessionUrl, { method: 'DELETE' }).catch(() => {});
      }

      if (pcRef.current) {
        pcRef.current.close();
        pcRef.current = null;
      }
      if (videoRef.current) {
        videoRef.current.srcObject = null;
      }
    };
  }, [channel, isStandby, fallbackTimeoutMs, retryTrigger, videoRef]);

  return {
    connectionState,
    isFallback,
    error,
    retry,
    telemetry,
  };
}
