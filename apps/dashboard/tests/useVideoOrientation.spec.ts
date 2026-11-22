import { describe, it, expect } from 'vitest';
import {
  calculateNextRotation,
  calculatePrevRotation,
  calculateFlip180,
  computeTransformStyle,
  computeCanvasTransformStyle,
  type RotationAngle,
} from '../src/hooks/useVideoOrientation';

describe('useVideoOrientation calculations & logic', () => {
  it('cycles clockwise rotation 0 -> 90 -> 180 -> 270 -> 0', () => {
    let angle: RotationAngle = 0;
    angle = calculateNextRotation(angle);
    expect(angle).toBe(90);

    angle = calculateNextRotation(angle);
    expect(angle).toBe(180);

    angle = calculateNextRotation(angle);
    expect(angle).toBe(270);

    angle = calculateNextRotation(angle);
    expect(angle).toBe(0);
  });

  it('cycles counter-clockwise rotation 0 -> 270 -> 180 -> 90 -> 0', () => {
    let angle: RotationAngle = 0;
    angle = calculatePrevRotation(angle);
    expect(angle).toBe(270);

    angle = calculatePrevRotation(angle);
    expect(angle).toBe(180);

    angle = calculatePrevRotation(angle);
    expect(angle).toBe(90);

    angle = calculatePrevRotation(angle);
    expect(angle).toBe(0);
  });

  it('calculates 180 flip correctly', () => {
    expect(calculateFlip180(0)).toBe(180);
    expect(calculateFlip180(180)).toBe(0);
    expect(calculateFlip180(90)).toBe(270);
    expect(calculateFlip180(270)).toBe(90);
  });

  it('computes transformStyle correctly for standard, 180 flip, 90/270 aspect ratio, and mirror', () => {
    // Default 0deg, unmirrored, 1x zoom
    const styleDefault = computeTransformStyle(0, false, 1, { x: 0, y: 0 }, false);
    expect(styleDefault.transform).toBe('rotate(0deg) scaleX(1) scale(1) translate3d(0%, 0%, 0)');
    expect(styleDefault.transformOrigin).toBe('center center');

    // 180deg flip, zoom 2x, pan
    const style180 = computeTransformStyle(180, false, 2, { x: 10, y: -5 }, false);
    expect(style180.transform).toBe('rotate(180deg) scaleX(1) scale(2) translate3d(10%, -5%, 0)');

    // 180deg flip + mirrored
    const style180Mirror = computeTransformStyle(180, true, 2, { x: 10, y: -5 }, false);
    expect(style180Mirror.transform).toBe('rotate(180deg) scaleX(-1) scale(2) translate3d(10%, -5%, 0)');

    // 90deg rotation includes aspect ratio factor (0.5625 = 9/16 for 16:9) to fit inside viewport
    const style90 = computeTransformStyle(90, false, 1, { x: 0, y: 0 }, false);
    expect(style90.transform).toContain('rotate(90deg)');
    expect(style90.transform).toContain('scale(0.5625)');

    // 270deg rotation includes aspect ratio factor
    const style270 = computeTransformStyle(270, false, 1, { x: 0, y: 0 }, false);
    expect(style270.transform).toContain('rotate(270deg)');
    expect(style270.transform).toContain('scale(0.5625)');
  });

  it('computes canvasTransformStyle for WebGL canvas matching orientation without re-applying zoom/pan', () => {
    const styleCanvasDefault = computeCanvasTransformStyle(0, false);
    expect(styleCanvasDefault.transform).toBe('rotate(0deg) scaleX(1)');

    const styleCanvas180Mirror = computeCanvasTransformStyle(180, true);
    expect(styleCanvas180Mirror.transform).toBe('rotate(180deg) scaleX(-1)');

    const styleCanvas90 = computeCanvasTransformStyle(90, false);
    expect(styleCanvas90.transform).toContain('rotate(90deg)');
    expect(styleCanvas90.transform).toContain('scale(0.5625)');
  });
});
