import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Power, RotateCcw, AlertTriangle, CheckCircle2, Loader2, X } from 'lucide-react';
import styles from './RebootModal.module.css';

export type RebootPhase = 'confirm' | 'rebooting' | 'polling' | 'success' | 'timeout' | 'error';

export interface RebootModalProps {
  isOpen: boolean;
  onClose: () => void;
  onRebootSuccess?: () => void;
}

const DEFAULT_REBOOT_SECONDS = 25;
const POLL_INTERVAL_MS = 2000;
const POLL_TIMEOUT_MS = 60000;
const AUTO_CLOSE_MS = 1500;
const POLL_START_THRESHOLD_SECONDS = 10;

function trapFocus(e: KeyboardEvent, container: HTMLElement): void {
  const focusable = Array.from(
    container.querySelectorAll<HTMLElement>(
      'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
    )
  );

  if (focusable.length === 0) {
    e.preventDefault();
    return;
  }

  const firstElement = focusable[0];
  const lastElement = focusable[focusable.length - 1];
  const isShift = e.shiftKey;
  const isAtFirst = document.activeElement === firstElement;
  const isAtLast = document.activeElement === lastElement;
  const isOutside = !container.contains(document.activeElement);

  if (isShift && (isAtFirst || isOutside)) {
    lastElement.focus();
    e.preventDefault();
  } else if (!isShift && (isAtLast || isOutside)) {
    firstElement.focus();
    e.preventDefault();
  }
}

function ConfirmPhaseView({
  onConfirm,
  onClose,
}: Readonly<{
  onConfirm: () => void;
  onClose: () => void;
}>) {
  return (
    <>
      <div className={styles.body}>
        <div className={styles.warningBox}>
          <AlertTriangle className={styles.warningIcon} size={22} />
          <div>
            <strong>Advertencia de desconexión física</strong>
            <p className={styles.warningDesc}>
              La cámara tardará aproximadamente 25 segundos en reiniciarse. La transmisión en vivo de video y los controles PTZ se interrumpirán temporalmente.
            </p>
          </div>
        </div>
        <p className={styles.statusText}>
          ¿Está seguro de que desea reiniciar la cámara ahora? Esta acción no se puede cancelar una vez enviada.
        </p>
      </div>
      <div className={styles.footer}>
        <button type="button" className={styles.cancelBtn} onClick={onClose}>
          Cancelar
        </button>
        <button type="button" className={styles.confirmBtn} onClick={onConfirm}>
          <Power size={14} />
          Confirmar Reinicio
        </button>
      </div>
    </>
  );
}

function RebootingPhaseView({
  countdown,
  progress,
}: Readonly<{
  countdown: number;
  progress: number;
}>) {
  return (
    <div className={styles.body}>
      <div className={styles.progressContainer}>
        <div className={styles.progressHeader}>
          <span className={styles.progressLabel}>Reiniciando dispositivo...</span>
          <span className={styles.countdownBadge}>{countdown}s restantes</span>
        </div>
        <div
          className={styles.progressTrack}
          role="progressbar"
          aria-valuenow={progress}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div className={styles.progressBar} style={{ width: `${progress}%` }} />
        </div>
      </div>
      <p className={styles.statusText}>
        Se ha enviado el comando de reinicio ONVIF. Espere a que el hardware complete el ciclo de encendido.
      </p>
    </div>
  );
}

function PollingPhaseView({
  pollingDuration,
}: Readonly<{
  pollingDuration: number;
}>) {
  return (
    <div className={styles.body}>
      <div className={styles.pollingContainer}>
        <Loader2 className={styles.spinIcon} size={32} />
        <p className={styles.pollingTitle}>Restableciendo conexión con la cámara</p>
        <p className={styles.statusText}>
          Comprobando respuesta de los puertos ONVIF (8899) y RTSP (554)... ({pollingDuration}s)
        </p>
      </div>
    </div>
  );
}

function SuccessPhaseView({
  onClose,
}: Readonly<{
  onClose: () => void;
}>) {
  return (
    <>
      <div className={styles.body}>
        <div className={styles.successContainer}>
          <CheckCircle2 size={44} className={styles.successIcon} />
          <p className={styles.successTitle}>Cámara reiniciada y conectada</p>
          <p className={styles.statusText}>
            El hardware ha respondido satisfactoriamente y la telemetría está activa.
          </p>
        </div>
      </div>
      <div className={styles.footer}>
        <button type="button" className={styles.primaryBtn} onClick={onClose}>
          Aceptar
        </button>
      </div>
    </>
  );
}

function TimeoutPhaseView({
  onRetry,
  onClose,
}: Readonly<{
  onRetry: () => void;
  onClose: () => void;
}>) {
  return (
    <>
      <div className={styles.body}>
        <div className={styles.timeoutBox}>
          <AlertTriangle className={styles.warningIcon} size={22} />
          <div>
            <strong>La cámara está tardando más de lo esperado</strong>
            <p className={styles.warningDesc}>
              No se pudo establecer conexión tras 60 segundos de comprobación. Es posible que la cámara tarde unos instantes adicionales en iniciar su pila de red.
            </p>
          </div>
        </div>
      </div>
      <div className={styles.footer}>
        <button type="button" className={styles.cancelBtn} onClick={onClose}>
          Cerrar
        </button>
        <button type="button" className={styles.primaryBtn} onClick={onRetry}>
          <RotateCcw size={14} />
          Reintentar comprobación
        </button>
      </div>
    </>
  );
}

function ErrorPhaseView({
  errorMessage,
  onRetry,
  onClose,
}: Readonly<{
  errorMessage: string | null;
  onRetry: () => void;
  onClose: () => void;
}>) {
  return (
    <>
      <div className={styles.body}>
        <div className={styles.errorBox}>
          <AlertTriangle className={styles.errorIcon} size={22} />
          <div>
            <strong>Error en la solicitud de reinicio</strong>
            <p className={styles.errorDesc}>{errorMessage || 'No se pudo comunicar con el servidor'}</p>
          </div>
        </div>
      </div>
      <div className={styles.footer}>
        <button type="button" className={styles.cancelBtn} onClick={onClose}>
          Cerrar
        </button>
        <button type="button" className={styles.confirmBtn} onClick={onRetry}>
          <RotateCcw size={14} />
          Reintentar
        </button>
      </div>
    </>
  );
}

const TITLES: Record<RebootPhase, string> = {
  confirm: '¿Reiniciar cámara física?',
  rebooting: 'Reiniciando cámara física...',
  polling: 'Comprobando reconexión...',
  success: 'Cámara reiniciada',
  timeout: 'Tiempo de espera agotado',
  error: 'Fallo al reiniciar',
};

export function RebootModal({ isOpen, onClose, onRebootSuccess }: Readonly<RebootModalProps>) {
  const [phase, setPhase] = useState<RebootPhase>('confirm');
  const [countdown, setCountdown] = useState<number>(DEFAULT_REBOOT_SECONDS);
  const [progress, setProgress] = useState<number>(0);
  const [pollingDuration, setPollingDuration] = useState<number>(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const isOpenRef = useRef<boolean>(isOpen);
  isOpenRef.current = isOpen;

  const modalRef = useRef<HTMLDivElement>(null);
  const countdownIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const pollIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const autoCloseTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const pollAbortRef = useRef<AbortController | null>(null);
  const pollTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pollingStartTimeRef = useRef<number | null>(null);
  const isCheckingRef = useRef<boolean>(false);

  const clearAllTimers = useCallback(() => {
    if (countdownIntervalRef.current) {
      clearInterval(countdownIntervalRef.current);
      countdownIntervalRef.current = null;
    }
    if (pollIntervalRef.current) {
      clearInterval(pollIntervalRef.current);
      pollIntervalRef.current = null;
    }
    if (autoCloseTimeoutRef.current) {
      clearTimeout(autoCloseTimeoutRef.current);
      autoCloseTimeoutRef.current = null;
    }
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    if (pollAbortRef.current) {
      pollAbortRef.current.abort();
      pollAbortRef.current = null;
    }
    if (pollTimeoutRef.current) {
      clearTimeout(pollTimeoutRef.current);
      pollTimeoutRef.current = null;
    }
    isCheckingRef.current = false;
  }, []);

  const checkReconnection = useCallback(async (): Promise<boolean> => {
    if (isCheckingRef.current || !isOpenRef.current) return false;
    isCheckingRef.current = true;
    try {
      if (pollAbortRef.current) {
        pollAbortRef.current.abort();
      }
      if (pollTimeoutRef.current) {
        clearTimeout(pollTimeoutRef.current);
      }
      const controller = new AbortController();
      pollAbortRef.current = controller;
      pollTimeoutRef.current = setTimeout(() => controller.abort(), 1800);

      const res = await fetch('/api/info', { signal: controller.signal });
      if (pollTimeoutRef.current) {
        clearTimeout(pollTimeoutRef.current);
        pollTimeoutRef.current = null;
      }
      if (!isOpenRef.current) return false;
      if (!res.ok) return false;
      const data = await res.json();
      return Boolean(data.camera?.isOnline);
    } catch {
      return false;
    } finally {
      pollAbortRef.current = null;
      isCheckingRef.current = false;
    }
  }, []);

  const handleRebootSuccess = useCallback(() => {
    if (!isOpenRef.current) return;
    clearAllTimers();
    setPhase('success');
    setProgress(100);
    onRebootSuccess?.();
    autoCloseTimeoutRef.current = setTimeout(() => {
      if (isOpenRef.current) {
        onClose();
      }
    }, AUTO_CLOSE_MS);
  }, [clearAllTimers, onRebootSuccess, onClose]);

  const startPolling = useCallback(() => {
    if (pollIntervalRef.current) return;
    if (!pollingStartTimeRef.current) {
      pollingStartTimeRef.current = Date.now();
    }

    const pollStep = async () => {
      if (!isOpenRef.current) return;
      const elapsed = Date.now() - (pollingStartTimeRef.current ?? Date.now());
      setPollingDuration(Math.floor(elapsed / 1000));

      if (elapsed >= POLL_TIMEOUT_MS) {
        if (pollIntervalRef.current) {
          clearInterval(pollIntervalRef.current);
          pollIntervalRef.current = null;
        }
        setPhase('timeout');
        return;
      }

      const online = await checkReconnection();
      if (online && isOpenRef.current && pollIntervalRef.current !== null) {
        handleRebootSuccess();
      }
    };

    void pollStep();
    pollIntervalRef.current = setInterval(pollStep, POLL_INTERVAL_MS);
  }, [checkReconnection, handleRebootSuccess]);

  const startCountdown = useCallback(
    (totalSeconds: number) => {
      let elapsed = 0;
      countdownIntervalRef.current = setInterval(() => {
        elapsed += 1;
        const remaining = Math.max(0, totalSeconds - elapsed);
        setCountdown(remaining);
        setProgress(Math.min(100, Math.round((elapsed / totalSeconds) * 100)));

        if (remaining <= POLL_START_THRESHOLD_SECONDS) {
          startPolling();
        }

        if (remaining === 0) {
          if (countdownIntervalRef.current) {
            clearInterval(countdownIntervalRef.current);
            countdownIntervalRef.current = null;
          }
          setPhase((prev) => (prev === 'rebooting' ? 'polling' : prev));
        }
      }, 1000);
    },
    [startPolling]
  );

  const handleInitiateReboot = useCallback(async () => {
    clearAllTimers();
    setPhase('rebooting');
    setCountdown(DEFAULT_REBOOT_SECONDS);
    setProgress(0);
    setErrorMessage(null);
    pollingStartTimeRef.current = null;

    abortControllerRef.current = new AbortController();

    try {
      const res = await fetch('/api/camera/reboot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
        signal: abortControllerRef.current.signal,
      });

      if (!res.ok) {
        if (res.status === 409) {
          const data = await res.json().catch(() => ({}));
          const cooldownSec = data.estimatedSeconds ?? data.remainingSeconds;
          const seconds =
            typeof cooldownSec === 'number' && cooldownSec > 0
              ? cooldownSec
              : DEFAULT_REBOOT_SECONDS;
          setCountdown(seconds);
          startCountdown(seconds);
          return;
        }
        const data = await res.json().catch(() => ({}));
        throw new Error(data.message || `Error al reiniciar cámara (HTTP ${res.status})`);
      }

      const data = await res.json().catch(() => ({}));
      const seconds =
        typeof data.estimatedSeconds === 'number' && data.estimatedSeconds > 0
          ? data.estimatedSeconds
          : DEFAULT_REBOOT_SECONDS;

      setCountdown(seconds);
      startCountdown(seconds);
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setErrorMessage(err instanceof Error ? err.message : String(err));
      setPhase('error');
    }
  }, [clearAllTimers, startCountdown]);

  const handleRetryPolling = useCallback(() => {
    pollingStartTimeRef.current = Date.now();
    setPollingDuration(0);
    setPhase('polling');
    startPolling();
  }, [startPolling]);

  useEffect(() => {
    if (isOpen) {
      setPhase('confirm');
      setCountdown(DEFAULT_REBOOT_SECONDS);
      setProgress(0);
      setPollingDuration(0);
      setErrorMessage(null);
    } else {
      clearAllTimers();
    }
    return () => {
      clearAllTimers();
    };
  }, [isOpen, clearAllTimers]);

  // Keyboard navigation: Escape to close and Tab focus trap
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'Tab' && modalRef.current) {
        trapFocus(e, modalRef.current);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  // Initial focus on modal opening or phase transition
  useEffect(() => {
    if (!isOpen) return;
    const focusable = modalRef.current?.querySelectorAll<HTMLElement>(
      'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
    );
    if (focusable && focusable.length > 0) {
      const primary = modalRef.current?.querySelector<HTMLElement>(
        `.${styles.confirmBtn}, .${styles.primaryBtn}`
      );
      (primary ?? focusable[0]).focus();
    } else {
      modalRef.current?.focus();
    }
  }, [isOpen, phase]);

  const handleBackdropClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.target === e.currentTarget) {
      onClose();
    }
  };

  if (!isOpen) return null;

  return (
    <div className={styles.backdrop} onClick={handleBackdropClick} role="presentation">
      <div
        ref={modalRef}
        className={styles.modal}
        role="dialog"
        aria-modal="true"
        aria-labelledby="reboot-modal-title"
        tabIndex={-1}
      >
        <div className={styles.header}>
          <h2 id="reboot-modal-title" className={styles.headerTitle}>
            {TITLES[phase]}
          </h2>
          <button
            type="button"
            className={styles.closeBtn}
            onClick={onClose}
            aria-label="Cerrar modal"
          >
            <X size={18} />
          </button>
        </div>

        {phase === 'confirm' && (
          <ConfirmPhaseView onConfirm={handleInitiateReboot} onClose={onClose} />
        )}
        {phase === 'rebooting' && (
          <RebootingPhaseView countdown={countdown} progress={progress} />
        )}
        {phase === 'polling' && (
          <PollingPhaseView pollingDuration={pollingDuration} />
        )}
        {phase === 'success' && (
          <SuccessPhaseView onClose={onClose} />
        )}
        {phase === 'timeout' && (
          <TimeoutPhaseView onRetry={handleRetryPolling} onClose={onClose} />
        )}
        {phase === 'error' && (
          <ErrorPhaseView
            errorMessage={errorMessage}
            onRetry={handleInitiateReboot}
            onClose={onClose}
          />
        )}
      </div>
    </div>
  );
}
