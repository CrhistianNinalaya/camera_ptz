import React from 'react';
import { CameraApiInfo } from '../../hooks/useCameraInfo';
import styles from './InfoPanel.module.css';

interface InfoPanelProps {
  info: CameraApiInfo | null;
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
}

export function InfoPanel({ info, loading, error, onRefresh }: InfoPanelProps) {
  if (error) {
    return (
      <div className={styles.panel}>
        <div className={styles.panelTitle}>
          <span>Telemetría de Hardware</span>
          <button className={styles.refreshBtn} onClick={onRefresh} disabled={loading}>
            {loading ? 'Reintentando...' : 'Reintentar'}
          </button>
        </div>
        <div className={styles.errorBanner}>
          ⚠️ Error al consultar telemetría: {error}
        </div>
      </div>
    );
  }

  const camera = info?.camera;
  const capabilities = info?.capabilities;

  return (
    <div className={styles.panel}>
      <div className={styles.panelTitle}>
        <span>Telemetría de Hardware</span>
        <button className={styles.refreshBtn} onClick={onRefresh} disabled={loading}>
          {loading ? 'Actualizando...' : 'Actualizar'}
        </button>
      </div>

      <div className={styles.infoGrid}>
        <div className={styles.infoCard}>
          <span className={styles.cardLabel}>SoC / Hardware</span>
          <span className={styles.cardValue}>{camera?.hardware || 'Novatek NVT'}</span>
        </div>
        <div className={styles.infoCard}>
          <span className={styles.cardLabel}>Modelo</span>
          <span className={styles.cardValue}>{camera?.model || 'Jooan JA-A1A'}</span>
        </div>
        <div className={styles.infoCard}>
          <span className={styles.cardLabel}>Firmware</span>
          <span className={styles.cardValue}>{camera?.firmwareVersion || '05.02.31.72'}</span>
        </div>
        <div className={styles.infoCard}>
          <span className={styles.cardLabel}>Objetivo IP</span>
          <span className={styles.cardValue}>{camera?.ip || '192.168.1.77'}</span>
        </div>
      </div>

      <div className={styles.capabilitiesSection}>
        <span className={styles.cardLabel}>Capacidades ONVIF / RTSP</span>
        <div className={styles.capabilityPills}>
          <span className={`${styles.pill} ${capabilities?.ptzContinuousMove ? styles.pillActive : ''}`}>
            ✓ PTZ Continuous (PT4S)
          </span>
          <span className={`${styles.pill} ${capabilities?.auxiliaryCommandsSupported ? styles.pillActive : ''}`}>
            ✓ Luz Auxiliar (LEDs)
          </span>
          <span className={`${styles.pill} ${capabilities?.motionEventsSupported ? styles.pillActive : ''}`}>
            ✓ Eventos ONVIF WS
          </span>
          <span className={`${styles.pill} ${styles.pillActive}`}>
            ✓ RTSP H.264 / G.711a
          </span>
        </div>
      </div>
    </div>
  );
}
