import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

describe('VideoViewport CAS enhancement integration', () => {
  it('integrates useVideoCanvasEnhancer and conditional canvas overlay in VideoViewport.tsx', () => {
    const tsxPath = path.resolve(__dirname, '../src/components/VideoViewport/VideoViewport.tsx');
    const tsx = fs.readFileSync(tsxPath, 'utf-8');

    // Verify import of useVideoCanvasEnhancer
    expect(tsx).toContain("import { useVideoCanvasEnhancer } from '../../hooks/useVideoCanvasEnhancer';");

    // Verify invocation of useVideoCanvasEnhancer
    expect(tsx).toMatch(/useVideoCanvasEnhancer\(\s*\{[^}]*videoRef:[^}]*zoom[^}]*pan/s);

    // Verify canvas element rendering
    expect(tsx).toContain('<canvas');
    expect(tsx).toContain('enhancedCanvas');

    // Verify CAS HUD badge rendering
    expect(tsx).toContain('casBadge');
  });

  it('defines .enhancedCanvas and .casBadge in VideoViewport.module.css', () => {
    const cssPath = path.resolve(__dirname, '../src/components/VideoViewport/VideoViewport.module.css');
    const css = fs.readFileSync(cssPath, 'utf-8');

    expect(css).toContain('.enhancedCanvas');
    expect(css).toContain('.casBadge');
  });
});
