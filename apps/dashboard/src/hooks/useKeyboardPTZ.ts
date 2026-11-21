import { useEffect, useRef } from 'react';
import { Direction, SpeedMode } from '@camera/shared';

interface UseKeyboardPTZOptions {
  enabled?: boolean;
  onMove: (direction: Direction) => void;
  onStop: () => void;
  onSpeedChange: (mode: SpeedMode) => void;
}

export function useKeyboardPTZ({ enabled = true, onMove, onStop, onSpeedChange }: UseKeyboardPTZOptions) {
  const activeKeyRef = useRef<string | null>(null);
  const isContinuousKeyRef = useRef<boolean>(false);
  const keyHoldTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!enabled) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      // Don't intercept typing in inputs
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement)?.tagName)) {
        return;
      }

      // Speed selection hotkeys: 1, 2, 3
      if (e.code === 'Digit1') {
        onSpeedChange('gentle');
        return;
      }
      if (e.code === 'Digit2') {
        onSpeedChange('normal');
        return;
      }
      if (e.code === 'Digit3') {
        onSpeedChange('fast');
        return;
      }

      // Space emergency stop
      if (e.code === 'Space') {
        e.preventDefault();
        activeKeyRef.current = null;
        onStop();
        return;
      }

      if (e.repeat) return;

      let dir: Direction | null = null;
      if (e.code === 'KeyW' || e.code === 'ArrowUp') dir = 'up';
      else if (e.code === 'KeyS' || e.code === 'ArrowDown') dir = 'down';
      else if (e.code === 'KeyA' || e.code === 'ArrowLeft') dir = 'left';
      else if (e.code === 'KeyD' || e.code === 'ArrowRight') dir = 'right';

      if (dir) {
        e.preventDefault();
        activeKeyRef.current = e.code;
        isContinuousKeyRef.current = false;
        onMove(dir);

        if (keyHoldTimerRef.current) {
          clearTimeout(keyHoldTimerRef.current);
        }
        keyHoldTimerRef.current = setTimeout(() => {
          isContinuousKeyRef.current = true;
        }, 250);
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (activeKeyRef.current === e.code) {
        activeKeyRef.current = null;
        if (keyHoldTimerRef.current) {
          clearTimeout(keyHoldTimerRef.current);
          keyHoldTimerRef.current = null;
        }
        if (isContinuousKeyRef.current) {
          onStop();
          isContinuousKeyRef.current = false;
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [enabled, onMove, onStop, onSpeedChange]);
}
