import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

describe('VideoViewport CAS enhancement integration', () => {
  it('integrates useVideoCanvasEnhancer and mounts canvas persistently with display toggle', () => {
    const tsxPath = path.resolve(__dirname, '../src/components/VideoViewport/VideoViewport.tsx');
    const tsx = fs.readFileSync(tsxPath, 'utf-8');

    // Verify import of useVideoCanvasEnhancer
    expect(tsx).toContain("import { useVideoCanvasEnhancer } from '../../hooks/useVideoCanvasEnhancer';");

    // Verify invocation of useVideoCanvasEnhancer
    expect(tsx).toMatch(/useVideoCanvasEnhancer\(\s*\{[^}]*videoRef:[^}]*zoom[^}]*pan/s);

    // Verify canvas element is always mounted in DOM with display toggle (never null on mount)
    expect(tsx).toMatch(/<canvas\s+ref=\{canvasRef\}\s+className=\{styles\.enhancedCanvas\}\s+style=\{\{\s*display:\s*isEnhancedActive\s*\?\s*['"]block['"]\s*:\s*['"]none['"]/s);

    // Verify CAS HUD badge rendering
    expect(tsx).toContain('casBadge');
  });

  it('defines .enhancedCanvas and .casBadge in VideoViewport.module.css with matched tonal filter', () => {
    const cssPath = path.resolve(__dirname, '../src/components/VideoViewport/VideoViewport.module.css');
    const css = fs.readFileSync(cssPath, 'utf-8');

    expect(css).toContain('.enhancedCanvas');
    expect(css).toContain('.casBadge');

    // Verify .enhancedCanvas shares matching tonal filter to avoid color pops on zoom toggle
    expect(css).toMatch(/\.enhancedCanvas\s*\{[^}]*filter:\s*contrast\(1\.06\)\s+saturate\(1\.05\)\s+brightness\(1\.01\)/s);
  });
});
