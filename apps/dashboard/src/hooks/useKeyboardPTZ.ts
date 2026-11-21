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
        onMove(dir);
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (activeKeyRef.current === e.code) {
        activeKeyRef.current = null;
        onStop();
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
