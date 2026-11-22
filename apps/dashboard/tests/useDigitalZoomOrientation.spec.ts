import { describe, it, expect } from 'vitest';
import { transformScreenDeltaToVideoDelta } from '../src/hooks/useDigitalZoom';

describe('useDigitalZoom drag delta orientation transformation', () => {
  it('keeps screen deltas 1:1 when rotation is 0deg and unmirrored', () => {
    const { deltaX, deltaY } = transformScreenDeltaToVideoDelta(15, -10, 0, false);
    expect(deltaX).toBe(15);
    expect(deltaY).toBe(-10);
  });

  it('inverts both axes when rotation is 180deg (camera upside-down)', () => {
    // When video is upside down, dragging mouse right (+15) should pan left in video space (-15)
    // so that the visible content moves right under the pointer
    const { deltaX, deltaY } = transformScreenDeltaToVideoDelta(15, -10, 180, false);
    expect(deltaX).toBe(-15);
    expect(deltaY).toBe(10);
  });

  it('swaps and inverts axes when rotation is 90deg', () => {
    const { deltaX, deltaY } = transformScreenDeltaToVideoDelta(15, -10, 90, false);
    expect(deltaX).toBe(-10);
    expect(deltaY).toBe(-15);
  });

  it('swaps and inverts axes when rotation is 270deg', () => {
    const { deltaX, deltaY } = transformScreenDeltaToVideoDelta(15, -10, 270, false);
    expect(deltaX).toBe(10);
    expect(deltaY).toBe(15);
  });

  it('inverts X axis when mirrored', () => {
    const { deltaX, deltaY } = transformScreenDeltaToVideoDelta(15, -10, 0, true);
    expect(deltaX).toBe(-15);
    expect(deltaY).toBe(-10);
  });

  it('handles combination of 180deg rotation and mirrored', () => {
    const { deltaX, deltaY } = transformScreenDeltaToVideoDelta(15, -10, 180, true);
    expect(deltaX).toBe(15);
    expect(deltaY).toBe(10);
  });
});
