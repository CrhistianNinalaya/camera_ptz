import React, { useRef, useState, useEffect } from 'react';
import {
  Maximize2,
  Minimize2,
  RefreshCw,
  RotateCcw,
  RotateCw,
  FlipHorizontal,
  ZoomIn,
  Compass,
  EyeOff,
  Shield,
  Zap,
  AlertTriangle,
  Activity,
  Loader2,
  Sparkles,
} from 'lucide-react';
import { StreamChannel, Direction } from '@camera/shared';
import { useDigitalZoom } from '../../hooks/useDigitalZoom';
import { useVideoOrientation } from '../../hooks/useVideoOrientation';
import { useWebRTCStream } from '../../hooks/useWebRTCStream';
import { useVideoCanvasEnhancer } from '../../hooks/useVideoCanvasEnhancer';
import styles from './VideoViewport.module.css';

interface VideoViewportProps {
  channel: StreamChannel;
  activeDirection: Direction | null;
  speedMode: string;
  isStandby?: boolean;
  onToggleStandby?: () => void;
  isTogglingStandby?: boolean;
  videoRef?: React.RefObject<HTMLVideoElement | null>;
  isMuted?: boolean;
  onFallbackChange?: (isFallback: boolean) => void;
}

export function VideoViewport({
  channel,
  activeDirection,
  speedMode,
  isStandby = false,
  onToggleStandby,
  isTogglingStandby = false,
  videoRef: externalVideoRef,
  isMuted = true,
  onFallbackChange,
}: Readonly<VideoViewportProps>) {
  const containerRef = useRef<HTMLDivElement>(null);
  const internalVideoRef = useRef<HTMLVideoElement>(null);
  const effectiveVideoRef = externalVideoRef ?? internalVideoRef;
  const imgRef = useRef<HTMLImageElement>(null);

  const [mjpegError, setMjpegError] = useState<boolean>(false);
  const [retryCount, setRetryCount] = useState<number>(0);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);

  const {
    rotation,
    isMirrored,
    isModified,
    rotateClockwise,
    toggleFlip180,
    toggleMirror,
    resetOrientation,
    getTransformStyle,
    getCanvasTransformStyle,
  } = useVideoOrientation();

  const {
    zoom,
    pan,
    isDragging,
    setZoom,
    resetZoom,
    handlers,
  } = useDigitalZoom({ rotation, isMirrored });

  const transformStyle = getTransformStyle(zoom, pan, isDragging);
  const canvasTransformStyle = getCanvasTransformStyle();

  const {
    connectionState,
    isFallback,
    retry: retryWebRTC,
    telemetry,
  } = useWebRTCStream({
    channel,
    videoRef: effectiveVideoRef,
    isStandby,
  });

  const { canvasRef, isEnhancedActive } = useVideoCanvasEnhancer({
    videoRef: effectiveVideoRef,
    zoom,
    pan,
    isEnabled: !isFallback && !isStandby,
  });

  useEffect(() => {
    onFallbackChange?.(isFallback);
  }, [isFallback, onFallbackChange]);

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
    if (!isStandby) {
      setMjpegError(false);
    }
  }, [channel, isStandby]);

  const toggleFullscreen = () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      containerRef.current.requestFullscreen().then(() => setIsFullscreen(true)).catch(console.error);
    } else {
      document.exitFullscreen().then(() => setIsFullscreen(false)).catch(console.error);
    }
  };

  const handleMjpegError = () => {
    setMjpegError(true);
  };

  const retryMjpeg = () => {
    setMjpegError(false);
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

    if (isFallback) {
      if (mjpegError) {
        return (
          <div className={styles.centerLoading}>
            <p>Señal de video interrumpida o reconectando...</p>
            <button className={styles.fullscreenBtn} onClick={retryMjpeg}>
              <RefreshCw size={14} /> Reconectar Flujo MJPEG
            </button>
          </div>
        );
      }

      return (
        <img
          ref={imgRef}
          src={streamSrc}
          alt="Transmisión en vivo cámara PTZ (Fallback MJPEG)"
          className={styles.videoFeed}
          style={transformStyle}
          onError={handleMjpegError}
          draggable={false}
          {...handlers}
        />
      );
    }

    return (
      <>
        {connectionState === 'connecting' && (
          <div className={styles.centerLoading} style={{ position: 'absolute', zIndex: 4 }}>
            <Loader2 size={32} className={styles.spinner} />
            <p style={{ margin: 0, fontSize: '0.85rem' }}>Conectando WebRTC baja latencia...</p>
          </div>
        )}
        <video
          ref={effectiveVideoRef}
          className={styles.videoFeed}
          style={isEnhancedActive ? { opacity: 0 } : transformStyle}
          autoPlay
          playsInline
          muted={isMuted}
          width={1920}
          height={1080}
          aria-label="Transmisión en vivo cámara PTZ WebRTC"
          draggable={false}
          {...handlers}
        />
        <canvas
          ref={canvasRef}
          className={styles.enhancedCanvas}
          style={{ display: isEnhancedActive ? 'block' : 'none', ...canvasTransformStyle }}
          width={1920}
          height={1080}
          aria-label="Transmisión ampliada con enfoque adaptativo CAS"
          draggable={false}
          {...handlers}
        />
      </>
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

          {!isStandby && !isFallback && (
            <div className={styles.webrtcBadge} title="Protocolo WebRTC WHEP activo (Baja Latencia)">
              <Zap size={12} /> WebRTC
            </div>
          )}

          {!isStandby && isFallback && (
            <div className={styles.fallbackBadge} title="WebRTC no disponible. Usando MJPEG de respaldo">
              <AlertTriangle size={12} /> MJPEG (Fallback)
            </div>
          )}

          {!isStandby && isEnhancedActive && (
            <div className={styles.casBadge} title="Enfoque adaptativo CAS activo (Super-resolución WebGL)">
              <Sparkles size={12} /> CAS {zoom}x
            </div>
          )}

          {!isStandby && telemetry.rttMs !== undefined && (
            <div className={styles.rttBadge} title="RTT estimado hacia gateway">
              <Activity size={11} /> {telemetry.rttMs}ms
            </div>
          )}

          {!isStandby && isModified && (
            <div className={styles.orientationBadge} title="Orientación de visualización personalizada activa">
              <RotateCw size={11} /> {rotation}°{isMirrored ? ' (Espejo)' : ''}
            </div>
          )}

          <div className={styles.resolutionBadge}>
            {channel === 'main' ? '2K HD (2304x1296)' : '360p Fluido (640x360)'}
          </div>
        </div>

        <div className={styles.rightControls}>
          {!isStandby && isFallback && (
            <button
              className={styles.reconnectWebRtcBtn}
              onClick={retryWebRTC}
              title="Intentar reconectar con WebRTC"
            >
              <RefreshCw size={12} /> Reintentar WebRTC
            </button>
          )}

          {/* Video Orientation Controls (Option C) */}
          <div className={styles.orientationControlGroup} title="Giro y orientación de video">
            <button
              type="button"
              className={styles.orientationBtn}
              onClick={rotateClockwise}
              title="Rotar 90° en sentido horario"
              aria-label="Rotar 90° en sentido horario"
              disabled={isStandby}
            >
              <RotateCw size={12} />
              <span>90°</span>
            </button>
            <button
              type="button"
              className={`${styles.orientationBtn} ${rotation === 180 ? styles.activeOrientationBtn : ''}`}
              onClick={toggleFlip180}
              title="Invertir 180° cabeza abajo o arriba"
              aria-label="Invertir 180° cabeza abajo o arriba"
              aria-pressed={rotation === 180}
              disabled={isStandby}
            >
              <span>↕ 180°</span>
            </button>
            <button
              type="button"
              className={`${styles.orientationBtn} ${isMirrored ? styles.activeOrientationBtn : ''}`}
              onClick={toggleMirror}
              title="Alternar modo espejo horizontal"
              aria-label="Alternar modo espejo horizontal"
              aria-pressed={isMirrored}
              disabled={isStandby}
            >
              <FlipHorizontal size={12} />
            </button>
            {isModified && (
              <button
                type="button"
                className={styles.orientationBtn}
                onClick={resetOrientation}
                title="Restablecer giro y orientación a 0°"
                aria-label="Restablecer giro y orientación a 0°"
                disabled={isStandby}
              >
                <RotateCcw size={12} />
              </button>
            )}
          </div>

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
