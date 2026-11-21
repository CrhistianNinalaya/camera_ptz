import { useState, useEffect, useCallback, useRef } from 'react';
import { CameraInfo, StreamChannelInfo, StreamChannel, CameraCapabilities } from '@camera/shared';

export interface CameraApiInfo {
  camera: CameraInfo;
  channels: Record<StreamChannel, StreamChannelInfo>;
  capabilities: CameraCapabilities;
}

const POLL_INTERVAL_MS = 3500;

export function useCameraInfo() {
  const [info, setInfo] = useState<CameraApiInfo | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const isInitialRef = useRef<boolean>(true);

  const fetchInfo = useCallback(async () => {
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
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      if (isInitialRef.current) {
        isInitialRef.current = false;
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    fetchInfo();
    const interval = setInterval(fetchInfo, POLL_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [fetchInfo]);

  const isOnline = Boolean(!error && info?.camera?.isOnline);

  return { info, loading, error, isOnline, refetch: fetchInfo };
}
