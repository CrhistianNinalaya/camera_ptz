import React, { useRef, useState, useEffect } from 'react';
import {
  Maximize2,
  Minimize2,
  RefreshCw,
  RotateCcw,
  ZoomIn,
  Compass,
  EyeOff,
  Shield,
} from 'lucide-react';
import { StreamChannel, Direction } from '@camera/shared';
import { useDigitalZoom } from '../../hooks/useDigitalZoom';
import styles from './VideoViewport.module.css';

interface VideoViewportProps {
  channel: StreamChannel;
  activeDirection: Direction | null;
  speedMode: string;
  isStandby?: boolean;
  onToggleStandby?: () => void;
  isTogglingStandby?: boolean;
}

export function VideoViewport({
  channel,
  activeDirection,
  speedMode,
  isStandby = false,
  onToggleStandby,
  isTogglingStandby = false,
}: VideoViewportProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const [streamError, setStreamError] = useState<boolean>(false);
  const [retryCount, setRetryCount] = useState<number>(0);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);

  const {
    zoom,
    setZoom,
    resetZoom,
    transformStyle,
    handlers,
  } = useDigitalZoom();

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
    // Reset error state when channel switches or when leaving standby
    if (!isStandby) {
      setStreamError(false);
    }
  }, [channel, isStandby]);

  // Abort stream cleanly when component unmounts
  useEffect(() => {
    const currentImg = imgRef.current;
    return () => {
      if (currentImg) {
        currentImg.src = '';
      }
    };
  }, []);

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
    setRetryCount((prev) => prev + 1);
  };

  const retrySuffix = retryCount > 0 ? `&_r=${retryCount}` : '';
  const streamSrc = `/api/stream?channel=${channel}${retrySuffix}`;

  const renderContent = () => {
    if (isStandby) {
      return (
        <div className={styles.privacyCurtain}>
          <div className={styles.curtainCard}>
            <div className={styles.curtainIconWrapper}>
              <EyeOff size={44} className={styles.curtainIcon} />
            </div>
            <h2 className={styles.curtainTitle}>MODO PRIVACIDAD ACTIVO</h2>
            <p className={styles.curtainSubtitle}>
              Transmisión y controles PTZ suspendidos
            </p>
            {onToggleStandby && (
              <button
                type="button"
                className={styles.resumeBtn}
                onClick={onToggleStandby}
                disabled={isTogglingStandby}
              >
                <Shield size={16} /> Reanudar Vigilancia
              </button>
            )}
          </div>
        </div>
      );
    }

    if (streamError) {
      return (
        <div className={styles.centerLoading}>
          <p>Señal de video interrumpida o reconectando...</p>
          <button className={styles.fullscreenBtn} onClick={retryStream}>
            <RefreshCw size={14} /> Reconectar Flujo RTSP
          </button>
        </div>
      );
    }

    return (
      <img
        ref={imgRef}
        src={streamSrc}
        alt="Transmisión en vivo cámara PTZ"
        className={styles.videoFeed}
        style={transformStyle}
        onError={handleStreamError}
        draggable={false}
        {...handlers}
      />
    );
  };

  return (
    <div className={styles.container} ref={containerRef}>
      {/* Visual edge glow when camera is actively rotating */}
      {!isStandby && activeDirection && <div className={styles.movingIndicator} />}

      {renderContent()}

      {/* Top HUD overlays */}
      <div className={styles.topOverlay}>
        <div className={styles.badgeGroup}>
          {isStandby ? (
            <div className={styles.standbyBadge}>
              <span className={styles.standbyDot} />
              STANDBY
            </div>
          ) : (
            <div className={styles.liveBadge}>
              <span className={styles.liveDot} />
              EN VIVO
            </div>
          )}
          <div className={styles.resolutionBadge}>
            {channel === 'main' ? '2K HD (2304x1296)' : '360p Fluido (640x360)'}
          </div>
        </div>

        <div className={styles.rightControls}>
          {/* Digital Zoom Selector */}
          <div className={styles.zoomControlGroup} title="Zoom digital interactivo">
            <button
              className={`${styles.zoomBtn} ${zoom === 1 ? styles.activeZoomBtn : ''}`}
              onClick={() => setZoom(1)}
              title="Zoom normal (1x)"
              disabled={isStandby}
            >
              1x
            </button>
            <button
              className={`${styles.zoomBtn} ${zoom === 2 ? styles.activeZoomBtn : ''}`}
              onClick={() => setZoom(2)}
              title="Zoom digital 2x"
              disabled={isStandby}
            >
              2x
            </button>
            <button
              className={`${styles.zoomBtn} ${zoom === 4 ? styles.activeZoomBtn : ''}`}
              onClick={() => setZoom(4)}
              title="Zoom digital 4x"
              disabled={isStandby}
            >
              4x
            </button>
            {zoom > 1 && (
              <button
                className={styles.zoomBtn}
                onClick={resetZoom}
                title="Restablecer zoom a 1x"
                disabled={isStandby}
              >
                <RotateCcw size={12} />
              </button>
            )}
          </div>

          {/* Fullscreen Toggle */}
          <button className={styles.fullscreenBtn} onClick={toggleFullscreen} title="Pantalla completa">
            {isFullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
            {isFullscreen ? 'Salir' : 'Maximizar'}
          </button>
        </div>
      </div>

      {/* Helper hint for digital pan when zoomed */}
      {!isStandby && zoom > 1 && (
        <div className={styles.zoomHint}>
          <ZoomIn size={12} style={{ display: 'inline', marginRight: 4, verticalAlign: 'middle' }} />
          Zoom {zoom}x: arrastra para encuadrar • doble clic para alternar
        </div>
      )}

      {/* Active Direction HUD */}
      {!isStandby && activeDirection && (
        <div className={styles.directionHud}>
          <Compass size={15} />
          GIRANDO: {activeDirection.toUpperCase()} ({speedMode})
        </div>
      )}
    </div>
  );
}

