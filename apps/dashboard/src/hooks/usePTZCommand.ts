import { useState, useRef, useCallback, useEffect } from 'react';
import { Direction, SpeedMode, PTZMovePayload, SPEED_PRESETS, getErrorMessage } from '@camera/shared';

export function usePTZCommand() {
  const [activeDirection, setActiveDirection] = useState<Direction | null>(null);
  const [speedMode, setSpeedMode] = useState<SpeedMode>('gentle');
  const [isExecuting, setIsExecuting] = useState<boolean>(false);
  const [lastError, setLastError] = useState<string | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);
  const lastCommandTimeRef = useRef<number>(0);
  const directionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (directionTimerRef.current) {
        clearTimeout(directionTimerRef.current);
      }
    };
  }, []);

  const move = useCallback(async (direction: Direction, customSpeedMode?: SpeedMode) => {
    const now = Date.now();
    // Protect camera micro-daemon against rapid sub-160ms click storms
    if (now - lastCommandTimeRef.current < 160) {
      return;
    }
    lastCommandTimeRef.current = now;

    // Cancel any previous in-flight move command
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }

    const controller = new AbortController();
    abortControllerRef.current = controller;

    const mode = customSpeedMode || speedMode;
    setActiveDirection(direction);
    setIsExecuting(true);
    setLastError(null);

    // Automatically clear visual active indicator once micro-step finishes
    if (directionTimerRef.current) {
      clearTimeout(directionTimerRef.current);
    }
    const preset = SPEED_PRESETS[mode];
    const durationSec = preset?.duration ?? 0.35;
    directionTimerRef.current = setTimeout(() => {
      setActiveDirection((curr) => (curr === direction ? null : curr));
    }, Math.round(durationSec * 1000));

    try {
      const payload: PTZMovePayload = {
        direction,
        speedMode: mode,
      };

      const res = await fetch('/api/ptz/move', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.error || `Error HTTP ${res.status}`);
      }
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        // Ignored deliberate abortion for newer command
        return;
      }
      setLastError(getErrorMessage(err, 'Error en comando PTZ'));
    } finally {
      setIsExecuting(false);
    }
  }, [speedMode]);

  const stop = useCallback(async () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }

    if (directionTimerRef.current) {
      clearTimeout(directionTimerRef.current);
      directionTimerRef.current = null;
    }

    setActiveDirection(null);
    setIsExecuting(true);
    lastCommandTimeRef.current = Date.now();

    try {
      const res = await fetch('/api/ptz/stop', {
        method: 'POST',
      });
      if (!res.ok) {
        throw new Error(`Stop failed with HTTP ${res.status}`);
      }
    } catch (err) {
      setLastError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsExecuting(false);
    }
  }, []);

  const sendAuxiliary = useCallback(async (command: string) => {
    try {
      const res = await fetch('/api/ptz/auxiliary', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ command }),
      });
      return await res.json();
    } catch (err) {
      setLastError(err instanceof Error ? err.message : String(err));
      throw err;
    }
  }, []);

  return {
    activeDirection,
    speedMode,
    setSpeedMode,
    isExecuting,
    lastError,
    move,
    stop,
    sendAuxiliary,
  };
}
