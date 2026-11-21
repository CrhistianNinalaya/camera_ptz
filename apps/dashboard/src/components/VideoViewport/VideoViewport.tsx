import React, { useRef, useState, useEffect } from 'react';
import { StreamChannel, Direction } from '@camera/shared';
import styles from './VideoViewport.module.css';

interface VideoViewportProps {
  channel: StreamChannel;
  activeDirection: Direction | null;
  speedMode: string;
}

export function VideoViewport({ channel, activeDirection, speedMode }: VideoViewportProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [streamError, setStreamError] = useState<boolean>(false);
  const [streamKey, setStreamKey] = useState<number>(Date.now());
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
    };
  }, []);

  useEffect(() => {
    // Refresh stream timestamp when switching channels
    setStreamError(false);
    setStreamKey(Date.now());
  }, [channel]);

  const toggleFullscreen = () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      containerRef.current.requestFullscreen().then(() => setIsFullscreen(true)).catch(console.error);
    } else {
      document.exitFullscreen().then(() => setIsFullscreen(false)).catch(console.error);
    }
  };

  const handleStreamError = () => {
    setStreamError(true);
  };

  const retryStream = () => {
    setStreamError(false);
    setStreamKey(Date.now());
  };

  return (
    <div className={styles.container} ref={containerRef}>
      {/* Visual edge glow when camera is actively rotating */}
      {activeDirection && <div className={styles.movingIndicator} />}

      {streamError ? (
        <div className={styles.centerLoading}>
          <p>Señal de video interrumpida o reconectando...</p>
          <button className={styles.fullscreenBtn} onClick={retryStream}>
            Reconectar Flujo RTSP
          </button>
        </div>
      ) : (
        <img
          key={streamKey}
          src={`/api/stream?channel=${channel}&_t=${streamKey}`}
          alt="Transmisión en vivo cámara PTZ"
          className={styles.videoFeed}
          onError={handleStreamError}
        />
      )}

      {/* Top HUD overlays */}
      <div className={styles.topOverlay}>
        <div className={styles.badgeGroup}>
          <div className={styles.liveBadge}>
            <span className={styles.liveDot} />
            EN VIVO
          </div>
          <div className={styles.resolutionBadge}>
            {channel === 'main' ? '2K HD (2304x1296)' : '360p Fluido (640x360)'}
          </div>
        </div>

        <button className={styles.fullscreenBtn} onClick={toggleFullscreen} title="Pantalla completa">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            {isFullscreen ? (
              <path d="M8 3v3a2 2 0 0 1-2 2H3m18 0h-3a2 2 0 0 1-2-2V3m0 18v-3a2 2 0 0 1 2-2h3M3 16h3a2 2 0 0 1 2 2v3" />
            ) : (
              <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" />
            )}
          </svg>
          {isFullscreen ? 'Salir' : 'Maximizar'}
        </button>
      </div>

      {/* Active Direction HUD */}
      {activeDirection && (
        <div className={styles.directionHud}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
            <path d="M5 12h14M12 5l7 7-7 7" />
          </svg>
          GIRANDO: {activeDirection.toUpperCase()} ({speedMode})
        </div>
      )}
    </div>
  );
}

