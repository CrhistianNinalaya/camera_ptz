import { useState, useEffect, useCallback, useRef } from 'react';
import { CameraInfo, StreamChannelInfo, StreamChannel, CameraCapabilities, getErrorMessage } from '@camera/shared';

export interface CameraApiInfo {
  camera: CameraInfo;
  channels: Record<StreamChannel, StreamChannelInfo>;
  capabilities: CameraCapabilities;
}

const POLL_INTERVAL_MS = 8000;

export function useCameraInfo() {
  const [info, setInfo] = useState<CameraApiInfo | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const isInitialRef = useRef<boolean>(true);

  const fetchInfo = useCallback(async () => {
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
      return;
    }

    try {
      if (isInitialRef.current) {
        setLoading(true);
      }
      const res = await fetch('/api/info');
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}: ${res.statusText}`);
      }
      const data: CameraApiInfo = await res.json();
      setInfo(data);
      setError(null);
    } catch (err) {
      setError(getErrorMessage(err, 'Error al obtener información'));
    } finally {
      if (isInitialRef.current) {
        isInitialRef.current = false;
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    void fetchInfo();
    const interval = setInterval(() => {
      void fetchInfo();
    }, POLL_INTERVAL_MS);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void fetchInfo();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [fetchInfo]);

  const isOnline = Boolean(!error && info?.camera?.isOnline);

  return { info, loading, error, isOnline, refetch: fetchInfo };
}
