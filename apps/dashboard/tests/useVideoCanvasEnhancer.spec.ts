import { describe, it, expect } from 'vitest';
import { shouldActivateEnhancer } from '../src/hooks/useVideoCanvasEnhancer';

describe('useVideoCanvasEnhancer lifecycle logic', () => {
  it('is dormant when zoom is 1x', () => {
    expect(shouldActivateEnhancer(1, true, false)).toBe(false);
  });

  it('activates when zoom is 2x or 4x with valid context', () => {
    expect(shouldActivateEnhancer(2, true, false)).toBe(true);
    expect(shouldActivateEnhancer(4, true, false)).toBe(true);
  });

  it('stays dormant if explicitly disabled or context is lost', () => {
    expect(shouldActivateEnhancer(2, false, false)).toBe(false);
    expect(shouldActivateEnhancer(2, true, true)).toBe(false);
  });
});
