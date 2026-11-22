import { useState, useCallback, CSSProperties } from 'react';

export type RotationAngle = 0 | 90 | 180 | 270;

const ASPECT_SCALE_90_270 = 0.5625; // 9 / 16 aspect ratio fit factor

export function calculateNextRotation(current: RotationAngle): RotationAngle {
  return ((current + 90) % 360) as RotationAngle;
}

export function calculatePrevRotation(current: RotationAngle): RotationAngle {
  return ((current - 90 + 360) % 360) as RotationAngle;
}

export function calculateFlip180(current: RotationAngle): RotationAngle {
  return ((current + 180) % 360) as RotationAngle;
}

export function computeTransformStyle(
  rotation: RotationAngle,
  isMirrored: boolean,
  zoom: number,
  pan: { x: number; y: number },
  isDragging = false
): CSSProperties {
  const isPerpendicular = rotation === 90 || rotation === 270;
  const aspectScale = isPerpendicular ? ` scale(${ASPECT_SCALE_90_270})` : '';
  const mirrorScale = isMirrored ? ' scaleX(-1)' : ' scaleX(1)';
  const rotateTransform = `rotate(${rotation}deg)${mirrorScale}${aspectScale}`;
  const zoomPanTransform = ` scale(${zoom}) translate3d(${pan.x}%, ${pan.y}%, 0)`;

  return {
    transform: `${rotateTransform}${zoomPanTransform}`,
    transformOrigin: 'center center',
    transition: isDragging ? 'none' : 'transform 0.2s cubic-bezier(0.2, 0, 0.2, 1)',
    willChange: 'transform',
  };
}

export function computeCanvasTransformStyle(
  rotation: RotationAngle,
  isMirrored: boolean
): CSSProperties {
  const isPerpendicular = rotation === 90 || rotation === 270;
  const aspectScale = isPerpendicular ? ` scale(${ASPECT_SCALE_90_270})` : '';
  const mirrorScale = isMirrored ? ' scaleX(-1)' : ' scaleX(1)';

  return {
    transform: `rotate(${rotation}deg)${mirrorScale}${aspectScale}`,
    transformOrigin: 'center center',
    transition: 'transform 0.2s cubic-bezier(0.2, 0, 0.2, 1)',
    willChange: 'transform',
  };
}

export interface VideoOrientationState {
  rotation: RotationAngle;
  isMirrored: boolean;
  isModified: boolean;
  rotateClockwise: () => void;
  rotateCounterClockwise: () => void;
  toggleFlip180: () => void;
  toggleMirror: () => void;
  resetOrientation: () => void;
  getTransformStyle: (zoom: number, pan: { x: number; y: number }, isDragging?: boolean) => CSSProperties;
  getCanvasTransformStyle: () => CSSProperties;
}

export function useVideoOrientation(): VideoOrientationState {
  const [rotation, setRotation] = useState<RotationAngle>(0);
  const [isMirrored, setIsMirrored] = useState<boolean>(false);

  const rotateClockwise = useCallback(() => {
    setRotation(calculateNextRotation);
  }, []);

  const rotateCounterClockwise = useCallback(() => {
    setRotation(calculatePrevRotation);
  }, []);

  const toggleFlip180 = useCallback(() => {
    setRotation(calculateFlip180);
  }, []);

  const toggleMirror = useCallback(() => {
    setIsMirrored((prev) => !prev);
  }, []);

  const resetOrientation = useCallback(() => {
    setRotation(0);
    setIsMirrored(false);
  }, []);

  const isModified = rotation !== 0 || isMirrored;

  const getTransformStyle = useCallback(
    (zoom: number, pan: { x: number; y: number }, isDragging = false) => {
      return computeTransformStyle(rotation, isMirrored, zoom, pan, isDragging);
    },
    [rotation, isMirrored]
  );

  const getCanvasTransformStyle = useCallback(() => {
    return computeCanvasTransformStyle(rotation, isMirrored);
  }, [rotation, isMirrored]);

  return {
    rotation,
    isMirrored,
    isModified,
    rotateClockwise,
    rotateCounterClockwise,
    toggleFlip180,
    toggleMirror,
    resetOrientation,
    getTransformStyle,
    getCanvasTransformStyle,
  };
}
