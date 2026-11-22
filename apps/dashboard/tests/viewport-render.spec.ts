import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

describe('VideoViewport CSS base rendering & tonal calibration', () => {
  it('includes texture sharpness and tonal calibration properties for .videoFeed', () => {
    const cssPath = path.resolve(__dirname, '../src/components/VideoViewport/VideoViewport.module.css');
    const css = fs.readFileSync(cssPath, 'utf-8');

    // Verify .videoFeed selector contains modern crisp texture scaling
    expect(css).toMatch(/image-rendering:\s*-webkit-optimize-contrast/);
    expect(css).toMatch(/image-rendering:\s*crisp-edges/);

    // Verify calibrated tonal filter to lift flat Novatek sensor profile
    expect(css).toMatch(/filter:\s*contrast\(1\.06\)\s+saturate\(1\.05\)\s+brightness\(1\.01\)/);
  });
});
