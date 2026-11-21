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
          ⚠️ Error de comunicación con API: {error}
        </div>
      </div>
    );
  }

  const camera = info?.camera;
  const capabilities = info?.capabilities;
  const onvifAlive = camera?.onvifAlive ?? false;
  const rtspAlive = camera?.rtspAlive ?? false;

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
          <span className={styles.cardLabel}>Puerto ONVIF (8899)</span>
          <span className={`${styles.cardValue} ${onvifAlive ? styles.portOnline : styles.portOffline}`}>
            {onvifAlive ? '● ACTIVO' : '○ NO RESPONDE'}
          </span>
        </div>
        <div className={styles.infoCard}>
          <span className={styles.cardLabel}>Puerto RTSP (554)</span>
          <span className={`${styles.cardValue} ${rtspAlive ? styles.portOnline : styles.portOffline}`}>
            {rtspAlive ? '● ACTIVO' : '○ NO RESPONDE'}
          </span>
        </div>
      </div>

      <div className={styles.capabilitiesSection}>
        <span className={styles.cardLabel}>Capacidades ONVIF / RTSP</span>
        <div className={styles.capabilityPills}>
          <span className={`${styles.pill} ${capabilities?.ptzContinuousMove && onvifAlive ? styles.pillActive : ''}`}>
            {onvifAlive ? '✓ PTZ (PT4S)' : '✗ PTZ Bloqueado'}
          </span>
          <span className={`${styles.pill} ${capabilities?.auxiliaryCommandsSupported ? styles.pillActive : ''}`}>
            ✓ Luz Auxiliar (LDR)
          </span>
          <span className={`${styles.pill} ${capabilities?.motionEventsSupported ? styles.pillActive : ''}`}>
            ✓ Eventos ONVIF WS
          </span>
          <span className={`${styles.pill} ${rtspAlive ? styles.pillActive : ''}`}>
            {rtspAlive ? '✓ RTSP H.264' : '✗ RTSP Desconectado'}
          </span>
        </div>
      </div>
    </div>
  );
}
