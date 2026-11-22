/**
 * AMD FidelityFX Contrast Adaptive Sharpening (CAS) implementation in WebGL.
 * Enhances high-frequency edge contrast while preventing overshoot, halos, and ringing.
 */

export const CAS_VERTEX_SHADER = `
attribute vec2 a_position;
attribute vec2 a_texCoord;
varying vec2 v_texCoord;

void main() {
  gl_Position = vec4(a_position, 0.0, 1.0);
  v_texCoord = a_texCoord;
}
`.trim();

export const CAS_FRAGMENT_SHADER = `
precision mediump float;

varying vec2 v_texCoord;
uniform sampler2D u_image;
uniform vec2 u_textureSize;
uniform float u_sharpness;

void main() {
  vec2 step = 1.0 / u_textureSize;

  // Sample cross pattern around center pixel (e)
  //     b
  //   d e f
  //     h
  vec3 e = texture2D(u_image, v_texCoord).rgb;
  vec3 b = texture2D(u_image, v_texCoord + vec2(0.0, -step.y)).rgb;
  vec3 d = texture2D(u_image, v_texCoord + vec2(-step.x, 0.0)).rgb;
  vec3 f = texture2D(u_image, v_texCoord + vec2(step.x, 0.0)).rgb;
  vec3 h = texture2D(u_image, v_texCoord + vec2(0.0, step.y)).rgb;

  // Compute local contrast bounds
  vec3 minRGB = min(min(b, d), min(f, h));
  minRGB = min(minRGB, e);

  vec3 maxRGB = max(max(b, d), max(f, h));
  maxRGB = max(maxRGB, e);

  // Smooth reciprocal scale to avoid divide-by-zero
  vec3 safeMax = max(maxRGB, vec3(0.0001));

  // AMD CAS contrast-adaptive weighting with correct highlight and shadow headroom
  vec3 ampRGB = clamp(min(minRGB, 1.0 - maxRGB) / safeMax, 0.0, 1.0);
  vec3 wRGB = -sqrt(ampRGB) * (u_sharpness * 0.2);

  // Filter output
  vec3 filtered = (b * wRGB + d * wRGB + f * wRGB + h * wRGB + e) / (1.0 + 4.0 * wRGB);

  gl_FragColor = vec4(clamp(filtered, 0.0, 1.0), 1.0);
}
`.trim();

/**
 * Calculates texture coordinates corresponding to the zoomed & panned sub-region.
 * Maintains 1:1 mathematical parity with CSS transform: scale(z) translate(pan.x%, pan.y%).
 */
export function computeZoomTextureCoords(
  zoom: number,
  pan: { x: number; y: number }
): Float32Array {
  const z = Math.max(1, zoom);
  const spanX = 1 / z;
  const spanY = 1 / z;

  // Pan offset in normalized texture space.
  const centerX = 0.5 - pan.x / 100;
  const centerY = 0.5 - pan.y / 100;

  const minX = centerX - spanX / 2;
  const maxX = centerX + spanX / 2;
  const minY = centerY - spanY / 2;
  const maxY = centerY + spanY / 2;

  // Upright video texture mapping onto WebGL clip space:
  // Vertex 0: (-1,  1) -> Top-Left     -> (minX, minY)
  // Vertex 1: ( 1,  1) -> Top-Right    -> (maxX, minY)
  // Vertex 2: (-1, -1) -> Bottom-Left  -> (minX, maxY)
  // Vertex 3: ( 1, -1) -> Bottom-Right -> (maxX, maxY)
  return new Float32Array([
    minX, minY,
    maxX, minY,
    minX, maxY,
    maxX, maxY,
  ]);
}

export interface CasRenderer {
  render(
    video: HTMLVideoElement,
    zoom: number,
    pan: { x: number; y: number },
    sharpness?: number
  ): void;
  destroy(): void;
}

function compileShader(
  gl: WebGLRenderingContext | WebGL2RenderingContext,
  type: number,
  source: string
): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    console.error('[CAS] Shader compile error:', gl.getShaderInfoLog(shader));
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

export function createCasRenderer(
  gl: WebGLRenderingContext | WebGL2RenderingContext
): CasRenderer | null {
  const vs = compileShader(gl, gl.VERTEX_SHADER, CAS_VERTEX_SHADER);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, CAS_FRAGMENT_SHADER);
  if (!vs || !fs) return null;

  const program = gl.createProgram();
  if (!program) return null;

  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);

  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.error('[CAS] Program link error:', gl.getProgramInfoLog(program));
    gl.deleteProgram(program);
    return null;
  }

  const posAttr = gl.getAttribLocation(program, 'a_position');
  const texAttr = gl.getAttribLocation(program, 'a_texCoord');
  const imgUniform = gl.getUniformLocation(program, 'u_image');
  const sizeUniform = gl.getUniformLocation(program, 'u_textureSize');
  const sharpUniform = gl.getUniformLocation(program, 'u_sharpness');

  // Full clip space quad vertices: [-1,-1] to [1,1]
  const posBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, posBuffer);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([
      -1,  1,
       1,  1,
      -1, -1,
       1, -1,
    ]),
    gl.STATIC_DRAW
  );

  const texBuffer = gl.createBuffer();

  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

  let isTextureAllocated = false;
  let lastWidth = 0;
  let lastHeight = 0;

  return {
    render(video: HTMLVideoElement, zoom: number, pan: { x: number; y: number }, sharpness = 0.6) {
      if (!video.videoWidth || !video.videoHeight || video.readyState < 2) {
        return;
      }

      gl.viewport(0, 0, gl.canvas.width, gl.canvas.height);
      gl.useProgram(program);

      // Upload or update video frame texture
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, texture);

      if (!isTextureAllocated || lastWidth !== video.videoWidth || lastHeight !== video.videoHeight) {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, video);
        isTextureAllocated = true;
        lastWidth = video.videoWidth;
        lastHeight = video.videoHeight;
      } else {
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGB, gl.UNSIGNED_BYTE, video);
      }

      gl.uniform1i(imgUniform, 0);

      // Update resolution and sharpness uniforms
      gl.uniform2f(sizeUniform, video.videoWidth, video.videoHeight);
      gl.uniform1f(sharpUniform, sharpness);

      // Setup position buffer
      gl.bindBuffer(gl.ARRAY_BUFFER, posBuffer);
      gl.enableVertexAttribArray(posAttr);
      gl.vertexAttribPointer(posAttr, 2, gl.FLOAT, false, 0, 0);

      // Setup UV coordinate buffer mapped to zoom & pan crop
      const texCoords = computeZoomTextureCoords(zoom, pan);
      gl.bindBuffer(gl.ARRAY_BUFFER, texBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, texCoords, gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(texAttr);
      gl.vertexAttribPointer(texAttr, 2, gl.FLOAT, false, 0, 0);

      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    },

    destroy() {
      gl.deleteBuffer(posBuffer);
      gl.deleteBuffer(texBuffer);
      gl.deleteTexture(texture);
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
    },
  };
}
