import React, { useState, useCallback } from 'react';
import { StreamChannel } from '@camera/shared';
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

  // Wire keyboard PTZ controls (WASD, Arrows, Space, 1/2/3)
  useKeyboardPTZ({
    enabled: true,
    onMove: move,
    onStop: stop,
    onSpeedChange: setSpeedMode,
  });

  const handleChannelChange = useCallback(async (newChannel: StreamChannel) => {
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
  }, []);

  const displayError = (ptzError && ptzError !== dismissedError) ? ptzError : null;

  return (
    <div className={styles.appContainer}>
      <Header
        cameraIp={info?.camera?.ip || '192.168.1.77'}
        model={info?.camera?.model || 'Jooan JA-A1A'}
        isConnected={isOnline}
      />

      <main className={styles.mainLayout}>
        <section className={styles.videoSection}>
          <VideoViewport
            channel={channel}
            activeDirection={activeDirection}
            speedMode={speedMode}
          />
          <MediaToolbar
            currentChannel={channel}
            onChannelChange={handleChannelChange}
            onSendAuxiliary={sendAuxiliary}
          />
          {!isOnline && !infoLoading && (
            <div className={styles.offlineAlert}>
              <span>⚠️ La cámara no responde en {info?.camera?.ip || '192.168.1.77'} (puertos 8899 ONVIF / 554 RTSP).</span>
              <button className={styles.reconnectBtn} onClick={refetchInfo}>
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
            onMove={move}
            onStop={stop}
            onSpeedChange={setSpeedMode}
          />

          <InfoPanel
            info={info}
            loading={infoLoading}
            error={infoError}
            onRefresh={refetchInfo}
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
