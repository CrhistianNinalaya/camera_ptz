import React, { useEffect, useState } from 'react';
import { DEFAULT_CAMERA_IP } from '@camera/shared';
import styles from './Header.module.css';

interface HeaderProps {
  cameraIp?: string;
  model?: string;
  isConnected?: boolean;
}

export function Header({
  cameraIp = DEFAULT_CAMERA_IP,
  model = 'Jooan JA-A1A',
  isConnected = true,
}: Readonly<HeaderProps>) {
  const [time, setTime] = useState<string>('');

  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setTime(now.toLocaleTimeString('es-ES', { hour12: false }));
    };
    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  return (
    <header className={styles.header}>
      <div className={styles.branding}>
        <svg className={styles.logoIcon} aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="12" cy="12" r="10" />
          <path d="m14.31 8 5.74 9.94M9.69 8h11.48M7.38 12l5.74-9.94M9.69 16 3.95 6.06M14.31 16H2.83M16.62 12l-5.74 9.94" />
        </svg>
        <h1 className={styles.title}>
          CCTV CONTROL CENTER
          <span className={styles.modelBadge}>{model}</span>
        </h1>
      </div>

      <div className={styles.telemetry}>
        <div className={styles.telemetryItem}>
          <span className={styles.telemetryLabel}>IP:</span>
          <span>{cameraIp}</span>
        </div>
        <div className={styles.telemetryItem}>
          <span className={styles.telemetryLabel}>PORT:</span>
          <span>8899 / 554</span>
        </div>
        <div className={styles.telemetryItem}>
          <span className={styles.telemetryLabel}>HORA:</span>
          <span>{time}</span>
        </div>
        <div className={isConnected ? styles.statusPill : styles.statusPillOffline}>
          <span className={isConnected ? styles.pulseDot : styles.pulseDotOffline}></span>
          {isConnected ? 'EN LÍNEA' : 'SIN CONEXIÓN'}
        </div>
      </div>
    </header>
  );
}
