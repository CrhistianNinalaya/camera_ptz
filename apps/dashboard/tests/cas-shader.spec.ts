import { describe, it, expect } from 'vitest';
import { computeZoomTextureCoords, CAS_FRAGMENT_SHADER, CAS_VERTEX_SHADER } from '../src/utils/casShader';

describe('casShader utilities', () => {
  it('computes upright texture coordinates at 1x zoom without pan', () => {
    const coords = computeZoomTextureCoords(1, { x: 0, y: 0 });
    expect(coords).toHaveLength(8);

    // Upright video texture mapping:
    // Top-left (-1, 1)     -> (minX=0, minY=0)
    // Top-right (1, 1)     -> (maxX=1, minY=0)
    // Bottom-left (-1, -1) -> (minX=0, maxY=1)
    // Bottom-right (1, -1) -> (maxX=1, maxY=1)
    expect(coords[0]).toBeCloseTo(0); // Top-left X
    expect(coords[1]).toBeCloseTo(0); // Top-left Y (minY)
    expect(coords[2]).toBeCloseTo(1); // Top-right X
    expect(coords[3]).toBeCloseTo(0); // Top-right Y (minY)
    expect(coords[4]).toBeCloseTo(0); // Bottom-left X
    expect(coords[5]).toBeCloseTo(1); // Bottom-left Y (maxY)
    expect(coords[6]).toBeCloseTo(1); // Bottom-right X
    expect(coords[7]).toBeCloseTo(1); // Bottom-right Y (maxY)
  });

  it('computes centered crop coordinates at 2x zoom', () => {
    const coords = computeZoomTextureCoords(2, { x: 0, y: 0 });

    // At 2x zoom, span is 0.5, centered around 0.5 -> [0.25, 0.75]
    expect(coords[0]).toBeCloseTo(0.25); // Top-left X
    expect(coords[1]).toBeCloseTo(0.25); // Top-left Y
    expect(coords[2]).toBeCloseTo(0.75); // Top-right X
    expect(coords[3]).toBeCloseTo(0.25); // Top-right Y
    expect(coords[4]).toBeCloseTo(0.25); // Bottom-left X
    expect(coords[5]).toBeCloseTo(0.75); // Bottom-left Y
    expect(coords[6]).toBeCloseTo(0.75); // Bottom-right X
    expect(coords[7]).toBeCloseTo(0.75); // Bottom-right Y
  });

  it('maintains 1:1 mathematical parity with CSS transform pan coordinates without dividing by zoom', () => {
    // 2x zoom with pan.x = 20%
    const coords = computeZoomTextureCoords(2, { x: 20, y: 0 });

    // CenterX shifts by -(20/100) = -0.2 -> centerX = 0.3. Span = 0.5 -> [0.05, 0.55]
    expect(coords[0]).toBeCloseTo(0.05); // minX
    expect(coords[2]).toBeCloseTo(0.55); // maxX
  });

  it('contains valid GLSL shaders with correct AMD CAS highlight protection', () => {
    expect(CAS_VERTEX_SHADER).toContain('attribute vec2 a_position');
    expect(CAS_VERTEX_SHADER).toContain('attribute vec2 a_texCoord');

    expect(CAS_FRAGMENT_SHADER).toContain('precision mediump float');
    expect(CAS_FRAGMENT_SHADER).toContain('uniform sampler2D u_image');
    expect(CAS_FRAGMENT_SHADER).toContain('uniform vec2 u_textureSize');
    expect(CAS_FRAGMENT_SHADER).toContain('uniform float u_sharpness');

    // Verify AMD CAS cross-sampling kernel
    expect(CAS_FRAGMENT_SHADER).toContain('texture2D(u_image, v_texCoord + vec2(0.0, -step.y))');
    expect(CAS_FRAGMENT_SHADER).toContain('texture2D(u_image, v_texCoord + vec2(-step.x, 0.0))');
    expect(CAS_FRAGMENT_SHADER).toContain('texture2D(u_image, v_texCoord + vec2(step.x, 0.0))');
    expect(CAS_FRAGMENT_SHADER).toContain('texture2D(u_image, v_texCoord + vec2(0.0, step.y))');

    // Verify correct highlight protection: 1.0 - maxRGB (not 2.0 - maxRGB)
    expect(CAS_FRAGMENT_SHADER).toContain('min(minRGB, 1.0 - maxRGB)');
    expect(CAS_FRAGMENT_SHADER).not.toContain('2.0 - maxRGB');
  });
});
