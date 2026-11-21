import React from 'react';
import { Direction, SpeedMode } from '@camera/shared';
import styles from './DPad.module.css';

interface DPadProps {
  activeDirection: Direction | null;
  speedMode: SpeedMode;
  onMove: (dir: Direction) => void;
  onStop: () => void;
  onSpeedChange: (speed: SpeedMode) => void;
}

export function DPad({
  activeDirection,
  speedMode,
  onMove,
  onStop,
  onSpeedChange,
}: DPadProps) {
  const isContinuousMoveRef = React.useRef<boolean>(false);
  const holdTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  React.useEffect(() => {
    return () => {
      if (holdTimerRef.current) {
        clearTimeout(holdTimerRef.current);
      }
    };
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>, dir: Direction) => {
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture unsupported
    }

    isContinuousMoveRef.current = false;
    onMove(dir);

    // If held longer than 250ms, mark as continuous move so pointerup triggers onStop
    if (holdTimerRef.current) {
      clearTimeout(holdTimerRef.current);
    }
    holdTimerRef.current = setTimeout(() => {
      isContinuousMoveRef.current = true;
    }, 250);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore
    }

    if (holdTimerRef.current) {
      clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }

    // Only send stop if the button was held down as continuous movement
    // Quick taps are automatically micro-stepped and stopped by backend presets
    if (isContinuousMoveRef.current) {
      onStop();
      isContinuousMoveRef.current = false;
    }
  };

  return (
    <div className={styles.panel}>
      <h3 className={styles.panelTitle}>Control PTZ Pan/Tilt</h3>

      {/* Virtual D-Pad Grid */}
      <div className={styles.dpadGrid}>
        <button
          className={`${styles.btn} ${styles.upBtn} ${activeDirection === 'up' ? styles.activeBtn : ''}`}
          onPointerDown={(e) => handlePointerDown(e, 'up')}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          title="Girar Arriba (W o Flecha Arriba)"
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
            <path d="m18 15-6-6-6 6" />
          </svg>
        </button>

        <button
          className={`${styles.btn} ${styles.leftBtn} ${activeDirection === 'left' ? styles.activeBtn : ''}`}
          onPointerDown={(e) => handlePointerDown(e, 'left')}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          title="Girar Izquierda (A o Flecha Izquierda)"
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
            <path d="m15 18-6-6 6-6" />
          </svg>
        </button>

        <button
          className={`${styles.btn} ${styles.stopBtn}`}
          onClick={onStop}
          title="Parada Inmediata (Espacio)"
        >
          STOP
        </button>

        <button
          className={`${styles.btn} ${styles.rightBtn} ${activeDirection === 'right' ? styles.activeBtn : ''}`}
          onPointerDown={(e) => handlePointerDown(e, 'right')}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          title="Girar Derecha (D o Flecha Derecha)"
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
            <path d="m9 18 6-6-6-6" />
          </svg>
        </button>

        <button
          className={`${styles.btn} ${styles.downBtn} ${activeDirection === 'down' ? styles.activeBtn : ''}`}
          onPointerDown={(e) => handlePointerDown(e, 'down')}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          title="Girar Abajo (S o Flecha Abajo)"
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
            <path d="m6 9 6 6 6-6" />
          </svg>
        </button>
      </div>

      {/* Speed Mode Selector */}
      <div className={styles.speedSelector}>
        <button
          className={`${styles.speedBtn} ${speedMode === 'gentle' ? styles.activeSpeed : ''}`}
          onClick={() => onSpeedChange('gentle')}
        >
          1: Suave (0.15x)
        </button>
        <button
          className={`${styles.speedBtn} ${speedMode === 'normal' ? styles.activeSpeed : ''}`}
          onClick={() => onSpeedChange('normal')}
        >
          2: Normal (0.35x)
        </button>
        <button
          className={`${styles.speedBtn} ${speedMode === 'fast' ? styles.activeSpeed : ''}`}
          onClick={() => onSpeedChange('fast')}
        >
          3: Rápido (0.75x)
        </button>
      </div>

      {/* Keyboard Legend */}
      <div className={styles.keyboardLegend}>
        <div className={styles.legendRow}>
          <span>Giro continuo:</span>
          <span><kbd className={styles.keyKbd}>W</kbd> <kbd className={styles.keyKbd}>A</kbd> <kbd className={styles.keyKbd}>S</kbd> <kbd className={styles.keyKbd}>D</kbd> / Flechas</span>
        </div>
        <div className={styles.legendRow}>
          <span>Parar giro:</span>
          <span><kbd className={styles.keyKbd}>Espacio</kbd></span>
        </div>
        <div className={styles.legendRow}>
          <span>Velocidad:</span>
          <span><kbd className={styles.keyKbd}>1</kbd> <kbd className={styles.keyKbd}>2</kbd> <kbd className={styles.keyKbd}>3</kbd></span>
        </div>
      </div>
    </div>
  );
}

