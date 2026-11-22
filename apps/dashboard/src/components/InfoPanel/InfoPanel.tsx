import React, { useState } from 'react';
import { RefreshCw, AlertTriangle, Activity, Power } from 'lucide-react';
import { CameraApiInfo } from '../../hooks/useCameraInfo';
import { RebootModal } from '../RebootModal/RebootModal';
import styles from './InfoPanel.module.css';

interface InfoPanelProps {
  info: CameraApiInfo | null;
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
}

interface ErrorPanelProps {
  error: string;
  loading: boolean;
  onRefresh: () => void;
  onRebootClick?: () => void;
}

function ErrorPanel({ error, loading, onRefresh, onRebootClick }: Readonly<ErrorPanelProps>) {
  return (
    <div className={styles.panel}>
      <div className={styles.panelTitle}>
        <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <Activity size={16} /> Telemetría de Hardware
        </span>
        <div className={styles.errorActions}>
          {onRebootClick && (
            <button
              type="button"
              className={styles.errorRebootBtn}
              onClick={onRebootClick}
              title="Reiniciar cámara remotamente vía ONVIF"
            >
              <Power size={12} style={{ display: 'inline', marginRight: 4, verticalAlign: 'middle' }} />
              Reiniciar Cámara
            </button>
          )}
          <button className={styles.refreshBtn} onClick={onRefresh} disabled={loading}>
            <RefreshCw size={12} className={loading ? styles.spinIcon : undefined} style={{ display: 'inline', marginRight: 4, verticalAlign: 'middle' }} />
            {loading ? 'Reintentando...' : 'Reintentar'}
          </button>
        </div>
      </div>
      <div className={styles.errorBanner}>
        <AlertTriangle size={15} style={{ display: 'inline', marginRight: 6, verticalAlign: 'middle' }} />
        Error de comunicación con API: {error}
      </div>
    </div>
  );
}

function CapabilitySection({
  capabilities,
  onvifAlive,
  rtspAlive,
}: Readonly<{
  capabilities?: CameraApiInfo['capabilities'];
  onvifAlive: boolean;
  rtspAlive: boolean;
}>) {
  const ptzActive = Boolean(capabilities?.ptzContinuousMove && onvifAlive);
  const ptzText = onvifAlive ? '✓ PTZ (PT4S)' : '✗ PTZ Bloqueado';
  const rtspText = rtspAlive ? '✓ RTSP H.264' : '✗ RTSP Desconectado';

  return (
    <div className={styles.capabilitiesSection}>
      <span className={styles.cardLabel}>Capacidades ONVIF / RTSP</span>
      <div className={styles.capabilityPills}>
        <span className={`${styles.pill} ${ptzActive ? styles.pillActive : ''}`}>
          {ptzText}
        </span>
        <span className={`${styles.pill} ${capabilities?.auxiliaryCommandsSupported ? styles.pillActive : ''}`}>
          ✓ Luz Auxiliar (LDR)
        </span>
        <span className={`${styles.pill} ${capabilities?.motionEventsSupported ? styles.pillActive : ''}`}>
          ✓ Eventos ONVIF WS
        </span>
        <span className={`${styles.pill} ${rtspAlive ? styles.pillActive : ''}`}>
          {rtspText}
        </span>
      </div>
    </div>
  );
}

export function InfoPanel({ info, loading, error, onRefresh }: Readonly<InfoPanelProps>) {
  const [isRebootOpen, setIsRebootOpen] = useState(false);

  if (error) {
    return (
      <>
        <ErrorPanel
          error={error}
          loading={loading}
          onRefresh={onRefresh}
          onRebootClick={() => setIsRebootOpen(true)}
        />
        <RebootModal
          isOpen={isRebootOpen}
          onClose={() => setIsRebootOpen(false)}
          onRebootSuccess={onRefresh}
        />
      </>
    );
  }

  const camera = info?.camera;
  const onvifAlive = Boolean(camera?.onvifAlive);
  const rtspAlive = Boolean(camera?.rtspAlive);

  return (
    <>
      <div className={styles.panel}>
        <div className={styles.panelTitle}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <Activity size={16} /> Telemetría de Hardware
          </span>
          <button className={styles.refreshBtn} onClick={onRefresh} disabled={loading}>
            <RefreshCw
              size={12}
              className={loading ? styles.spinIcon : undefined}
              style={{ display: 'inline', marginRight: 4, verticalAlign: 'middle' }}
            />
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

        <CapabilitySection
          capabilities={info?.capabilities}
          onvifAlive={onvifAlive}
          rtspAlive={rtspAlive}
        />

        <div className={styles.actionsSection}>
          <button
            type="button"
            className={styles.rebootBtn}
            onClick={() => setIsRebootOpen(true)}
            title="Reiniciar cámara remotamente vía ONVIF"
          >
            <Power size={13} style={{ display: 'inline', verticalAlign: 'middle', marginRight: 5 }} />
            Reiniciar Cámara
          </button>
        </div>
      </div>

      <RebootModal
        isOpen={isRebootOpen}
        onClose={() => setIsRebootOpen(false)}
        onRebootSuccess={onRefresh}
      />
    </>
  );
}

