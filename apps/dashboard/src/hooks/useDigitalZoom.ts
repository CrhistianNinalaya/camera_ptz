import { useState, useRef, useCallback, CSSProperties, PointerEvent as ReactPointerEvent } from 'react';
import { RotationAngle } from './useVideoOrientation';

export type ZoomLevel = 1 | 2 | 4;

export interface DigitalZoomOptions {
  rotation?: RotationAngle;
  isMirrored?: boolean;
}

export function transformScreenDeltaToVideoDelta(
  deltaX: number,
  deltaY: number,
  rotation: RotationAngle = 0,
  isMirrored = false
): { deltaX: number; deltaY: number } {
  let mappedX = deltaX;
  let mappedY = deltaY;

  switch (rotation) {
    case 90:
      mappedX = deltaY;
      mappedY = -deltaX;
      break;
    case 180:
      mappedX = -deltaX;
      mappedY = -deltaY;
      break;
    case 270:
      mappedX = -deltaY;
      mappedY = deltaX;
      break;
    case 0:
    default:
      mappedX = deltaX;
      mappedY = deltaY;
      break;
  }

  if (isMirrored) {
    mappedX = -mappedX;
  }

  return { deltaX: mappedX, deltaY: mappedY };
}

interface DigitalZoomState {
  zoom: ZoomLevel;
  pan: { x: number; y: number };
  isDragging: boolean;
  setZoom: (level: ZoomLevel) => void;
  resetZoom: () => void;
  transformStyle: CSSProperties;
  handlers: {
    onPointerDown: (e: ReactPointerEvent<HTMLElement>) => void;
    onPointerMove: (e: ReactPointerEvent<HTMLElement>) => void;
    onPointerUp: (e: ReactPointerEvent<HTMLElement>) => void;
    onPointerCancel: (e: ReactPointerEvent<HTMLElement>) => void;
    onDoubleClick: () => void;
  };
}

export function useDigitalZoom(options: DigitalZoomOptions = {}): DigitalZoomState {
  const { rotation = 0, isMirrored = false } = options;
  const [zoom, setZoomState] = useState<ZoomLevel>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState<boolean>(false);

  const dragStartRef = useRef<{ clientX: number; clientY: number; startPanX: number; startPanY: number } | null>(null);

  // Maximum allowed pan percentage in each direction so the frame doesn't reveal outer margins
  const getMaxPan = (z: ZoomLevel): number => {
    if (z <= 1) return 0;
    // For scale s, translating by +-((s - 1) / (2 * s)) * 100% keeps all boundaries inside
    return ((z - 1) / (2 * z)) * 100;
  };

  const setZoom = useCallback((level: ZoomLevel) => {
    setZoomState(level);
    if (level === 1) {
      setPan({ x: 0, y: 0 });
    } else {
      // Re-clamp existing pan to new zoom level
      const maxPan = getMaxPan(level);
      setPan((prev) => ({
        x: Math.max(-maxPan, Math.min(maxPan, prev.x)),
        y: Math.max(-maxPan, Math.min(maxPan, prev.y)),
      }));
    }
  }, []);

  const resetZoom = useCallback(() => {
    setZoom(1);
  }, [setZoom]);

  const onPointerDown = useCallback((e: ReactPointerEvent<HTMLElement>) => {
    if (zoom <= 1) return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore fallback
    }
    setIsDragging(true);
    dragStartRef.current = {
      clientX: e.clientX,
      clientY: e.clientY,
      startPanX: pan.x,
      startPanY: pan.y,
    };
  }, [zoom, pan]);

  const onPointerMove = useCallback((e: ReactPointerEvent<HTMLElement>) => {
    if (!dragStartRef.current || zoom <= 1) return;

    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const deltaXPixels = e.clientX - dragStartRef.current.clientX;
    const deltaYPixels = e.clientY - dragStartRef.current.clientY;

    // Convert pixel movement to percentage relative to element dimensions and scale
    const deltaXPercent = (deltaXPixels / rect.width) * 100;
    const deltaYPercent = (deltaYPixels / rect.height) * 100;

    const transformed = transformScreenDeltaToVideoDelta(
      deltaXPercent,
      deltaYPercent,
      rotation,
      isMirrored
    );

    const maxPan = getMaxPan(zoom);
    const targetX = dragStartRef.current.startPanX + transformed.deltaX;
    const targetY = dragStartRef.current.startPanY + transformed.deltaY;

    setPan({
      x: Math.max(-maxPan, Math.min(maxPan, targetX)),
      y: Math.max(-maxPan, Math.min(maxPan, targetY)),
    });
  }, [zoom, rotation, isMirrored]);

  const onPointerUp = useCallback((e: ReactPointerEvent<HTMLElement>) => {
    if (!dragStartRef.current) return;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
    dragStartRef.current = null;
    setIsDragging(false);
  }, []);

  const onDoubleClick = useCallback(() => {
    if (zoom === 1) {
      setZoom(2);
    } else if (zoom === 2) {
      setZoom(4);
    } else {
      setZoom(1);
    }
  }, [zoom, setZoom]);

  let cursorStyle = 'default';
  if (zoom > 1) {
    cursorStyle = isDragging ? 'grabbing' : 'grab';
  }

  const transformStyle: CSSProperties = {
    transform: `scale(${zoom}) translate3d(${pan.x}%, ${pan.y}%, 0)`,
    transformOrigin: 'center center',
    transition: isDragging ? 'none' : 'transform 0.2s cubic-bezier(0.2, 0, 0.2, 1)',
    willChange: 'transform',
    cursor: cursorStyle,
  };

  return {
    zoom,
    pan,
    isDragging,
    setZoom,
    resetZoom,
    transformStyle,
    handlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp,
      onPointerCancel: onPointerUp,
      onDoubleClick,
    },
  };
}
