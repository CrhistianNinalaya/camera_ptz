import { useState, useEffect, useCallback } from 'react';
import { CameraInfo, StreamChannelInfo, StreamChannel, CameraCapabilities } from '@camera/shared';

export interface CameraApiInfo {
  camera: CameraInfo;
  channels: Record<StreamChannel, StreamChannelInfo>;
  capabilities: CameraCapabilities;
}

export function useCameraInfo() {
  const [info, setInfo] = useState<CameraApiInfo | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const fetchInfo = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await fetch('/api/info');
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}: ${res.statusText}`);
      }
      const data: CameraApiInfo = await res.json();
      setInfo(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchInfo();
  }, [fetchInfo]);

  return { info, loading, error, refetch: fetchInfo };
}
