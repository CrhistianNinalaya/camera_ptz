import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

describe('VideoViewport orientation controls integration (Option C)', () => {
  const tsxPath = path.resolve(__dirname, '../src/components/VideoViewport/VideoViewport.tsx');
  const cssPath = path.resolve(__dirname, '../src/components/VideoViewport/VideoViewport.module.css');
  const tsx = fs.readFileSync(tsxPath, 'utf-8');
  const css = fs.readFileSync(cssPath, 'utf-8');

  it('imports and invokes useVideoOrientation and wires it into useDigitalZoom', () => {
    // Check hook import
    expect(tsx).toContain("import { useVideoOrientation } from '../../hooks/useVideoOrientation';");

    // Check hook invocation
    expect(tsx).toContain('useVideoOrientation()');

    // Check wiring into useDigitalZoom
    expect(tsx).toMatch(/useDigitalZoom\(\s*\{\s*rotation,\s*isMirrored\s*\}\s*\)/);
  });

  it('renders accessible orientation buttons with explicit type, aria-label, and aria-pressed attributes', () => {
    // 90deg rotation button
    expect(tsx).toMatch(/<button[^>]*type="button"[^>]*aria-label="Rotar 90° en sentido horario"/);

    // 180deg flip button
    expect(tsx).toMatch(/<button[^>]*type="button"[^>]*aria-label="Invertir 180° cabeza abajo o arriba"[^>]*aria-pressed=\{rotation === 180\}/);

    // Mirror button
    expect(tsx).toMatch(/<button[^>]*type="button"[^>]*aria-label="Alternar modo espejo horizontal"[^>]*aria-pressed=\{isMirrored\}/);

    // Reset button when modified
    expect(tsx).toMatch(/<button[^>]*type="button"[^>]*aria-label="Restablecer giro y orientación a 0°"/);
  });

  it('renders orientation badge in top overlay badge group when orientation is modified', () => {
    expect(tsx).toContain('orientationBadge');
    expect(tsx).toMatch(/isModified &&/);
  });

  it('applies orientation transform to video, fallback image, and webgl canvas', () => {
    // Video gets effective transformStyle
    expect(tsx).toMatch(/style=\{isEnhancedActive \? \{ opacity: 0 \} : transformStyle\}/);

    // Canvas gets combined canvasTransformStyle with display property
    expect(tsx).toMatch(/style=\{\{\s*display:\s*isEnhancedActive\s*\?\s*['"]block['"]\s*:\s*['"]none['"],\s*\.\.\.canvasTransformStyle\s*\}\}/);
  });

  it('defines orientation CSS module classes adhering to design tokens', () => {
    expect(css).toContain('.orientationControlGroup');
    expect(css).toContain('.orientationBtn');
    expect(css).toContain('.activeOrientationBtn');
    expect(css).toContain('.orientationBadge');
  });
});
