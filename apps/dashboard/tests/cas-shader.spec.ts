import { describe, it, expect } from 'vitest';
import { computeZoomTextureCoords, CAS_FRAGMENT_SHADER, CAS_VERTEX_SHADER } from '../src/utils/casShader';

describe('casShader utilities', () => {
  it('computes full texture coordinates at 1x zoom without pan', () => {
    const coords = computeZoomTextureCoords(1, { x: 0, y: 0 });
    expect(coords).toHaveLength(8);

    // Standard texture mapping [minX=0, maxX=1, minY=0, maxY=1]
    expect(coords[0]).toBeCloseTo(0); // minX
    expect(coords[1]).toBeCloseTo(1); // maxY
    expect(coords[2]).toBeCloseTo(1); // maxX
    expect(coords[3]).toBeCloseTo(1); // maxY
    expect(coords[4]).toBeCloseTo(0); // minX
    expect(coords[5]).toBeCloseTo(0); // minY
    expect(coords[6]).toBeCloseTo(1); // maxX
    expect(coords[7]).toBeCloseTo(0); // minY
  });

  it('computes centered crop coordinates at 2x zoom', () => {
    const coords = computeZoomTextureCoords(2, { x: 0, y: 0 });

    // At 2x zoom, span is 0.5, centered around 0.5 -> [0.25, 0.75]
    expect(coords[0]).toBeCloseTo(0.25); // minX
    expect(coords[1]).toBeCloseTo(0.75); // maxY
    expect(coords[2]).toBeCloseTo(0.75); // maxX
    expect(coords[3]).toBeCloseTo(0.75); // maxY
    expect(coords[4]).toBeCloseTo(0.25); // minX
    expect(coords[5]).toBeCloseTo(0.25); // minY
    expect(coords[6]).toBeCloseTo(0.75); // maxX
    expect(coords[7]).toBeCloseTo(0.25); // minY
  });

  it('offsets crop window correctly with pan coordinates', () => {
    // 2x zoom with pan.x = 20%
    const coords = computeZoomTextureCoords(2, { x: 20, y: 0 });

    // CenterX shifts by -(20/100)/2 = -0.1 -> centerX = 0.4. Span = 0.5 -> [0.15, 0.65]
    expect(coords[0]).toBeCloseTo(0.15); // minX
    expect(coords[2]).toBeCloseTo(0.65); // maxX
  });

  it('contains valid GLSL shaders with CAS algorithm', () => {
    expect(CAS_VERTEX_SHADER).toContain('attribute vec2 a_position');
    expect(CAS_VERTEX_SHADER).toContain('attribute vec2 a_texCoord');

    expect(CAS_FRAGMENT_SHADER).toContain('precision mediump float');
    expect(CAS_FRAGMENT_SHADER).toContain('uniform sampler2D u_image');
    expect(CAS_FRAGMENT_SHADER).toContain('uniform vec2 u_textureSize');
    expect(CAS_FRAGMENT_SHADER).toContain('uniform float u_sharpness');

    // Verify AMD CAS cross-sampling kernel
    expect(CAS_FRAGMENT_SHADER).toContain('texture2D(u_image, v_texCoord + vec2(0.0, -step.y))'); // top
    expect(CAS_FRAGMENT_SHADER).toContain('texture2D(u_image, v_texCoord + vec2(-step.x, 0.0))'); // left
    expect(CAS_FRAGMENT_SHADER).toContain('texture2D(u_image, v_texCoord + vec2(step.x, 0.0))');  // right
    expect(CAS_FRAGMENT_SHADER).toContain('texture2D(u_image, v_texCoord + vec2(0.0, step.y))');  // bottom
  });
});
