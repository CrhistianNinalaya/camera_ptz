import React, { useState } from 'react';
import {
  Video,
  Zap,
  Volume2,
  VolumeX,
  Camera,
  Loader2,
  Lightbulb,
  LightbulbOff,
  AlertCircle,
  Shield,
  ShieldAlert,
} from 'lucide-react';
import { StreamChannel } from '@camera/shared';
import styles from './MediaToolbar.module.css';

interface MediaToolbarProps {
  currentChannel: StreamChannel;
  onChannelChange: (channel: StreamChannel) => void;
  onSendAuxiliary: (cmd: string) => Promise<{ confirmed?: boolean; hardwareNote?: string }>;
  isStandby: boolean;
  onToggleStandby: () => void;
  isTogglingStandby?: boolean;
  isFallback?: boolean;
  isMuted?: boolean;
  onToggleMute?: () => void;
  volume?: number;
  onVolumeChange?: (volume: number) => void;
}

export function MediaToolbar({
  currentChannel,
  onChannelChange,
  onSendAuxiliary,
  isStandby,
  onToggleStandby,
  isTogglingStandby = false,
  isFallback = false,
  isMuted: controlledMuted,
  onToggleMute,
  volume: controlledVolume,
  onVolumeChange,
}: Readonly<MediaToolbarProps>) {
  const [internalMuted, setInternalMuted] = useState<boolean>(true);
  const [internalVolume, setInternalVolume] = useState<number>(0.8);
  const [isCapturing, setIsCapturing] = useState<boolean>(false);
  const [lightActive, setLightActive] = useState<boolean>(false);
  const [auxNotice, setAuxNotice] = useState<string | null>(null);

  const isMuted = controlledMuted !== undefined ? controlledMuted : internalMuted;
  const audioVolume = controlledVolume !== undefined ? controlledVolume : internalVolume;

  const getAudioTitle = () => {
    if (isStandby) {
      return 'Micrófono inactivo en modo privacidad';
    }
    if (isFallback) {
      return 'Audio no disponible en modo fallback MJPEG';
    }
    return isMuted ? 'Escuchar audio en vivo' : 'Silenciar micrófono';
  };

  const handleToggleAudio = () => {
    if (isStandby || isFallback) return;
    if (onToggleMute) {
      onToggleMute();
    } else {
      setInternalMuted((prev) => !prev);
    }
  };

  const handleVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = Number.parseFloat(e.target.value);
    if (onVolumeChange) {
      onVolumeChange(val);
    } else {
      setInternalVolume(val);
    }
  };

  const handleSnapshot = async () => {
    try {
      setIsCapturing(true);
      const res = await fetch(`/api/snapshot?channel=${currentChannel}`);
      if (!res.ok) throw new Error('Error al capturar');
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `cctv_snapshot_${currentChannel}_${new Date().toISOString().replace(/[:.]/g, '-')}.jpg`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Error snapshot:', err);
    } finally {
      setIsCapturing(false);
    }
  };

  const handleToggleLight = async () => {
    const nextState = !lightActive;
    const cmd = nextState ? 'light:on' : 'light:off';
    try {
      const res = await onSendAuxiliary(cmd);
      setLightActive(nextState);
      if (res.hardwareNote) {
        setAuxNotice(res.hardwareNote);
        setTimeout(() => setAuxNotice(null), 6000);
      }
    } catch (err) {
      console.error('Error luz auxiliar:', err);
    }
  };

  return (
    <div className={styles.toolbar}>
      {/* Stream Channel Switcher */}
      <div className={styles.group}>
        <span className={styles.label}>Flujo RTSP:</span>
        <div className={styles.channelToggle}>
          <button
            className={`${styles.toggleBtn} ${currentChannel === 'main' ? styles.activeToggle : ''}`}
            onClick={() => onChannelChange('main')}
            disabled={isStandby}
          >
            <Video size={14} /> 2K Principal
          </button>
          <button
            className={`${styles.toggleBtn} ${currentChannel === 'sub' ? styles.activeToggle : ''}`}
            onClick={() => onChannelChange('sub')}
            disabled={isStandby}
          >
            <Zap size={14} /> 360p Fluido
          </button>
        </div>
      </div>

      {/* Live Audio Controls (Directly controlling WebRTC Video Audio Track) */}
      <div className={styles.group}>
        <span className={styles.label}>Micrófono:</span>
        <button
          className={`${styles.actionBtn} ${!isMuted ? styles.activeActionBtn : ''}`}
          onClick={handleToggleAudio}
          disabled={isStandby || isFallback}
          title={getAudioTitle()}
        >
          {!isMuted ? (
            <>
              <Volume2 size={16} /> Audio Activo
            </>
          ) : (
            <>
              <VolumeX size={16} /> Audio Silenciado
            </>
          )}
        </button>
        {!isMuted && !isFallback && (
          <input
            type="range"
            min="0"
            max="1"
            step="0.05"
            value={audioVolume}
            onChange={handleVolumeChange}
            className={styles.volumeSlider}
            aria-label="Volumen del audio en vivo"
            title={`Volumen: ${Math.round(audioVolume * 100)}%`}
          />
        )}
      </div>

      {/* Snapshot, Auxiliary Light & Privacy Standby */}
      <div className={styles.group}>
        <button
          className={styles.actionBtn}
          onClick={() => { void handleSnapshot(); }}
          disabled={isCapturing || isStandby}
          title={isStandby ? 'Snapshot no disponible en modo privacidad' : 'Descargar foto JPEG instantánea'}
        >
          {isCapturing ? (
            <>
              <Loader2 size={16} className={styles.spinIcon} /> Capturando...
            </>
          ) : (
            <>
              <Camera size={16} /> Foto Snapshot
            </>
          )}
        </button>

        <button
          className={`${styles.actionBtn} ${lightActive ? styles.activeActionBtn : ''}`}
          onClick={() => { void handleToggleLight(); }}
          title="Enviar comando auxiliar de luz ONVIF"
        >
          {lightActive ? (
            <>
              <Lightbulb size={16} /> Luz ON
            </>
          ) : (
            <>
              <LightbulbOff size={16} /> Luz OFF
            </>
          )}
        </button>

        <button
          type="button"
          className={`${styles.actionBtn} ${isStandby ? styles.standbyActiveBtn : ''}`}
          onClick={onToggleStandby}
          disabled={isTogglingStandby}
          title={isStandby ? 'Desactivar modo privacidad (Reanudar transmisión)' : 'Activar modo privacidad (Suspender transmisión)'}
        >
          {isStandby ? (
            <>
              <ShieldAlert size={16} /> Privacidad ON
            </>
          ) : (
            <>
              <Shield size={16} /> Modo Privacidad
            </>
          )}
        </button>
      </div>

      {auxNotice && (
        <div className={styles.auxNotice}>
          <AlertCircle size={14} />
          <span>Aviso Hardware: {auxNotice}</span>
        </div>
      )}
    </div>
  );
}
