import React, { useState, useCallback, useEffect, useRef } from 'react';
import { StreamChannel, Direction, DEFAULT_CAMERA_IP } from '@camera/shared';
import { Header } from './components/Header/Header';
import { VideoViewport } from './components/VideoViewport/VideoViewport';
import { MediaToolbar } from './components/MediaToolbar/MediaToolbar';
import { DPad } from './components/DPad/DPad';
import { InfoPanel } from './components/InfoPanel/InfoPanel';
import { usePTZCommand } from './hooks/usePTZCommand';
import { useKeyboardPTZ } from './hooks/useKeyboardPTZ';
import { useCameraInfo } from './hooks/useCameraInfo';
import styles from './App.module.css';

export function App() {
  const [channel, setChannel] = useState<StreamChannel>('main');
  const [dismissedError, setDismissedError] = useState<string | null>(null);
  const [isStandby, setIsStandby] = useState<boolean>(false);
  const [isTogglingStandby, setIsTogglingStandby] = useState<boolean>(false);
  const [isFallback, setIsFallback] = useState<boolean>(false);
  const [isMuted, setIsMuted] = useState<boolean>(true);
  const [volume, setVolume] = useState<number>(0.8);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const handleToggleMute = useCallback(() => {
    if (isStandby) return;
    setIsMuted((prev) => {
      const nextMuted = !prev;
      if (videoRef.current) {
        videoRef.current.muted = nextMuted;
        if (!nextMuted) {
          videoRef.current.volume = volume;
          videoRef.current.play().catch(() => {});
        }
      }
      return nextMuted;
    });
  }, [isStandby, volume]);

  const handleVolumeChange = useCallback((newVolume: number) => {
    setVolume(newVolume);
    if (videoRef.current) {
      videoRef.current.volume = newVolume;
    }
  }, []);

  // When entering standby, mute immediately
  useEffect(() => {
    if (isStandby) {
      setIsMuted(true);
      if (videoRef.current) {
        videoRef.current.muted = true;
      }
    }
  }, [isStandby]);

  const {
    activeDirection,
    speedMode,
    setSpeedMode,
    move,
    stop,
    sendAuxiliary,
    lastError: ptzError,
  } = usePTZCommand();

  const { info, loading: infoLoading, error: infoError, isOnline, refetch: refetchInfo } = useCameraInfo();

  // Fetch initial standby mode on mount
  useEffect(() => {
    let isMounted = true;
    fetch('/api/stream/standby')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { isStandby?: boolean } | null) => {
        if (isMounted && data && typeof data.isStandby === 'boolean') {
          setIsStandby(data.isStandby);
        }
      })
      .catch((err) => {
        console.warn('Could not fetch initial standby state:', err);
      });
    return () => {
      isMounted = false;
    };
  }, []);

  // Sync with camera info polling if available
  useEffect(() => {
    if (info?.camera?.isStandby !== undefined) {
      setIsStandby(info.camera.isStandby);
    }
  }, [info?.camera?.isStandby]);

  const handleToggleStandby = useCallback(async () => {
    if (isTogglingStandby) return;
    setIsTogglingStandby(true);
    const nextStandby = !isStandby;
    if (nextStandby) {
      void stop();
    }
    try {
      const res = await fetch('/api/stream/standby', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: nextStandby }),
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data: { enabled?: boolean; isStandby?: boolean } = await res.json();
      setIsStandby(Boolean(data.enabled ?? data.isStandby ?? nextStandby));
      void refetchInfo();
    } catch (err) {
      console.error('Failed to toggle standby mode:', err);
    } finally {
      setIsTogglingStandby(false);
    }
  }, [isStandby, isTogglingStandby, stop, refetchInfo]);

  // Guard PTZ move commands during standby
  const handleMove = useCallback((dir: Direction) => {
    if (isStandby) {
      return;
    }
    void move(dir);
  }, [isStandby, move]);

  // Wire keyboard PTZ controls (WASD, Arrows, Space, 1/2/3)
  useKeyboardPTZ({
    enabled: isOnline && !isStandby,
    onMove: handleMove,
    onStop: () => {
      void stop();
    },
    onSpeedChange: setSpeedMode,
  });

  const handleChannelChange = useCallback(async (newChannel: StreamChannel) => {
    if (isStandby) return;
    setChannel(newChannel);
    try {
      await fetch('/api/stream/switch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ channel: newChannel }),
      });
    } catch (err) {
      console.warn('Switch stream notification warning:', err);
    }
  }, [isStandby]);

  const displayError = (ptzError && ptzError !== dismissedError) ? ptzError : null;

  return (
    <div className={styles.appContainer}>
      <Header
        cameraIp={info?.camera?.ip || DEFAULT_CAMERA_IP}
        model={info?.camera?.model || 'Jooan JA-A1A'}
        isConnected={isOnline}
      />

      <main className={styles.mainLayout}>
        <section className={styles.videoSection}>
          <VideoViewport
            videoRef={videoRef}
            isMuted={isMuted}
            channel={channel}
            activeDirection={activeDirection}
            speedMode={speedMode}
            isStandby={isStandby}
            onToggleStandby={() => { void handleToggleStandby(); }}
            isTogglingStandby={isTogglingStandby}
            onFallbackChange={setIsFallback}
          />
          <MediaToolbar
            currentChannel={channel}
            onChannelChange={(ch) => { void handleChannelChange(ch); }}
            onSendAuxiliary={sendAuxiliary}
            isStandby={isStandby}
            onToggleStandby={() => { void handleToggleStandby(); }}
            isTogglingStandby={isTogglingStandby}
            isFallback={isFallback}
            isMuted={isMuted}
            onToggleMute={handleToggleMute}
            volume={volume}
            onVolumeChange={handleVolumeChange}
          />
          {!isOnline && !infoLoading && (
            <div className={styles.offlineAlert}>
              <span>⚠️ La cámara no responde en {info?.camera?.ip || DEFAULT_CAMERA_IP} (puertos 8899 ONVIF / 554 RTSP).</span>
              <button className={styles.reconnectBtn} onClick={() => { void refetchInfo(); }}>
                Reintentar
              </button>
            </div>
          )}
          {displayError && (
            <div className={styles.errorToast}>
              <span>⚠️ Error PTZ: {displayError}</span>
              <button
                className={styles.dismissBtn}
                onClick={() => setDismissedError(displayError)}
                title="Cerrar aviso"
              >
                ✕
              </button>
            </div>
          )}
        </section>

        <aside className={styles.controlSection}>
          <DPad
            activeDirection={activeDirection}
            speedMode={speedMode}
            onMove={handleMove}
            onStop={() => { void stop(); }}
            onSpeedChange={setSpeedMode}
          />

          <InfoPanel
            info={info}
            loading={infoLoading}
            error={infoError}
            onRefresh={() => { void refetchInfo(); }}
          />
        </aside>
      </main>

      <footer className={styles.footer}>
        <span>CCTV PTZ Web Controller & Streaming Multiplexer • Monorepo Nx</span>
        <div className={styles.footerRight}>
          <span>SOAP ONVIF :8899</span>
          <span>•</span>
          <span>RTSP TCP :554</span>
          <span>•</span>
          <span>Fastify :8000</span>
        </div>
      </footer>
    </div>
  );
}
